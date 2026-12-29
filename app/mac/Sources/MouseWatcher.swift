import AppKit

/// "React to the mouse" (off by default): tells the wallpaper under the pointer where it is and when it is clicked.
/// It only listens: the wallpaper windows stay click-through, so icons and windows get every click as before.
/// Watching the mouse (unlike the keyboard) needs no permission. While nothing moves, nothing runs.
/// Pages that react define `wallpaperMouse(type, x, y)` ('move' / 'down' / 'leave', x and y from 0 to 1) and have a
/// "mouse" entry in their settings block.
final class MouseWatcher {
    private var monitors: [Any] = []
    private weak var current: WallpaperWindow?       // the window that was told last
    private var lastMove = 0.0
    private var trailing: DispatchWorkItem?
    private var layers: [Int: Int] = [:]             // window number -> window level, for the windows seen lately
    private let windows: () -> [WallpaperWindow]
    private let desktopTop = Int(CGWindowLevelForKey(.desktopIconWindow))

    init(windows: @escaping () -> [WallpaperWindow]) { self.windows = windows }

    func set(_ on: Bool) {
        guard on == monitors.isEmpty else { return }
        if on {
            let mask: NSEvent.EventTypeMask = [.mouseMoved, .leftMouseDragged, .leftMouseDown]
            if let m = NSEvent.addGlobalMonitorForEvents(matching: mask, handler: { [weak self] e in self?.handle(e) }) { monitors.append(m) }
            // Over our own settings window the global monitor is silent.
            if let m = NSEvent.addLocalMonitorForEvents(matching: mask, handler: { [weak self] e in self?.handle(e); return e }) { monitors.append(m) }
        } else {
            monitors.forEach(NSEvent.removeMonitor)
            monitors = []
            trailing?.cancel(); trailing = nil
            leave()
        }
        NSLog("Backgrounds: mouse reactions \(on ? "on" : "off")")
    }

    private func handle(_ e: NSEvent) {
        if e.type == .leftMouseDown { trailing?.cancel(); trailing = nil; send("down"); return }
        // At most 30 a second (the wallpapers draw no faster), and always the last position.
        let now = ProcessInfo.processInfo.systemUptime, due = lastMove + 1.0 / 30
        if now >= due { send("move"); return }
        guard trailing == nil else { return }
        let work = DispatchWorkItem { [weak self] in self?.send("move") }
        trailing = work
        DispatchQueue.main.asyncAfter(deadline: .now() + (due - now), execute: work)
    }

    private func send(_ type: String) {
        trailing = nil
        lastMove = ProcessInfo.processInfo.systemUptime
        let p = NSEvent.mouseLocation
        guard let win = windows().first(where: { NSMouseInRect(p, $0.frame, false) }), win.reactsToMouse, overDesktop(p) else { leave(); return }
        if win !== current { leave(); current = win }
        let f = win.frame
        win.mouse(type, (p.x - f.minX) / f.width, (f.maxY - p.y) / f.height)
    }

    private func leave() {
        current?.mouse("leave", 0, 0)
        current = nil
    }

    /// Is the desktop itself (or one of its icons) under the pointer, rather than a window, the Dock or a menu?
    private func overDesktop(_ p: NSPoint) -> Bool {
        let n = NSWindow.windowNumber(at: p, belowWindowWithWindowNumber: 0)
        guard n > 0 else { return true }
        if let l = layers[n] { return l <= desktopTop }
        let info = CGWindowListCopyWindowInfo([.optionIncludingWindow], CGWindowID(n)) as? [[String: Any]]
        guard let l = info?.first?[kCGWindowLayer as String] as? Int else { return false }
        if layers.count > 200 { layers = [:] }
        layers[n] = l
        return l <= desktopTop
    }
}
