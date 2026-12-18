// Offline contract tests. Every Apple command is intercepted, including pairing.
import Foundation

private let id = "00000000-1111111111111111"
private let otherID = "00000000-2222222222222222"
private let team = "SAMPLE1234"

private func row(_ udid: String = id, _ mode: String = "enabled", paired: Bool = true,
                 type: String = "iPad", connection: String = "wired", os: String = "26.5") -> Object {
    ["properties": [
        "hardware": ["udid": udid, "deviceType": type, "reality": "physical"],
        "connection": ["pairingState": paired ? "paired" : "unpaired", "transportType": connection],
        "state": ["name": "Test", "developerModeStatus": mode],
        "software": ["osVersionNumber": os]
    ]]
}

private func taggedRow(enabled: Bool, os: String = "26.6") -> Object {
    let status: Object = enabled ? ["enabled": ["mode": 1]] : ["disabled": [:]]
    return ["properties": [
        "hardware": ["udid": id, "deviceType": "iPad"],
        "connection": ["pairingState": "paired", "transportType": "wired"],
        "state": ["name": "Test", "developerModeStatus": status],
        "software": ["osVersionNumber": ["stringValue": os]]
    ]]
}

private func profile(_ devices: [String] = [id]) -> Object {
    ["TeamIdentifier": [team], "ExpirationDate": Date.distantFuture, "Platform": ["iOS"],
     "Entitlements": ["get-task-allow": true, "application-identifier": team + ".*"],
     "ProvisionedDevices": devices]
}

private final class Fake {
    var scans: [[Object]] = []
    var locks = [Bool]()
    var allowed = [id]
    var events = [String]()
    var failAt = ""
    var lockReads = 0
    var attempts = 0
    var failedScans = 0
    var delayedListing = false

    func command(_ tool: String, _ args: [String]) throws -> CommandResult {
        attempts += 1
        precondition(attempts < 45, "Unexpected loop")
        let ok = CommandResult(code: 0, output: Data())
        let fail = CommandResult(code: 1, output: Data("Signing failed".utf8))
        switch tool {
        case "xcodebuild":
            events.append("build")
            precondition(args.contains("platform=iOS,id=" + id))
            precondition(args.contains("-allowProvisioningUpdates") && args.contains("-allowProvisioningDeviceRegistration"))
            precondition(!args.contains("archive") && !args.contains("-exportArchive"))
            return failAt == "build" ? fail : ok
        case "codesign":
            if args.contains("--entitlements") {
                let claims: Object = ["application-identifier": team + "." + islandID,
                                      "com.apple.developer.team-identifier": failAt == "wrongTeam" ? "OTHER" : team,
                                      "get-task-allow": true]
                return try CommandResult(code: 0, output: PropertyListSerialization.data(
                    fromPropertyList: claims, format: .xml, options: 0))
            }
            events.append("verify")
            return failAt == "verify" ? fail : ok
        case "security":
            events.append("profile")
            return try CommandResult(code: 0, output: PropertyListSerialization.data(
                fromPropertyList: profile(allowed), format: .xml, options: 0))
        case "xcrun":
            precondition(args.first == "devicectl")
            if let i = args.firstIndex(of: "--device") { precondition(args[i + 1] == id) }
            var payload: Object = [:]
            if args.contains("list") {
                if failedScans > 0 {
                    failedScans -= 1
                    return fail
                }
                payload["devices"] = scans.isEmpty ? [row()] : scans.removeFirst()
            }
            else if args.contains("pair") { events.append("pair") }
            else if args.contains("lockState") {
                lockReads += 1
                payload["passcodeRequired"] = locks.isEmpty ? false : locks.removeFirst()
            } else if args.contains("install") {
                events.append("install")
                if failAt == "install" { return fail }
            } else if args.contains("apps") {
                events.append("confirm")
                precondition(args.last == islandID)
                if delayedListing {
                    delayedListing = false
                    return fail
                }
                payload["apps"] = [["bundleIdentifier": failAt == "confirm" ? "wrong" : islandID]]
            } else if args.contains("launch") {
                events.append("launch")
                precondition(args.last == islandID)
                if failAt == "launch" { return fail }
            } else { preconditionFailure("Unexpected command") }
            return try CommandResult(code: 0, output: JSONSerialization.data(
                withJSONObject: ["result": payload, "info": ["outcome": "success"]]))
        default: preconditionFailure("Unexpected tool")
        }
    }

    func install(_ setup: Setup, target: Object = row()) throws -> [Step] {
        var progress = [Step]()
        let installer = Installer(setup: setup, link: DeviceLink(run: command, pause: {}))
        try installer.install(Pad(target)!) { progress.append($0.step) }
        return progress
    }
}

@main
struct Checks {
    static func main() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let setup = Setup(staging: dir.path, team: team, keyFile: nil, issuer: nil)
        let folder = URL(fileURLWithPath: setup.app)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }
        let info: Object = ["CFBundleIdentifier": islandID, "DTPlatformName": "iphoneos", "UIDeviceFamily": [1,2]]
        try PropertyListSerialization.data(fromPropertyList: info, format: .xml, options: 0)
            .write(to: folder.appendingPathComponent("Info.plist"))
        let warm = setup.buildArguments(for: nil)
        precondition(!warm.contains(where: { $0.hasPrefix("-allowProvisioning") || $0.hasPrefix("-authentication") }))
        precondition(Pad(row(connection: "localNetwork")) == nil)
        precondition(Pad(row(type: "iPhone")) == nil)
        precondition(Pad(row(connection: "sameMachine")) == nil)
        precondition(Pad(row("Not a real ID")) == nil)
        let legacy: Object = ["hardwareProperties": ["udid": id, "deviceType": "iPad"],
                              "deviceProperties": ["developerModeStatus": "enabled"],
                              "connectionProperties": ["transportType": "wired", "pairingState": "paired"]]
        precondition(Pad(legacy)?.id == id && Pad(legacy)?.developerMode == "enabled")
        let disabled = taggedRow(enabled: false)
        let enabled = taggedRow(enabled: true)
        precondition(Pad(disabled)?.developerMode == "disabled")
        precondition(Pad(enabled)?.developerMode == "enabled")
        precondition(Pad(enabled)?.label == "Test  ·  iPadOS 26.6")
        precondition(Pad(taggedRow(enabled: true, os: "15.6"))?.tooOld == true)
        let reboot = Fake()
        reboot.scans = [[disabled], [], [enabled], [enabled]]
        let rebootSteps = try reboot.install(setup, target: disabled)
        precondition(rebootSteps == [.connect, .connect, .sign, .install, .launch, .done])
        precondition(reboot.lockReads == 2)
        var expired = profile()
        expired["ExpirationDate"] = Date.distantPast
        precondition(!Installer.matches(expired, team: team, id: id))
        precondition(!Installer.matches(profile(), team: "OTHER", id: id))
        var wrongApp = profile()
        wrongApp["Entitlements"] = ["get-task-allow": true, "application-identifier": team + ".other.*"]
        precondition(!Installer.matches(wrongApp, team: team, id: id))
        let happy = Fake()
        happy.scans = [[row(id, "disabled", paired: false)], [row(id, "disabled")], [], [row()]]
        happy.locks = [true, false, false]
        let steps = try happy.install(setup)
        precondition(steps.last == .done && happy.lockReads == 3)
        precondition(happy.events == ["pair", "build", "verify", "profile", "install", "confirm", "launch"])
        let retry = Fake()
        retry.failedScans = 2
        retry.delayedListing = true
        _ = try retry.install(setup)
        precondition(retry.events == ["build", "verify", "profile", "install", "confirm", "confirm", "launch"])
        print("Passed USB filtering, local preparation, trust, restart, unlock, signing, install and launch")
        for scenario in ["multiple", "swapped", "old", "build", "verify", "wrongTeam", "profile", "afterBuild", "install", "confirm", "launch"] {
            let mock = Fake()
            mock.failAt = scenario
            if scenario == "multiple" { mock.scans = [[row(), row(otherID)]] }
            if scenario == "swapped" { mock.scans = [[], [row(otherID)]] }
            if scenario == "old" { mock.scans = [[row(os: "15.6")]] }
            if scenario == "afterBuild" { mock.scans = [[row()], [row(otherID)]] }
            if scenario == "profile" { mock.allowed = [otherID] }
            do {
                _ = try mock.install(setup)
                preconditionFailure("Accepted \(scenario)")
            } catch is SetupIssue {
                let expected = ["multiple": nil, "swapped": nil, "old": nil, "build": "build",
                                "verify": "verify", "wrongTeam": "verify", "profile": "profile", "afterBuild": "profile",
                                "install": "install", "confirm": "confirm", "launch": "launch"] as [String: String?]
                precondition(mock.events.last == expected[scenario]!, "Unexpected side effect in \(scenario)")
            }
        }
        print("Passed wrong-device, stale-profile, disconnect and failure checks")
    }
}
