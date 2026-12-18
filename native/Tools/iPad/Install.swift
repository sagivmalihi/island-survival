import Foundation

let islandID = "com.magicvessel.islandforest"

struct Setup: Codable {
    let staging: String
    let team: String
    let keyFile: String?
    let issuer: String?

    static let folder = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent(".local/share/island-survival/ipad")
    var project: String { staging + "/project/Unity-iPhone.xcodeproj" }
    var derived: String { staging + "/Derived" }
    var app: String { derived + "/Build/Products/Release-iphoneos/IslandSurvival.app" }

    static func load(from file: URL = folder.appendingPathComponent("Setup.plist")) throws -> Setup {
        guard let attributes = try? FileManager.default.attributesOfItem(atPath: file.path),
              attributes[.ownerAccountID] as? UInt32 == getuid(),
              let mode = attributes[.posixPermissions] as? Int, mode & 0o077 == 0,
              let data = try? Data(contentsOf: file),
              let setup = try? PropertyListDecoder().decode(Setup.self, from: data),
              setup.team.range(of: #"^[A-Z0-9]{10}$"#, options: .regularExpression) != nil
        else { throw SetupIssue("This Mac needs the private signing setup. Run the iPad preparation steps in native/README.md.") }
        guard FileManager.default.isReadableFile(atPath: setup.project + "/project.pbxproj"),
              let config = NSDictionary(contentsOfFile: setup.staging + "/project/Info.plist"),
              let identifier = config["CFBundleIdentifier"] as? String,
              [islandID, "$(PRODUCT_BUNDLE_IDENTIFIER)", "${PRODUCT_BUNDLE_IDENTIFIER}"].contains(identifier)
        else { throw SetupIssue("The prepared Unity project is missing or has a different identifier. Prepare the iPad build again.") }
        if let key = setup.keyFile {
            guard let issuer = setup.issuer, UUID(uuidString: issuer) != nil,
                  FileManager.default.isReadableFile(atPath: key),
                  URL(fileURLWithPath: key).lastPathComponent.range(of: #"^AuthKey_[A-Z0-9]{10}\.p8$"#, options: .regularExpression) != nil
            else { throw SetupIssue("The Apple signing reference is unavailable. Check the private setup on this Mac.") }
        }
        return setup
    }

    // With no target this is an offline cache warm-up. Only an explicit install
    // for a real, ready iPad may ask Xcode to provision or register a device.
    func buildArguments(for pad: Pad?) -> [String] {
        var args = ["-project", project, "-scheme", "Unity-iPhone", "-configuration", "Release",
                    "-destination", pad.map { "platform=iOS,id=" + $0.id } ?? "generic/platform=iOS",
                    "-derivedDataPath", derived, "-jobs", "3", "-quiet"]
        if pad != nil {
            args += ["-allowProvisioningUpdates", "-allowProvisioningDeviceRegistration"]
            if let key = keyFile, let issuer {
                let keyID = URL(fileURLWithPath: key).deletingPathExtension().lastPathComponent.dropFirst("AuthKey_".count)
                args += ["-authenticationKeyPath", key, "-authenticationKeyID", String(keyID),
                         "-authenticationKeyIssuerID", issuer]
            }
        }
        return args + ["DEVELOPMENT_TEAM=" + team, "CODE_SIGN_STYLE=Automatic", "build"]
    }
}

struct Installer {
    let setup: Setup
    let link: DeviceLink
    var run: Command { link.run }

    func build(_ pad: Pad?) throws {
        let result = try run("xcodebuild", setup.buildArguments(for: pad))
        guard result.code != 0 else { return }
        let log = result.text.lowercased()
        if log.contains("bee.beedriver.drivermutex") {
            throw SetupIssue("Unity could not lock its build files. Close any other iPad build and check the Mac’s temporary folder.")
        } else if log.contains("il2cpp.compilation.builderfailedexception") {
            throw SetupIssue("Unity could not compile the game. Rebuild the iOS project on this Mac.")
        } else if log.contains("agreement") || log.contains("license has") {
            throw SetupIssue("Apple needs the account holder to review an agreement. Open the Apple Developer account and check for a notice.")
        } else if log.contains("unable to find a destination") || log.contains("not available because") {
            throw SetupIssue("Xcode could not prepare the iPad. Keep it unlocked and check Xcode’s Device Hub.")
        } else if log.contains("errsec") || log.contains("keychain") || log.contains("interaction is not allowed") {
            throw SetupIssue("macOS couldn’t sign with your development certificate. Unlock the login keychain and allow the code signing prompt.")
        } else if ["provisioning", "signing for", "certificate", "developer account", "authentication", "permission"].contains(where: { log.contains($0) }) {
            throw SetupIssue("Apple couldn’t sign this build for the iPad. Check internet access, the development certificate and the team’s permission to register devices in Xcode.")
        }
        throw SetupIssue("Xcode couldn’t build Island Survival. Check the staged Unity project in Xcode and try again.")
    }

    static func matches(_ profile: Object, team: String, id: String?) -> Bool {
        guard let expiry = profile["ExpirationDate"] as? Date, expiry > Date(),
              (profile["Platform"] as? [String])?.contains("iOS") == true,
              (profile["TeamIdentifier"] as? [String])?.contains(team) == true,
              let claims = profile["Entitlements"] as? Object, claims["get-task-allow"] as? Bool == true,
              let appID = claims["application-identifier"] as? String,
              let devices = profile["ProvisionedDevices"] as? [String], !devices.isEmpty else { return false }
        let signedID = team + "." + islandID
        let matchesApp = appID == signedID || (appID.hasSuffix(".*") && signedID.hasPrefix(appID.dropLast()))
        return matchesApp && (id.map { devices.contains($0) } ?? true)
    }

    // A successful compile alone does not mean that the connected iPad can run the build.
    func verify(for pad: Pad?) throws {
        let app = setup.app
        guard let info = NSDictionary(contentsOfFile: app + "/Info.plist"),
              info["CFBundleIdentifier"] as? String == islandID,
              info["DTPlatformName"] as? String == "iphoneos",
              (info["UIDeviceFamily"] as? [Int])?.contains(2) == true,
              try run("codesign", ["--verify", "--deep", "--strict", app]).code == 0 else {
            throw SetupIssue("The device build failed verification. Rebuild the game before installing.")
        }
        let signed = try run("codesign", ["--display", "--entitlements", "-", "--xml", app])
        guard signed.code == 0,
              let claims = (try? PropertyListSerialization.propertyList(from: signed.output, format: nil)) as? Object,
              claims["get-task-allow"] as? Bool == true,
              claims["application-identifier"] as? String == setup.team + "." + islandID,
              claims["com.apple.developer.team-identifier"] as? String == setup.team else {
            throw SetupIssue("The game signature does not match the development team for this Mac.")
        }
        let cms = try run("security", ["cms", "-D", "-i", app + "/embedded.mobileprovision"])
        guard cms.code == 0,
              let profile = (try? PropertyListSerialization.propertyList(from: cms.output, format: nil)) as? Object,
              Self.matches(profile, team: setup.team, id: pad?.id)
        else { throw SetupIssue("The development profile does not cover this iPad and game. Check the device registration and development profile in Xcode.") }
    }

    func install(_ pad: Pad, show: (Notice) -> Void) throws {
        try link.waitForReady(pad, show: show)
        show(Notice(.sign, "Signing the game", "Xcode is preparing a development build for this iPad. Allow code signing on the Mac if prompted."))
        try build(pad)
        try verify(for: pad)
        try link.waitForReady(pad, show: show)
        show(Notice(.install, "Installing Island Survival", "Keep the iPad unlocked and connected while the game copies over."))
        guard try link.call(["device", "install", "app", "--device", pad.id, setup.app], seconds: 240) != nil else {
            throw SetupIssue("The iPad didn’t finish installing. Check available space and unlock the iPad. You can retry without deleting the game.")
        }
        show(Notice(.launch, "Opening the game", "Checking the installed app and starting Island Survival."))
        // Launch Services can take a moment to list a newly installed app.
        // Retry the read only. Don't repeat signing or installation.
        var confirmed = false
        for attempt in 0..<3 {
            if attempt > 0 { try link.pause() }
            let apps = try link.call(["device", "info", "apps", "--device", pad.id, "--bundle-id", islandID])
            if let installed = apps?["apps"] as? [Object],
               installed.contains(where: { $0["bundleIdentifier"] as? String == islandID }) {
                confirmed = true
                break
            }
        }
        guard confirmed else {
            throw SetupIssue("The installer finished, but Xcode could not confirm the game on the iPad. Check for Island Survival on the Home Screen.")
        }
        guard try link.call(["device", "process", "launch", "--device", pad.id, islandID], seconds: 55) != nil else {
            throw SetupIssue("Island Survival is installed. Unlock the iPad, connect it to the internet for Apple’s first-launch check and tap the dragon icon.")
        }
        show(Notice(.done, "Ready to play", "Island Survival opened on the iPad. You can unplug the cable. Keep Developer Mode on to play."))
    }
}
