import AppKit
import ScreenSaver
import WebKit
import os

/// Readable in the system log (macOS 26 hides plain NSLog text): log show --predicate 'eventMessage CONTAINS "BackgroundsSaver"'
private let logger = Logger(subsystem: "com.arielkaplan.backgrounds.screensaver", category: "saver")
private func say(_ format: String, _ args: CVarArg...) {
    let line = "BackgroundsSaver: " + String(format: format, arguments: args)
    logger.notice("\(line, privacy: .public)")
    if isatty(2) == 0, ProcessInfo.processInfo.processName == "host" { fputs(line + "\n", stderr) }   // the CI test window
}

/// Plays the wallpaper chosen in the Backgrounds app as a macOS screen saver (so it also runs while the Mac is
/// locked, until a key is pressed). macOS loads this into its own sandboxed host process (legacyScreenSaver), so
/// everything here only *reads* the app's config and wallpapers folder; if that isn't possible, a copy of the
/// built-in wallpapers inside the bundle is used.
@objc(BackgroundsSaverView)
final class BackgroundsSaverView: ScreenSaverView, WKNavigationDelegate, WKScriptMessageHandler {
    private var webView: WKWebView?
    private var choice: Choice?
    private var triedFallback = false
    private var reloads = 0
    private let label = NSTextField(labelWithString: "")
    private var probe: Timer?
    private var lastFrames = 0.0
    private var lastProbe = Date()
    private var probes = 0
    private static var running = 0          // pages currently shown in this process

    override init?(frame: NSRect, isPreview: Bool) {
        super.init(frame: frame, isPreview: isPreview)
        setUp()
    }
    required init?(coder: NSCoder) { super.init(coder: coder); setUp() }

    private func setUp() {
        wantsLayer = true
        layer?.backgroundColor = NSColor.black.cgColor
        animationTimeInterval = 1            // the page animates itself
        let dnc = DistributedNotificationCenter.default()
        for n in ["com.apple.screensaver.willstop", "com.apple.screensaver.didstop"] {
            dnc.addObserver(self, selector: #selector(saverStopped(_:)), name: Notification.Name(n), object: nil,
                            suspensionBehavior: .deliverImmediately)
        }
    }

    // EXPERIMENT, to be removed: what a page that stopped moving looks like from inside, and what wakes it
    private var diag: Timer?, diagFrames = 0.0, box: CALayer?, activity: NSObjectProtocol?
    private func startDiag() {
        guard diag == nil, FileManager.default.fileExists(atPath: Choice.home.appendingPathComponent("Pictures/Backgrounds/.diag").path) else { return }
        for n in ["readd", "reload", "order", "activity"] { DistributedNotificationCenter.default().addObserver(self, selector: #selector(remedy(_:)), name: Notification.Name("bgprobe." + n), object: nil, suspensionBehavior: .deliverImmediately) }
        diag = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in
            guard let self = self, let wv = self.webView else { return }
            let w = self.window
            let head = "win \(w?.isVisible ?? false) occl \(w?.occlusionState.rawValue ?? 0) hidden \(self.isHiddenOrHasHiddenAncestor) screen \(w?.screen != nil) level \(w?.level.rawValue ?? -1) alpha \(w?.alphaValue ?? -1)"
            say("DIAG host alive %@", head)
            wv.evaluateJavaScript("[window.__saverFrames, document.visibilityState, window.__t||(setInterval(function(){window.__t++},100),window.__t=1)].join(' ')") { v, e in say("DIAG page %@ %@", String(describing: v), e?.localizedDescription ?? "") }
        }
    }
    @objc private func remedy(_ n: Notification) {
        say("DIAG remedy %@", n.name.rawValue)
        guard let wv = webView else { return }
        switch n.name.rawValue {
        case "bgprobe.readd": wv.removeFromSuperview(); addSubview(wv)
        case "bgprobe.reload": if let c = choice { load(c) }
        case "bgprobe.order": window?.orderFrontRegardless()
        default: activity = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .latencyCritical], reason: "probe")
        }
    }

    deinit { DistributedNotificationCenter.default().removeObserver(self) }

    /// `isPreview` is unreliable on recent macOS versions; the little preview in System Settings is small.
    private var small: Bool { bounds.width < 500 }

    override var hasConfigureSheet: Bool { false }
    override func draw(_ rect: NSRect) { NSColor.black.setFill(); rect.fill() }
    override func animateOneFrame() {}

    override func startAnimation() {
        super.startAnimation()
        say("startAnimation%@", webView == nil ? "" : " (already playing)")
        guard webView == nil else { return }
        triedFallback = false; reloads = 0
        // One turn later the view is in its window, so the right screen is known.
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.isAnimating, self.webView == nil else { return }
            Self.running += 1
            self.load(Choice.current(for: self.window?.screen))
            self.startDiag()
        }
    }

    override func stopAnimation() {
        super.stopAnimation()
        say("stopAnimation")
        tearDown()
    }

    /// Since macOS 14 the host often keeps old savers alive (and drawing) after they are dismissed.
    /// Stop our page at once, and end the host process if nothing new has started a moment later.
    @objc private func saverStopped(_ note: Notification) {
        say("%@", note.name.rawValue)
        guard !small else { return }
        tearDown()
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
            if Self.running == 0, ProcessInfo.processInfo.processName.hasPrefix("legacyScreenSaver") {
                say("ending the host process")
                exit(0)
            }
        }
    }

    private func tearDown() {
        diag?.invalidate(); diag = nil
        probe?.invalidate(); probe = nil
        label.removeFromSuperview()
        guard let wv = webView else { return }
        webView = nil
        wv.navigationDelegate = nil
        wv.configuration.userContentController.removeScriptMessageHandler(forName: "saver")
        wv.stopLoading()
        wv.removeFromSuperview()
        Self.running = max(0, Self.running - 1)
    }

    // MARK: page

    private func load(_ c: Choice) {
        choice = c
        webView?.configuration.userContentController.removeScriptMessageHandler(forName: "saver")
        webView?.removeFromSuperview()
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        cfg.suppressesIncrementalRendering = true
        // Counts drawn frames, for the test label.
        cfg.userContentController.addUserScript(WKUserScript(
            source: "window.__saverFrames=0;(function f(){window.__saverFrames++;requestAnimationFrame(f)})();",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // Page errors go to the log. A lost graphics context would leave a frozen picture: start the page again.
        cfg.userContentController.addUserScript(WKUserScript(source: """
            (function(){var say=function(k,t){try{webkit.messageHandlers.saver.postMessage([k,String(t)])}catch(e){}},n=0;
            addEventListener('error',function(e){if(n++<5)say('error',e.message)});
            addEventListener('unhandledrejection',function(e){if(n++<5)say('error',e.reason)});
            addEventListener('webglcontextcreationerror',function(e){say('error','WebGL: '+e.statusMessage)},true);
            addEventListener('webglcontextlost',function(){say('lost','graphics context lost')},true)})();
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController.add(self, name: "saver")
        let wv = WKWebView(frame: bounds, configuration: cfg)
        wv.autoresizingMask = [.width, .height]
        wv.navigationDelegate = self
        // The saver's window lives in another process, so WebKit can think it is covered and stop animating.
        if wv.responds(to: Selector(("_setWindowOcclusionDetectionEnabled:"))) {
            wv.setValue(false, forKey: "windowOcclusionDetectionEnabled")
        }
        webView = wv
        addSubview(wv)
        var url = c.file
        if !c.hash.isEmpty, var parts = URLComponents(url: c.file, resolvingAgainstBaseURL: false) {
            parts.percentEncodedFragment = c.hash
            url = parts.url ?? c.file
        }
        say("loading %@ (%@)", url.absoluteString, c.source)
        wv.loadFileURL(url, allowingReadAccessTo: c.root)
        showLabel()
    }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let m = message.body as? [String], m.count == 2, message.webView === webView else { return }
        say("page %@: %@", m[0], m[1])
        guard m[0] == "lost", reloads < 5 else { return }
        reloads += 1
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
            if let self = self, self.webView != nil, let c = self.choice { self.load(c) }
        }
    }

    private func useFallback(_ why: String) {
        say("load failed: %@", why)
        guard !triedFallback, webView != nil else { return }
        triedFallback = true
        load(Choice.bundled(id: choice?.id, hash: choice?.hash ?? "", why: "built-in copy, load failed: \(why)"))
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if webView === self.webView { useFallback(error.localizedDescription) }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if webView === self.webView { useFallback(error.localizedDescription) }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === self.webView { useFallback("page process ended") }
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // Same rule as the app: a wallpaper may never navigate away to a site.
        if action.targetFrame?.isMainFrame == true, let url = action.request.url, !url.isFileURL, url.scheme != "about" {
            decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }

    // MARK: what was loaded and whether it is really animating: logged at the start, and shown on screen for previews

    private func showLabel() {
        probe?.invalidate()
        guard !small else { return }
        label.font = .monospacedSystemFont(ofSize: 13, weight: .regular)
        label.textColor = .white
        label.drawsBackground = true
        label.backgroundColor = NSColor.black.withAlphaComponent(0.65)
        label.removeFromSuperview()
        if choice?.preview == true { addSubview(label, positioned: .above, relativeTo: webView) }
        lastFrames = 0; lastProbe = Date(); probes = 0
        setLabel("starting")
        probe = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in self?.tick() }
    }

    private func setLabel(_ rate: String) {
        let v = Bundle(for: Self.self).object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"
        let os = ProcessInfo.processInfo.operatingSystemVersion
        label.stringValue = " Backgrounds screen saver \(v) | macOS \(os.majorVersion).\(os.minorVersion) | "
            + "\(choice?.id ?? "-") | \(choice?.source ?? "-") | \(rate) "
        label.sizeToFit()
        label.setFrameOrigin(NSPoint(x: 16, y: 16))
    }

    private func tick() {
        webView?.evaluateJavaScript("window.__saverFrames") { [weak self] value, _ in
            guard let self = self, self.probe != nil else { return }
            let n = (value as? NSNumber)?.doubleValue ?? 0, now = Date()
            let rate = Int(((n - self.lastFrames) / max(0.1, now.timeIntervalSince(self.lastProbe))).rounded())
            self.lastFrames = n; self.lastProbe = now; self.probes += 1
            self.setLabel("\(rate) fps")
            say("%@", self.label.stringValue)
            if self.probes >= 5 { self.probe?.invalidate(); self.probe = nil; self.label.removeFromSuperview() }
        }
    }
}

/// Which page to show, from the app's config.json (see Store.swift in the app; read-only here).
struct Choice {
    let id: String, file: URL, root: URL, hash: String, source: String
    var preview = false      // "Try as screen saver" in the app: shows the info label

    /// The real home folder: inside the sandboxed host, NSHomeDirectory() is the host's container.
    static var home: URL {
        if let pw = getpwuid(getuid()), let dir = pw.pointee.pw_dir {
            return URL(fileURLWithPath: String(cString: dir), isDirectory: true)
        }
        return FileManager.default.homeDirectoryForCurrentUser
    }

    static func current(for screen: NSScreen?) -> Choice {
        let config = home.appendingPathComponent("Library/Application Support/Backgrounds/config.json")
        let data: Data
        do { data = try Data(contentsOf: config) } catch {
            say("config: %@", error.localizedDescription)
            return bundled(id: nil, hash: "", why: "built-in copy, can't read app settings")
        }
        let cfg = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
        let settings = cfg["settings"] as? [String: Any] ?? [:]
        var chosen = settings["wallpaper"] as? String
        if settings["arrangement"] as? String == "perScreen", let s = screen,
           let own = (settings["screens"] as? [String: Any])?[screenID(s)] as? String { chosen = own }
        var preview = false
        if let p = cfg["screenSaverPreview"] as? [String: Any], let id = p["id"] as? String,
           let until = p["until"] as? Double, Date().timeIntervalSince1970 < until { chosen = id; preview = true }
        guard let id = chosen else { return bundled(id: nil, hash: "", why: "built-in copy, no wallpaper chosen") }
        let entry = (settings["params"] as? [String: Any])?[id] as? [String: Any]
        let hash = entry?["hash"] as? String ?? ""
        let folder: URL
        if let path = cfg["folder"] as? String, !path.isEmpty { folder = URL(fileURLWithPath: path, isDirectory: true) }
        else { folder = home.appendingPathComponent("Pictures/Backgrounds", isDirectory: true) }
        let item = folder.appendingPathComponent(id)
        let file = ["html", "htm"].contains(item.pathExtension.lowercased()) ? item : item.appendingPathComponent("index.html")
        do { _ = try Data(contentsOf: file) } catch {
            say("wallpaper: %@", error.localizedDescription)
            return bundled(id: id, hash: hash, why: "built-in copy, can't read wallpapers folder")
        }
        return Choice(id: id, file: file, root: folder, hash: hash, source: "your settings", preview: preview)
    }

    static func bundled(id: String?, hash: String, why: String) -> Choice {
        let root = Bundle(for: BackgroundsSaverView.self).resourceURL!.appendingPathComponent("Wallpapers", isDirectory: true)
        if let id = id {
            let file = root.appendingPathComponent(id).appendingPathComponent("index.html")
            if FileManager.default.fileExists(atPath: file.path) {
                return Choice(id: id, file: file, root: root, hash: hash, source: why)
            }
        }
        return Choice(id: "Aquarium", file: root.appendingPathComponent("Aquarium/index.html"), root: root, hash: "", source: why)
    }

    /// Same id as the app uses (WallpaperManager.screenID).
    static func screenID(_ s: NSScreen) -> String {
        guard let num = s.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber else { return s.localizedName }
        let did = CGDirectDisplayID(num.uint32Value)
        if let uuid = CGDisplayCreateUUIDFromDisplayID(did)?.takeRetainedValue(),
           let str = CFUUIDCreateString(nil, uuid) { return str as String }
        return String(did)
    }
}
