import Foundation

typealias Object = [String: Any]

struct SetupIssue: Error, LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

struct CommandResult {
    let code: Int32
    let output: Data
    var text: String { String(decoding: output, as: UTF8.self) }

    var result: Object? {
        guard code == 0,
              let root = (try? JSONSerialization.jsonObject(with: output)) as? Object,
              (root["info"] as? Object)?["outcome"] as? String != "failed"
        else { return nil }
        return root["result"] as? Object
    }
}

// Invoke only Apple's command line tools. Keep device lists, profile contents and
// build diagnostics in memory. Never put command lines or raw output on screen.
typealias Command = (_ tool: String, _ arguments: [String]) throws -> CommandResult

func execute(_ tool: String, _ arguments: [String]) throws -> CommandResult {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/usr/bin/" + tool)
    process.arguments = arguments
    // Unity's Bee driver needs a per-user temp directory for its build lock.
    // Launch Services may give us a smaller environment than Terminal does.
    var environment = ProcessInfo.processInfo.environment
    environment["TMPDIR"] = NSTemporaryDirectory()
    process.environment = environment
    let pipe = Pipe()
    process.standardInput = FileHandle.nullDevice
    process.standardOutput = pipe
    process.standardError = tool == "xcodebuild" ? pipe : FileHandle.nullDevice
    try process.run()
    let data = pipe.fileHandleForReading.readDataToEndOfFile()
    process.waitUntilExit()
    return CommandResult(code: process.terminationStatus, output: data)
}

struct Pad: Equatable {
    let id: String
    let name: String
    let os: String
    let paired: Bool
    let developerMode: String

    // A paired device can be listed long after it was unplugged. Constrain the
    // transport here, then ask that particular device for its lock state before signing.
    init?(_ device: Object) {
        let props = device["properties"] as? Object ?? [:]
        let hw = props["hardware"] as? Object ?? device["hardwareProperties"] as? Object ?? [:]
        let conn = props["connection"] as? Object ?? device["connectionProperties"] as? Object ?? [:]
        let legacy = device["deviceProperties"] as? Object ?? [:]
        let state = props["state"] as? Object ?? legacy
        let software = props["software"] as? Object ?? legacy
        let transport = (conn["transportType"] as? String)?.lowercased()
        let kind = hw["deviceType"] as? String ?? hw["productFamily"] as? String ?? ""
        let model = hw["productType"] as? String ?? ""
        guard transport == "wired" || transport == "usb",
              (hw["reality"] as? String ?? "physical").lowercased() == "physical",
              kind.lowercased() == "ipad" || (kind.isEmpty && model.hasPrefix("iPad")),
              let udid = hw["udid"] as? String,
              udid.range(of: #"^([a-fA-F0-9]{8}-[a-fA-F0-9]{16}|[a-fA-F0-9]{40})$"#,
                         options: .regularExpression) != nil
        else { return nil }
        id = udid
        name = state["name"] as? String ?? hw["marketingName"] as? String ?? "iPad"
        // Newer devicectl output nests the OS version and uses a tagged
        // object for Developer Mode. Older versions report strings.
        let version = software["osVersionNumber"]
        os = version as? String ?? (version as? Object)?["stringValue"] as? String
            ?? legacy["osVersionNumber"] as? String ?? ""
        paired = conn["pairingState"] as? String == "paired"
        let status = state["developerModeStatus"]
        if let tagged = status as? Object, tagged.count == 1,
           let tag = tagged.keys.first, tag == "enabled" || tag == "disabled" {
            developerMode = tag
        } else {
            developerMode = status as? String ?? legacy["developerModeStatus"] as? String ?? "unknown"
        }
    }

    var label: String { os.isEmpty ? name : "\(name)  ·  iPadOS \(os)" }
    var tooOld: Bool { (Int(os.split(separator: ".").first ?? "") ?? 16) < 16 }
}

enum Step: Int { case connect, sign, install, launch, done }

struct Notice {
    static let developerMode = Notice(
        .connect, "Turn on Developer Mode  ·  מצב פיתוח",
        "Settings → Privacy & Security  ·  \u{2067}הגדרות ← פרטיות ואבטחה\u{2069}\n" +
        "Missing? Select the iPad in Xcode’s Device Hub and reopen Settings.\n" +
        "Restart the iPad, unlock it and tap Enable (הפעלה)."
    )

    let step: Step
    let title: String
    let detail: String
    init(_ step: Step, _ title: String, _ detail: String) {
        self.step = step
        self.title = title
        self.detail = detail
    }
}

struct DeviceLink {
    let run: Command
    var pause: () throws -> Void = { Thread.sleep(forTimeInterval: 3) }

    func call(_ args: [String], seconds: Int = 12) throws -> Object? {
        try run("xcrun", ["devicectl", "--timeout", String(seconds), "--json-output", "-"] + args).result
    }

    func pads() throws -> [Pad] {
        guard let rows = try call(["list", "devices"])?["devices"] as? [Object] else {
            throw SetupIssue("Xcode could not list devices. Check Xcode’s Device Hub and try again.")
        }
        return rows.compactMap(Pad.init)
    }

    func waitForReady(_ original: Pad, show: (Notice) -> Void) throws {
        let deadline = ProcessInfo.processInfo.systemUptime + 900
        var requestedTrust = false
        var discoveryFailures = 0
        while ProcessInfo.processInfo.systemUptime < deadline {
            let connected: [Pad]
            do {
                connected = try pads()
                discoveryFailures = 0
            } catch {
                // CoreDevice can briefly lose its service while the iPad restarts.
                discoveryFailures += 1
                if discoveryFailures >= 4 { throw error }
                show(Notice(.connect, "Reconnecting to the iPad", "Keep the cable connected and unlock the iPad after it restarts."))
                try pause()
                continue
            }
            guard connected.count <= 1 else {
                throw SetupIssue("Several iPads are connected. Leave only the intended iPad connected and try again.")
            }
            if let pad = connected.first {
                guard original.id == pad.id else {
                    throw SetupIssue("The connected iPad changed. Reconnect the original iPad and try again.")
                }
                guard !pad.tooOld else { throw SetupIssue("Island Survival needs iPadOS 16 or later.") }
                if !pad.paired {
                    show(Notice(.connect, "Trust this Mac", "Unlock the iPad. Tap Trust and enter its passcode on the iPad."))
                    if !requestedTrust {
                        requestedTrust = true
                        _ = try call(["manage", "pair", "--device", pad.id], seconds: 75)
                    }
                } else if pad.developerMode == "disabled" {
                    show(.developerMode)
                } else {
                    let lock = try call(["device", "info", "lockState", "--device", pad.id])
                    if let lock, lock["passcodeRequired"] as? Bool == false,
                       lock["unlockedSinceBoot"] as? Bool != false,
                       lock["locked"] as? Bool != true, lock["lockState"] as? String != "locked",
                       pad.developerMode == "enabled" { return }
                    show(Notice(.connect, "Unlock your iPad", "Keep the iPad unlocked and connected. Check Developer Mode under Settings → Privacy & Security. Xcode may need a moment to prepare the device."))
                }
            } else {
                show(Notice(.connect, "Waiting for the same iPad", "Leave the cable connected during a restart. Unlock the iPad and confirm Developer Mode when prompted."))
            }
            try pause()
        }
        throw SetupIssue("Setup timed out. Keep the iPad connected, unlock it and try again.")
    }
}
