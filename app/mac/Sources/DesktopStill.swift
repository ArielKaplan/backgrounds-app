import AppKit

/// "Match the lock screen picture": sets the macOS desktop picture to a still of the wallpaper that is playing.
/// macOS shows that picture on a normal lock until the screen saver starts. The app's own windows cover it otherwise.
/// Everything macOS had is backed up first (its wallpaper store, which also covers dynamic and aerial pictures) and
/// put back when this is turned off.
final class DesktopStill {
    static let shared = DesktopStill()
    var onChange: (() -> Void)?
    private(set) var busy = false
    private(set) var error: String?
    private var pending: DispatchWorkItem?
    private var misses = 0
    private var latest: [String: URL] = [:]      // screen id -> still

    private let fm = FileManager.default
    private var dir: URL { Store.shared.supportDir.appendingPathComponent("Stills", isDirectory: true) }
    private var backupURL: URL { Store.shared.supportDir.appendingPathComponent("desktop-backup.plist") }
    private static let marker = "/Backgrounds/Stills/"

    var isOn: Bool { Store.shared.extra["matchDesktop"] as? Bool ?? false }
    func stateJSON() -> [String: Any] { ["on": isOn, "busy": busy, "error": error ?? NSNull()] }

    func start() {
        // setDesktopImageURL only reaches the Space being shown, so each Space is done when it is visited.
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.activeSpaceDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self?.useLatest() }
        }
        // Day turns to night in many wallpapers.
        Timer.scheduledTimer(withTimeInterval: 1800, repeats: true) { [weak self] _ in self?.schedule(0) }
        schedule()
    }

    func set(_ on: Bool, done: @escaping () -> Void) {
        guard !busy, on != isOn else { done(); return }
        WakePicture.shared.putBack()
        error = nil
        if on {
            do { try backUp() } catch {
                self.error = "Your current desktop picture couldn't be saved, so nothing was changed."
                done(); return
            }
            Store.shared.setExtra("matchDesktop", true)
            schedule(0)
            done()
        } else {
            pending?.cancel()
            Store.shared.setExtra("matchDesktop", false)
            busy = true
            restore { [weak self] in self?.busy = false; done(); self?.onChange?() }
        }
    }

    // MARK: taking and setting the still

    /// Called after every change of wallpaper or options; waits for the new page to have drawn.
    func schedule(_ delay: Double = 6) {
        guard isOn else { return }
        pending?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.refresh() }
        pending = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    private func refresh() {
        guard isOn, !WakePicture.shared.active else { return }
        for info in WallpaperManager.screens() {
            guard let win = WallpaperManager.shared.window(info.id) else {     // no wallpaper on this screen: its own picture
                latest[info.id] = nil
                if let now = NSWorkspace.shared.desktopImageURL(for: info.screen), now.path.contains(Self.marker) { setOriginal(info) }
                continue
            }
            win.still { [weak self] image in
                guard let self = self, self.isOn else { return }
                // Hidden behind a full-screen window, or nothing drawn yet: try again later.
                guard let image = image, let jpeg = Self.jpeg(image) else {
                    self.misses += 1
                    if self.misses <= 3 { NSLog("Backgrounds: no still yet (\(image == nil ? "page hidden or loading" : "nothing drawn"))") }
                    self.schedule(self.misses < 10 ? 4 : 60); return
                }
                self.misses = 0
                do {
                    try self.fm.createDirectory(at: self.dir, withIntermediateDirectories: true)
                    // A new name each time, because macOS keeps showing the old picture for a known one.
                    let url = self.dir.appendingPathComponent("\(info.id)-\(Int(Date().timeIntervalSince1970)).jpg")
                    try jpeg.write(to: url, options: .atomic)
                    self.latest[info.id] = url
                    self.useLatest()
                    self.tidy(info.id)
                } catch { NSLog("Backgrounds: still not saved: \(error)") }
            }
        }
    }

    private func useLatest() {
        guard isOn, !WakePicture.shared.active else { return }
        for info in WallpaperManager.screens() {
            guard let url = latest[info.id], NSWorkspace.shared.desktopImageURL(for: info.screen)?.path != url.path else { continue }
            do { try NSWorkspace.shared.setDesktopImageURL(url, for: info.screen, options: [.imageScaling: NSImageScaling.scaleProportionallyUpOrDown.rawValue, .allowClipping: true]) }
            catch { NSLog("Backgrounds: desktop picture not set: \(error)") }
        }
    }

    /// Other Spaces may still show an older still until they are visited, so a few are kept.
    private func tidy(_ id: String) {
        let old = ((try? fm.contentsOfDirectory(atPath: dir.path)) ?? []).filter { $0.hasPrefix(id + "-") && $0.hasSuffix(".jpg") }.sorted()
        for name in old.dropLast(12) { try? fm.removeItem(at: dir.appendingPathComponent(name)) }
    }

    /// nil for a picture of one single colour: the page hadn't drawn (or couldn't be captured).
    private static func jpeg(_ image: NSImage) -> Data? {
        guard let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return nil }
        var px = [UInt8](repeating: 0, count: 32 * 32 * 4)
        let drawn = px.withUnsafeMutableBytes { buf -> Bool in
            guard let c = CGContext(data: buf.baseAddress, width: 32, height: 32, bitsPerComponent: 8, bytesPerRow: 128,
                                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            c.draw(cg, in: CGRect(x: 0, y: 0, width: 32, height: 32))
            return true
        }
        guard drawn, let lo = px.enumerated().filter({ $0.offset % 4 != 3 }).map({ $0.element }).min(),
              let hi = px.enumerated().filter({ $0.offset % 4 != 3 }).map({ $0.element }).max(), hi - lo > 6 else { return nil }
        return NSBitmapImageRep(cgImage: cg).representation(using: .jpeg, properties: [.compressionFactor: 0.92])
    }

    // MARK: backup and restore

    private func backUp() throws {
        var urls = Store.shared.extra["originalDesktop"] as? [String: String] ?? [:]
        for info in WallpaperManager.screens() {
            if let u = NSWorkspace.shared.desktopImageURL(for: info.screen), !u.path.contains(Self.marker) { urls[info.id] = u.path }
        }
        Store.shared.setExtra("originalDesktop", urls)
        guard WallpaperStore.used else { return }
        let data = try Data(contentsOf: WallpaperStore.url)
        guard let root = WallpaperStore.parse(data) else { throw UpdateError("unreadable") }
        // Never replace a good backup by one that already holds our own stills.
        if !Self.holdsStill(root) || !fm.fileExists(atPath: backupURL.path) { try data.write(to: backupURL, options: .atomic) }
    }

    private func setOriginal(_ info: WallpaperManager.ScreenInfo) {
        guard let path = (Store.shared.extra["originalDesktop"] as? [String: String])?[info.id], fm.fileExists(atPath: path) else { return }
        try? NSWorkspace.shared.setDesktopImageURL(URL(fileURLWithPath: path), for: info.screen, options: [:])
    }

    private func restore(done: @escaping () -> Void) {
        latest = [:]
        let old = (try? Data(contentsOf: backupURL)).flatMap(WallpaperStore.parse)
        guard WallpaperStore.used, let old = old, let before = try? Data(contentsOf: WallpaperStore.url), let root = WallpaperStore.parse(before) else {
            WallpaperManager.screens().forEach(setOriginal)
            done(); return
        }
        Self.putBack(root, from: old)
        do { try WallpaperStore.write(root) } catch { NSLog("Backgrounds: \(error)") }
        // Look again once macOS has read it (it replaces a store it doesn't like).
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) { [weak self] in
            guard let self = self else { return }
            if WallpaperStore.read().map({ Self.holdsStill($0) }) ?? true {
                NSLog("Backgrounds: desktop picture not taken back by the store, setting it directly")
                WallpaperManager.screens().forEach(self.setOriginal)
            }
            done()
        }
    }

    private static func isStill(_ part: Any?) -> Bool {
        guard let c = (part as? NSDictionary)?["Content"] as? NSDictionary, let list = c["Choices"] as? [NSDictionary] else { return false }
        return list.contains {
            let cfg = ($0["Configuration"] as? Data).flatMap { try? PropertyListSerialization.propertyList(from: $0, options: [], format: nil) }
            return "\(cfg ?? "") \($0["Files"] ?? "")".contains(marker)
        }
    }

    static func holdsStill(_ n: NSMutableDictionary) -> Bool {
        isStill(n["Desktop"]) || isStill(n["Linked"]) || WallpaperStore.children(n).contains { holdsStill($0.1) }
    }

    /// Only entries that show one of our stills change; pictures chosen by hand since then stay.
    private static func putBack(_ root: NSMutableDictionary, from old: NSMutableDictionary) {
        func any(_ n: NSMutableDictionary) -> Any? {
            if let d = n["Desktop"] ?? n["Linked"], !isStill(d) { return d }
            for (_, c) in WallpaperStore.children(n) { if let d = any(c) { return d } }
            return nil
        }
        let general = any(old)
        func walk(_ n: NSMutableDictionary, _ o: NSMutableDictionary?) {
            for key in ["Desktop", "Linked"] where isStill(n[key]) {
                if let was = [o?["Desktop"], o?["Linked"], general].compactMap({ $0 }).first(where: { !isStill($0) }) { n[key] = was }
            }
            for (k, c) in WallpaperStore.children(n) { walk(c, o?[k] as? NSMutableDictionary) }
        }
        walk(root, old)
    }
}

/// macOS 14+: the file where macOS keeps every display's and Space's desktop picture and screen saver.
enum WallpaperStore {
    static var used: Bool { ProcessInfo.processInfo.operatingSystemVersion.majorVersion >= 14 }
    static var url: URL {
        FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/com.apple.wallpaper/Store/Index.plist")
    }
    static func parse(_ data: Data) -> NSMutableDictionary? {
        (try? PropertyListSerialization.propertyList(from: data, options: .mutableContainers, format: nil)) as? NSMutableDictionary
    }
    static func read() -> NSMutableDictionary? { (try? Data(contentsOf: url)).flatMap(parse) }
    static func write(_ root: NSMutableDictionary) throws {
        try PropertyListSerialization.data(fromPropertyList: root, format: .binary, options: 0).write(to: url, options: .atomic)
        restartAgent()
    }
    /// macOS restarts it at once. -9: asked politely, it first writes its old choice back.
    static func restartAgent() {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/killall"); p.arguments = ["-9", "WallpaperAgent"]
        p.standardError = FileHandle.nullDevice
        if (try? p.run()) != nil { p.waitUntilExit() }
    }
    static func children(_ n: NSMutableDictionary) -> [(String, NSMutableDictionary)] {
        n.compactMap { k, v in
            guard let k = k as? String, !["Idle", "Desktop", "Linked"].contains(k), let d = v as? NSMutableDictionary else { return nil }
            return (k, d)
        }
    }
}
