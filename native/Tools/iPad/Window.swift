import AppKit
import SwiftUI

@MainActor
final class InstallModel: ObservableObject {
    @Published var notice = Notice(.connect, "Connect your iPad", "Use a USB cable, unlock the iPad and tap Trust if asked. Keep it connected during setup.")
    @Published var pad: Pad?
    @Published var busy = false
    @Published var failure: String?
    @Published var version = ""
    var installer: Installer?
    private var generation = 0

    func start() {
        generation += 1
        failure = nil
        pad = nil
        notice = Notice(.connect, "Looking for an iPad", "Connect the iPad by USB and unlock it.")
        do {
            let setup = try Setup.load()
            version = NSDictionary(contentsOfFile: setup.app + "/Info.plist")?["CFBundleShortVersionString"] as? String ?? ""
            installer = Installer(setup: setup, link: DeviceLink(run: execute))
            refresh(generation)
        } catch { failure = error.localizedDescription }
    }

    private func refresh(_ token: Int) {
        guard token == generation, !busy, let installer else { return }
        DispatchQueue.global(qos: .utility).async {
            let result = Result { try installer.link.pads() }
            DispatchQueue.main.async {
                guard token == self.generation, !self.busy else { return }
                do {
                    let pads = try result.get()
                    self.pad = nil
                    if pads.count > 1 {
                        self.notice = Notice(.connect, "Choose one iPad", "Unplug the other iPads. Leave only the iPad that should receive the game connected by USB.")
                    } else if let pad = pads.first {
                        if pad.tooOld {
                            self.notice = Notice(.connect, "Update the iPad", "This game needs iPadOS 16 or later. Update the iPad before installing.")
                        } else {
                            self.pad = pad
                            self.notice = Self.ready(pad)
                        }
                    } else {
                        self.notice = Notice(.connect, "Connect your iPad", "Use a USB cable and unlock the iPad. Tap Trust if prompted. If the iPad doesn’t appear, open Xcode’s Device Hub to pair it.")
                    }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { self.refresh(token) }
                } catch { self.failure = error.localizedDescription }
            }
        }
    }

    static func ready(_ pad: Pad) -> Notice {
        let hint = pad.developerMode == "enabled" ? "Keep it unlocked while the game installs." : "We’ll guide you through Developer Mode on the iPad."
        return Notice(.connect, "Ready to install", "Xcode will register this iPad with your Apple developer team if needed. " + hint)
    }

    func install() {
        guard let installer, let target = pad, !busy else { return }
        generation += 1
        busy = true
        notice = Notice(.connect, "Checking your iPad", "Unlock the iPad and leave the cable connected.")
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                try installer.install(target) { update in
                    DispatchQueue.main.async { self.notice = update }
                }
                DispatchQueue.main.async { self.busy = false }
            } catch {
                let message = error.localizedDescription
                DispatchQueue.main.async {
                    self.busy = false
                    self.failure = message
                }
            }
        }
    }
}

struct IslandPanel: View {
    static let size = CGSize(width: 604, height: 451)
    @ObservedObject var model: InstallModel
    private let sea = Color(red: 0.025, green: 0.202, blue: 0.236)
    private let teal = Color(red: 0, green: 0.466, blue: 0.486)
    private let sand = Color(red: 1, green: 0.989, blue: 0.952)
    private let gold = Color(red: 1, green: 0.791, blue: 0.278)
    private var done: Bool { model.notice.step == .done }
    private var failed: Bool { model.failure != nil }

    private var banner: some View {
        ZStack(alignment: .trailing) {
            sea
            if let art = Bundle.main.url(forResource: "Friends", withExtension: "jpg"),
               let image = NSImage(contentsOf: art) {
                Image(nsImage: image).resizable().scaledToFill()
                    .frame(width: 371, height: 192).clipped()
                    .overlay(LinearGradient(colors: [sea, sea.opacity(0)], startPoint: .leading, endPoint: UnitPoint(x: 0.16, y: 0.5)))
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 7) {
                    Image(systemName: "ipad.landscape")
                    Text("iPad installer").fontWeight(.semibold)
                }.font(.system(size: 14, design: .rounded)).foregroundStyle(.white.opacity(0.91))
                Text("Island").foregroundStyle(sand)
                Text("Survival").foregroundStyle(gold).padding(.top, -12)
            }
            .font(.system(size: 45, weight: .black, design: .rounded))
            .padding(.leading, 33).padding(.top, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
        }.frame(height: 192)
    }

    private var stages: some View {
        HStack(spacing: 8) {
            ForEach(Array(["Connect", "Sign", "Install", "Open"].enumerated()), id: \.offset) { i, label in
                let current = model.notice.step.rawValue
                let active = i <= current
                HStack(spacing: 6) {
                    Image(systemName: i < current ? "checkmark.circle.fill" : "\(i+1).circle.fill")
                        .font(.system(size: 18))
                    Text(label).font(.system(size: 13, weight: .bold, design: .rounded))
                }.fixedSize().foregroundStyle(active ? teal : sea.opacity(0.63))
                if i < 3 { Capsule().fill(i < current ? teal : sea.opacity(0.13)).frame(height: 2) }
            }
        }
    }

    private var action: String {
        if done { return "Done" }
        if failed { return "Try again" }
        if model.busy { return model.notice.step == .connect ? "Waiting for iPad" : "Working…" }
        return "Install and open"
    }

    var body: some View {
        VStack(spacing: 0) {
            banner
            VStack(alignment: .leading, spacing: 0) {
                stages.padding(.bottom, 22)
                Text(failed ? "Setup needs attention" : model.notice.title)
                    .font(.system(size: 24, weight: .bold, design: .rounded))
                Text(model.failure ?? model.notice.detail)
                    .font(.system(size: 15)).lineSpacing(3).foregroundStyle(sea.opacity(0.85))
                    .fixedSize(horizontal: false, vertical: true).padding(.top, 6)
                Spacer(minLength: 12)
                Divider().padding(.bottom, 17)
                HStack(spacing: 12) {
                    Image(systemName: done ? "checkmark.circle.fill" : "cable.connector").font(.system(size: 20))
                    VStack(alignment: .leading, spacing: 3) {
                        Text(model.pad?.label ?? "USB connection").font(.system(size: 14, weight: .semibold))
                            .lineLimit(1).truncationMode(.middle)
                        Text(model.version.isEmpty ? "Local development build" : "Island Survival \(model.version)")
                            .font(.system(size: 12)).foregroundStyle(sea.opacity(0.73))
                    }
                    Spacer()
                    Button {
                        if done { NSApp.terminate(nil) }
                        else if failed { model.start() }
                        else { model.install() }
                    } label: {
                        HStack(spacing: 7) {
                            if model.busy { Image(systemName: "hourglass") }
                            else { Image(systemName: done ? "checkmark" : (failed ? "arrow.clockwise" : "arrow.down.to.line")) }
                            Text(action)
                        }
                        .font(.system(size: 15, weight: .bold, design: .rounded))
                        .frame(width: 182, height: 45)
                        .background((model.pad == nil && !failed) || model.busy ? sea.opacity(0.10) : gold, in: Capsule())
                        .contentShape(Capsule())
                    }
                    .buttonStyle(.plain).disabled(model.busy || (!failed && model.pad == nil))
                }
            }
            .padding(.horizontal, 32).padding(.top, 23).padding(.bottom, 23)
        }
        .frame(width: Self.size.width, height: Self.size.height)
        .foregroundStyle(sea).background(sand).environment(\.colorScheme, .light)
    }
}
