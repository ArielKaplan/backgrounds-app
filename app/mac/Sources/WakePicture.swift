import AppKit

/// Keeps the wallpaper moving on the lock screen after the display has been off (macOS 26).
///
/// When the display of a locked Mac goes off, macOS ends the screen saver for good: after waking, the lock screen shows
/// the desktop picture, and every request to start a screen saver is ignored. But the desktop picture may itself be a
/// screen saver. So while the Mac is locked *and* its display is off, ours takes the place of the desktop picture; at
/// unlock the real one comes back. Nothing extra runs while the Mac is in use, and macOS itself draws it all, underneath
/// the password field. On macOS 15 the lock screen stays black whatever the desktop picture is, so nothing is done there.
final class WakePicture {
    static let shared = WakePicture()

    private let fm = FileManager.default
    /// The wallpaper store as it was. It exists exactly as long as our picture may be in place, so a missed
    /// unlock (a crash, a power cut) is made good at the next start.
    private var backupURL: URL { Store.shared.supportDir.appendingPathComponent("wake-backup.plist") }
    private var pending: DispatchWorkItem?

    private var supported: Bool { ProcessInfo.processInfo.operatingSystemVersion.majorVersion >= 26 }
    var active: Bool { fm.fileExists(atPath: backupURL.path) }

    func start() {
        if !Self.locked { putBack() }
        guard supported else { return }
        let ws = NSWorkspace.shared.notificationCenter
        ws.addObserver(forName: NSWorkspace.screensDidSleepNotification, object: nil, queue: .main) { [weak self] _ in self?.prepare() }
        ws.addObserver(forName: NSWorkspace.screensDidWakeNotification, object: nil, queue: .main) { [weak self] _ in self?.pending?.cancel() }
        let dnc = DistributedNotificationCenter.default()
        // The Mac can also lock a while after its display went off ("require password after ...").
        dnc.addObserver(self, selector: #selector(didLock), name: Notification.Name("com.apple.screenIsLocked"), object: nil, suspensionBehavior: .deliverImmediately)
        dnc.addObserver(self, selector: #selector(didUnlock), name: Notification.Name("com.apple.screenIsUnlocked"), object: nil, suspensionBehavior: .deliverImmediately)
        prepare()        // an update can restart the app while nobody is there
    }

    @objc private func didLock() { prepare() }
    @objc private func didUnlock() {
        pending?.cancel()
        guard active else { return }
        // Let the lock screen fade out first; then the app's own windows cover the desktop picture.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
            guard let self = self, !Self.locked else { return }
            self.putBack()
            DesktopStill.shared.schedule()
        }
    }

    private static var locked: Bool {
        ((CGSessionCopyCurrentDictionary() as? [String: Any])?["CGSSessionScreenIsLocked"] as? NSNumber)?.boolValue ?? false
    }
    private static var dark: Bool { CGDisplayIsAsleep(CGMainDisplayID()) != 0 }

    // MARK: our picture in

    private func prepare() {
        pending?.cancel()
        guard Self.dark else { return }
        let work = DispatchWorkItem { [weak self] in self?.putIn() }
        pending = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.5, execute: work)      // macOS first puts its own away
    }

    private func putIn() {
        guard supported, Self.dark, Self.locked, ScreenSaver.shared.isOn, !ScreenSaver.shared.busy, !DesktopStill.shared.busy,
              let before = try? Data(contentsOf: WallpaperStore.url), let root = WallpaperStore.parse(before) else { return }
        let ours = ScreenSaver.idle(ScreenSaver.shared.installed)
        var changed = false
        func walk(_ n: NSMutableDictionary) {
            for key in ["Desktop", "Linked"] where n[key] != nil && !ScreenSaver.isOurs(n[key]) { n[key] = ours; changed = true }
            for (_, c) in WallpaperStore.children(n) { walk(c) }
        }
        walk(root)
        guard changed else { return }                       // still in place since the last time
        do {
            // Without a way back there is no swap. If ours is in place on another screen, that older backup is the real one.
            if !active || !Self.holdsOurs(WallpaperStore.parse(before)) { try before.write(to: backupURL, options: .atomic) }
            try WallpaperStore.write(root)
            NSLog("Backgrounds: lock screen ready for the next wake")
        } catch { NSLog("Backgrounds: lock screen not prepared: \(error)"); putBack() }
    }

    // MARK: the real picture back

    /// Safe to call at any time; does nothing unless our picture was put in.
    func putBack() {
        pending?.cancel()
        guard active else { return }
        guard let old = (try? Data(contentsOf: backupURL)).flatMap(WallpaperStore.parse), let root = WallpaperStore.read() else { return }
        guard Self.holdsOurs(root) else { try? fm.removeItem(at: backupURL); return }
        Self.restore(root, from: old)
        do { try WallpaperStore.write(root) } catch { NSLog("Backgrounds: desktop picture not put back yet: \(error)"); return }
        NSLog("Backgrounds: desktop picture put back")
        // The backup goes only once macOS has read the store and kept it.
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in
            guard let self = self, self.active, !Self.locked else { return }
            if Self.holdsOurs(WallpaperStore.read()) {
                NSLog("Backgrounds: macOS kept the lock screen's picture, writing the earlier settings")
                if let data = try? Data(contentsOf: self.backupURL), (try? data.write(to: WallpaperStore.url, options: .atomic)) != nil { WallpaperStore.restartAgent() }
            } else { try? self.fm.removeItem(at: self.backupURL) }
        }
    }

    private static func holdsOurs(_ n: NSMutableDictionary?) -> Bool {
        guard let n = n else { return false }
        return ScreenSaver.isOurs(n["Desktop"]) || ScreenSaver.isOurs(n["Linked"]) || WallpaperStore.children(n).contains { holdsOurs($0.1) }
    }

    /// Only entries that hold ours change. One that is new since (a display plugged in meanwhile) gets the picture of another.
    private static func restore(_ root: NSMutableDictionary, from old: NSMutableDictionary) {
        func any(_ n: NSMutableDictionary) -> Any? {
            for key in ["Desktop", "Linked"] { if let d = n[key], !ScreenSaver.isOurs(d) { return d } }
            for (_, c) in WallpaperStore.children(n) { if let d = any(c) { return d } }
            return nil
        }
        let general = any(old)
        func walk(_ n: NSMutableDictionary, _ o: NSMutableDictionary?) {
            for key in ["Desktop", "Linked"] where ScreenSaver.isOurs(n[key]) { if let was = o?[key] ?? general { n[key] = was } }
            for (k, c) in WallpaperStore.children(n) { walk(c, o?[k] as? NSMutableDictionary) }
        }
        walk(root, old)
    }
}
