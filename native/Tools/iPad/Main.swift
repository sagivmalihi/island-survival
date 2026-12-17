import AppKit
import SwiftUI

@MainActor
final class IslandDelegate: NSObject, NSApplicationDelegate {
    let model = InstallModel()
    var window: NSWindow?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 604, height: 451),
                              styleMask: [.titled, .closable, .miniaturizable, .fullSizeContentView],
                              backing: .buffered, defer: false)
        self.window = window
        window.isReleasedWhenClosed = false
        window.title = "Install Island on iPad"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isMovableByWindowBackground = true
        let panel = NSHostingView(rootView: IslandPanel(model: model))
        panel.sizingOptions = []
        panel.safeAreaRegions = []
        window.contentView = panel
        window.setFrame(NSRect(origin: .zero, size: IslandPanel.size), display: false)
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        model.start()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

@main
struct IslandPad {
    @MainActor static func main() {
        let args = Array(CommandLine.arguments.dropFirst())
        do {
            if args.first == "--preview", args.count == 2 {
                try preview(URL(fileURLWithPath: args[1]))
                return
            }
            if let flag = args.first, !flag.hasPrefix("-psn") {
                let setup = try flag == "--warm" && args.count == 2
                    ? Setup.load(from: URL(fileURLWithPath: args[1]))
                    : Setup.load()
                let installer = Installer(setup: setup, link: DeviceLink(run: execute))
                switch flag {
                case "--warm", "--check":
                    if flag == "--warm" { try installer.build(nil) }
                    try installer.verify(for: nil)
                    let found = try installer.link.pads()
                    print("Verified local iPad build. USB iPads found: \(found.count). No device registration or installation requested.")
                case "--install":
                    let pads = try installer.link.pads()
                    guard pads.count == 1, let pad = pads.first else {
                        throw SetupIssue("Connect exactly one physical iPad by USB and unlock it.")
                    }
                    var previous = ""
                    try installer.install(pad) { notice in
                        if notice.title != previous {
                            print(notice.title + " — " + notice.detail)
                            fflush(stdout)
                            previous = notice.title
                        }
                    }
                default: throw SetupIssue("Use --check, --warm or --install, or open the installer in Finder.")
                }
                return
            }
            let app = NSApplication.shared
            let delegate = IslandDelegate()
            app.setActivationPolicy(.regular)
            app.delegate = delegate
            let menu = NSMenu()
            let item = menu.addItem(withTitle: "Island Survival", action: nil, keyEquivalent: "")
            let submenu = NSMenu()
            submenu.addItem(withTitle: "Quit iPad Installer", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
            item.submenu = submenu
            app.mainMenu = menu
            withExtendedLifetime(delegate) { app.run() }
        } catch {
            FileHandle.standardError.write(Data((error.localizedDescription + "\n").utf8))
            exit(1)
        }
    }

    // Render fixtures in memory without scanning devices or starting a build.
    @MainActor static func preview(_ folder: URL) throws {
        _ = NSApplication.shared
        let model = InstallModel()
        model.version = "0.1.0"
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        func write(_ name: String) throws {
            let renderer = ImageRenderer(content: IslandPanel(model: model))
            renderer.scale = 2
            guard let cg = renderer.cgImage,
                  let png = NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:])
            else { throw SetupIssue("Unable to render the installer.") }
            try png.write(to: folder.appendingPathComponent(name + ".png"))
        }
        try write("connect")
        guard let sample = Pad(["properties": [
            "hardware": ["deviceType": "iPad", "udid": "11111111-1111111111111111"],
            "state": ["name": "Family iPad", "developerModeStatus": "disabled"],
            "software": ["osVersionNumber": "26.5"], "connection": ["transportType": "wired"]
        ]]) else { throw SetupIssue("Invalid test device.") }
        model.pad = sample
        model.notice = InstallModel.ready(sample)
        try write("ready")
        model.busy = true
        model.notice = Notice(.connect, "Turn on Developer Mode", "On the iPad, open Settings → Privacy & Security → Developer Mode. Restart, unlock and confirm. Leave the cable connected.")
        try write("trust")
        model.busy = false
        model.notice = Notice(.done, "Ready to play", "Island Survival opened on the iPad. You can unplug the cable. Keep Developer Mode on to play.")
        try write("complete")
    }
}
