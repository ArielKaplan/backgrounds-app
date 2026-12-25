import AppKit

/// "Use as screen saver & lock screen": installs Backgrounds.saver (shipped inside the app, source in /screensaver)
/// into ~/Library/Screen Savers and selects it. macOS 14+ keeps the selection in its wallpaper store, as the "Idle"
/// part of each display/Space entry; there is no public way to set it, so the store is edited carefully: only the Idle
/// parts change, a backup is kept, the result is checked, and the backup goes back if macOS doesn't accept it.
final class ScreenSaver: NSObject {
    static let shared = ScreenSaver()
    var onChange: (() -> Void)?
    private(set) var busy = false
    private(set) var error: String?
    private var running = false          // a screen saver is showing
    private var locked = false
    private var lockWhenRunning = false

    private let fm = FileManager.default
    private var home: URL { fm.homeDirectoryForCurrentUser }
    private var bundled: URL? { Bundle.main.url(forResource: "Backgrounds", withExtension: "saver") }
    private var installed: URL { home.appendingPathComponent("Library/Screen Savers/Backgrounds.saver") }
    private var storeURL: URL { home.appendingPathComponent("Library/Application Support/com.apple.wallpaper/Store/Index.plist") }
    private var backupURL: URL { Store.shared.supportDir.appendingPathComponent("screensaver-backup.plist") }
    private var usesStore: Bool { ProcessInfo.processInfo.operatingSystemVersion.majorVersion >= 14 }
    private static let bundleID = "com.arielkaplan.backgrounds.screensaver"
    private static let provider = "com.apple.wallpaper.choice.screen-saver"

    // MARK: state

    var isOn: Bool {
        guard fm.fileExists(atPath: installed.path) else { return false }
        if usesStore { return readStore().map { Self.containsOurs($0) } ?? false }
        return ((pref("moduleDict") as? [String: Any])?["path"] as? String) == installed.path
    }

    /// Seconds without input before macOS starts it; 0 = never. macOS's own default is 20 minutes.
    var delay: Int { (pref("idleTime") as? NSNumber)?.intValue ?? 1200 }

    func stateJSON() -> [String: Any] {
        ["available": bundled != nil, "on": isOn, "busy": busy, "delay": delay, "error": error ?? NSNull()]
    }

    // MARK: life cycle

    func start() {
        // Keep the installed copy in step with the app (also replaces the early test build).
        if fm.fileExists(atPath: installed.path), version(installed) != version(bundled) {
            do { try copySaver() } catch { NSLog("Backgrounds: screen saver not updated: \(error)") }
        }
        // .deliverImmediately: otherwise these wait until this (background) app becomes active.
        for name in ["com.apple.screensaver.didstart", "com.apple.screensaver.didstop", "com.apple.screenIsLocked", "com.apple.screenIsUnlocked"] {
            DistributedNotificationCenter.default().addObserver(self, selector: #selector(systemEvent(_:)), name: Notification.Name(name),
                                                                object: nil, suspensionBehavior: .deliverImmediately)
        }
    }

    @objc private func systemEvent(_ note: Notification) {
        switch note.name.rawValue {
        case "com.apple.screensaver.didstart": running = true; lockIfAsked()
        case "com.apple.screensaver.didstop": running = false
        case "com.apple.screenIsUnlocked": locked = false
        default: screenLocked()
        }
    }

    /// A locked Mac shows the plain desktop picture until the idle time has passed; start playing at once instead.
    private func screenLocked() {
        locked = true
        guard Store.shared.settings["saverOnLock"] as? Bool ?? true, isOn else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
            guard let self = self, self.locked, !self.running, CGDisplayIsAsleep(CGMainDisplayID()) == 0 else { return }
            NSLog("Backgrounds: locked, starting the screen saver")
            // A locked Mac ignores ScreenSaverEngine.app; the login window has its own call for this.
            if let start = Self.loginCall("SACScreenSaverStartNow") { NSLog("Backgrounds: start returned \(start())") } else { self.launchEngine() }
        }
    }

    private static func loginCall(_ name: String) -> (@convention(c) () -> Int32)? {
        guard let lib = dlopen("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login", RTLD_NOW),
              let f = dlsym(lib, name) else { return nil }
        return unsafeBitCast(f, to: (@convention(c) () -> Int32).self)
    }

    /// "Lock Screen" in the menu: starts the wallpaper first and locks over it, so it keeps playing behind the
    /// password field. Locks after 3 s in any case, whether or not the screen saver came up.
    func lockScreen() {
        lockWhenRunning = true
        guard isOn, !running else { lockIfAsked(); return }
        Store.shared.setExtra("screenSaverPreview", nil)
        launchEngine()
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in self?.lockIfAsked() }
    }

    private func lockIfAsked() {
        guard lockWhenRunning else { return }
        lockWhenRunning = false
        if let lock = Self.loginCall("SACLockScreenImmediate") { NSLog("Backgrounds: lock returned \(lock())") }
    }

    // MARK: actions

    func set(_ on: Bool, done: @escaping () -> Void) {
        guard !busy else { done(); return }
        error = nil
        do {
            if on {
                try copySaver()
                if delay == 0 { setDelay(600) }       // "never" would make the switch look broken
            }
            setLegacyChoice(on)
            guard usesStore else { done(); return }
            guard let before = try? Data(contentsOf: storeURL), let root = Self.parse(before) else {
                if on { throw UpdateError("macOS's screen saver setting couldn't be read") }
                done(); return
            }
            if on {
                if !Self.containsOurs(root) { try before.write(to: backupURL, options: .atomic) }
                Self.select(root, idle: Self.idle(installed))
            } else {
                Self.restore(root, from: (try? Data(contentsOf: backupURL)).flatMap(Self.parse))
            }
            try PropertyListSerialization.data(fromPropertyList: root, format: .binary, options: 0).write(to: storeURL, options: .atomic)
            restartAgent()
            busy = true
            // macOS replaces a store it doesn't like with its defaults: look again once it has read it.
            DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
                guard let self = self else { return }
                self.busy = false
                if self.isOn != on {
                    NSLog("Backgrounds: macOS did not keep the screen saver choice")
                    try? before.write(to: self.storeURL, options: .atomic)
                    self.restartAgent()
                    self.needsHand(on)
                }
                done(); self.onChange?()
            }
        } catch {
            NSLog("Backgrounds: screen saver: \(error)")
            if on, fm.fileExists(atPath: installed.path) { needsHand(on) } else { self.error = "Couldn't change the screen saver: \(Updater.friendly(error))" }
            done()
        }
    }

    private func needsHand(_ on: Bool) {
        error = on ? "It's installed, but macOS wants you to pick it: choose \u{201C}Backgrounds\u{201D} in the Screen Saver settings that just opened."
                   : "Pick another screen saver in the settings that just opened."
        openSettings()
    }

    func setDelay(_ seconds: Int) {
        CFPreferencesSetValue("idleTime" as CFString, seconds as CFNumber, Self.domain, kCFPreferencesCurrentUser, kCFPreferencesCurrentHost)
        CFPreferencesSynchronize(Self.domain, kCFPreferencesCurrentUser, kCFPreferencesCurrentHost)
    }

    /// Plays one wallpaper full screen now, whichever is chosen for the desktop. The saver reads this from config.json.
    func preview(_ wallpaper: String?) {
        Store.shared.setExtra("screenSaverPreview", wallpaper.map { ["id": $0, "until": Date().timeIntervalSince1970 + 15] as [String: Any] })
        launchEngine()
    }

    func openSettings() {
        let pane = ProcessInfo.processInfo.operatingSystemVersion.majorVersion >= 26 ? "Wallpaper" : "ScreenSaver"
        if let u = URL(string: "x-apple.systempreferences:com.apple.\(pane)-Settings.extension") { NSWorkspace.shared.open(u) }
    }

    private func launchEngine() {
        NSWorkspace.shared.openApplication(at: URL(fileURLWithPath: "/System/Library/CoreServices/ScreenSaverEngine.app"),
                                           configuration: NSWorkspace.OpenConfiguration()) { _, e in
            if let e = e { NSLog("Backgrounds: screen saver didn't start: \(e)") }
        }
    }

    // MARK: files and preferences

    private func info(_ url: URL?) -> NSDictionary? { url.flatMap { NSDictionary(contentsOf: $0.appendingPathComponent("Contents/Info.plist")) } }
    private func version(_ url: URL?) -> String? { info(url)?["CFBundleShortVersionString"] as? String }

    private func copySaver() throws {
        guard let src = bundled else { throw UpdateError("the screen saver is missing from this copy of the app") }
        if fm.fileExists(atPath: installed.path) {
            guard info(installed)?["CFBundleIdentifier"] as? String == Self.bundleID else {
                throw UpdateError("another screen saver named Backgrounds is already installed")
            }
        }
        let dir = installed.deletingLastPathComponent()
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        let staged = dir.appendingPathComponent(".Backgrounds-new.saver")
        try? fm.removeItem(at: staged)
        try fm.copyItem(at: src, to: staged)
        // The app was already approved by the user; its own screen saver shouldn't be blocked as a separate download.
        run("/usr/bin/xattr", ["-dr", "com.apple.quarantine", staged.path])
        if fm.fileExists(atPath: installed.path) { try fm.removeItem(at: installed) }
        try fm.moveItem(at: staged, to: installed)
    }

    private static let domain = "com.apple.screensaver" as CFString
    private func pref(_ key: String) -> Any? {
        CFPreferencesSynchronize(Self.domain, kCFPreferencesCurrentUser, kCFPreferencesCurrentHost)
        return CFPreferencesCopyValue(key as CFString, Self.domain, kCFPreferencesCurrentUser, kCFPreferencesCurrentHost)
    }

    /// macOS 13 reads the choice from here; later versions ignore it.
    private func setLegacyChoice(_ on: Bool) {
        guard !usesStore else { return }
        var value: Any? = ["moduleName": "Backgrounds", "path": installed.path, "type": 0] as [String: Any]
        if on {
            if !isOn { Store.shared.setExtra("previousSaver", pref("moduleDict")) }
        } else { value = Store.shared.extra["previousSaver"] }
        CFPreferencesSetValue("moduleDict" as CFString, value as CFPropertyList?, Self.domain, kCFPreferencesCurrentUser, kCFPreferencesCurrentHost)
        CFPreferencesSynchronize(Self.domain, kCFPreferencesCurrentUser, kCFPreferencesCurrentHost)
    }

    @discardableResult
    private func run(_ tool: String, _ args: [String]) -> Int32 {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: tool); p.arguments = args
        p.standardError = FileHandle.nullDevice
        do { try p.run() } catch { return -1 }
        p.waitUntilExit()
        return p.terminationStatus
    }

    /// macOS restarts it at once. -9: asked politely, it first writes its old choice back.
    private func restartAgent() { run("/usr/bin/killall", ["-9", "WallpaperAgent"]) }

    // MARK: the wallpaper store

    private func readStore() -> NSMutableDictionary? { (try? Data(contentsOf: storeURL)).flatMap(Self.parse) }

    private static func parse(_ data: Data) -> NSMutableDictionary? {
        (try? PropertyListSerialization.propertyList(from: data, options: .mutableContainers, format: nil)) as? NSMutableDictionary
    }

    private static func idle(_ saver: URL) -> NSDictionary {
        let cfg = try? PropertyListSerialization.data(fromPropertyList: ["module": ["relative": saver.absoluteString.hasSuffix("/")
            ? String(saver.absoluteString.dropLast()) : saver.absoluteString]], format: .binary, options: 0)
        let now = Date()
        return ["Content": ["Choices": [["Configuration": cfg ?? Data(), "Files": [Any](), "Provider": provider] as [String: Any]],
                            "Shuffle": "$null"] as [String: Any], "LastSet": now, "LastUse": now]
    }

    private static func isOurs(_ part: Any?) -> Bool {
        guard let c = (part as? NSDictionary)?["Content"] as? NSDictionary, let list = c["Choices"] as? [NSDictionary] else { return false }
        return list.contains {
            guard $0["Provider"] as? String == provider, let d = $0["Configuration"] as? Data,
                  let cfg = (try? PropertyListSerialization.propertyList(from: d, options: [], format: nil)) as? [String: Any],
                  let path = (cfg["module"] as? [String: Any])?["relative"] as? String else { return false }
            return path.contains("/Backgrounds.saver")
        }
    }

    private static func children(_ n: NSMutableDictionary) -> [(String, NSMutableDictionary)] {
        n.compactMap { k, v in
            guard let k = k as? String, !["Idle", "Desktop", "Linked"].contains(k), let d = v as? NSMutableDictionary else { return nil }
            return (k, d)
        }
    }

    private static func containsOurs(_ n: NSMutableDictionary) -> Bool {
        isOurs(n["Idle"]) || children(n).contains { containsOurs($0.1) }
    }

    /// Per-display and per-Space entries override the general ones, so all of them are set.
    private static func select(_ n: NSMutableDictionary, idle: NSDictionary) {
        if let both = n["Linked"] {            // one choice for desktop and screen saver: split it, desktop unchanged
            n["Desktop"] = both; n["Type"] = "individual"; n["Idle"] = idle
            n.removeObject(forKey: "Linked")
        } else if n["Idle"] != nil { n["Idle"] = idle }
        for (_, c) in children(n) { select(c, idle: idle) }
    }

    /// Puts back what each entry had. The desktop picture is left as it is now, in case it was changed since.
    private static func restore(_ root: NSMutableDictionary, from old: NSMutableDictionary?) {
        func anyIdle(_ n: NSMutableDictionary?) -> Any? {
            guard let n = n else { return nil }
            if let i = n["Idle"] ?? n["Linked"], !isOurs(i) { return i }
            for (_, c) in children(n) { if let i = anyIdle(c) { return i } }
            return nil
        }
        let general = anyIdle(old)
        func walk(_ n: NSMutableDictionary, _ o: NSMutableDictionary?) {
            if isOurs(n["Idle"]) {
                if let both = o?["Linked"] as? NSDictionary, both.isEqual(n["Desktop"]) {
                    n["Linked"] = both; n["Type"] = "linked"
                    n.removeObject(forKey: "Idle"); n.removeObject(forKey: "Desktop")
                } else if let was = o?["Idle"] ?? o?["Linked"] ?? general ?? n["Desktop"] { n["Idle"] = was }
            }
            for (k, c) in children(n) { walk(c, o?[k] as? NSMutableDictionary) }
        }
        walk(root, old)
    }
}
