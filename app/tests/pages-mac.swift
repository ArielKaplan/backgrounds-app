// Runs every wallpaper in WebKit, the engine the Mac app and screen saver use, and checks for script errors, slow
// starts and black pictures. Pages with a director also play each of their events. Usage: pages REPO [name]
import AppKit
import WebKit
setbuf(stdout, nil)
let args = CommandLine.arguments, root = URL(fileURLWithPath: args[1], isDirectory: true)
let names = try! FileManager.default.contentsOfDirectory(atPath: root.path)
    .filter { $0.hasPrefix("Wallpaper - ") && FileManager.default.fileExists(atPath: root.path + "/" + $0 + "/index.html") }
    .filter { args.count < 3 || $0 == "Wallpaper - " + args[2] }.sorted()
var failures = 0

final class Runner: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
    var web: WKWebView!, window: NSWindow!, errors: [String] = [], loaded: (() -> Void)?
    func open(_ name: String, then: @escaping () -> Void) {
        errors = []
        let c = WKWebViewConfiguration()
        c.userContentController.add(self, name: "err")
        c.userContentController.addUserScript(WKUserScript(source: """
            window.addEventListener('error', e => webkit.messageHandlers.err.postMessage(e.message + ' (line ' + e.lineno + ')'));
            for (const k of ['error', 'warn']) { const o = console[k]; console[k] = (...a) => { webkit.messageHandlers.err.postMessage(k + ': ' + a.map(x => x && x.stack ? x.message + ' ' + x.stack : x).join(' ').slice(0, 400)); o.apply(console, a); }; }
            window.__t0 = performance.now(); window.__frames = 0; requestAnimationFrame(function f() { window.__frames++; requestAnimationFrame(f); });
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 800), configuration: c)
        web.navigationDelegate = self
        if window == nil { window = NSWindow(contentRect: web.frame, styleMask: .borderless, backing: .buffered, defer: false); window.isReleasedWhenClosed = false; window.orderFrontRegardless() }
        window.contentView = web; loaded = then
        let page = root.appendingPathComponent(name + "/index.html")
        var u = URLComponents(url: page, resolvingAgainstBaseURL: false)!; u.fragment = "offline"
        web.loadFileURL(u.url!, allowingReadAccessTo: root)
    }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { let f = loaded; loaded = nil; f?() }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { errors.append("the page's process ended") }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { if errors.count < 12 { errors.append("\(m.body)") } }
}
let events = """
const out = { ran: 0, stuck: [], failed: [], ms: 0, kit: typeof mouseEase === 'function' };
if (out.kit) {
  let n = 0, w = 0; director.cool = 1e9; director.cur = null; director.calm();
  for (const e of Object.keys(director.run)) {
    try { director.name = e; director.cur = director.run[e](); director.cur.next(0); let i = 0; const a = performance.now(); while (director.cur && i++ < 2700) { update(1 / 30); if (i % 60 === 0) render(1 / 30); } w += performance.now() - a; n += i; out.ran++; if (director.cur) out.stuck.push(e); }
    catch (x) { out.failed.push(e + ': ' + x.message); }
    director.cur = null; director.calm(); await new Promise(r => setTimeout(r, 0));
  }
  out.ms = w / n;
}
const src = document.querySelector('canvas'), t = document.createElement('canvas'), g = t.getContext('2d'); t.width = 480; t.height = 300;
if (out.kit) { for (let i = 0; i < 240; i++) update(1 / 30); render(1 / 30); }
g.drawImage(src, 0, 0, 480, 300); let lit = 0; const d = g.getImageData(0, 0, 480, 300).data; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) lit++;
out.lit = lit / (d.length / 4) * 100; out.jpg = t.toDataURL('image/jpeg', 0.6).split(',')[1]; out.frames = window.__frames; return JSON.stringify(out);
"""
let app = NSApplication.shared; app.setActivationPolicy(.accessory)
let runner = Runner()
func ok(_ c: Bool, _ s: String) { print((c ? "  ok   " : "  FAIL ") + s); if !c { failures += 1 } }
func next(_ i: Int) {
    guard i < names.count else { print(failures == 0 ? "all passed" : "\(failures) FAILED"); exit(failures == 0 ? 0 : 1) }
    let name = names[i], short = String(name.dropFirst(12)), t0 = Date(); var done = false
    func finish() { if !done { done = true; next(i + 1) } }
    DispatchQueue.main.asyncAfter(deadline: .now() + 150) { if !done { ok(false, "\(short): no answer after 150 s \(runner.errors)"); finish() } }
    runner.open(name) {
        let load = Date().timeIntervalSince(t0)
        DispatchQueue.main.asyncAfter(deadline: .now() + 4) {
            runner.web.callAsyncJavaScript(events, arguments: [:], in: nil, in: .page) { r in
                if done { return }
                switch r {
                case .failure(let e): ok(false, "\(short): \((e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e) \(runner.errors)")
                case .success(let v):
                    let o = (try? JSONSerialization.jsonObject(with: Data((v as? String ?? "{}").utf8))) as? [String: Any] ?? [:]
                    let stuck = o["stuck"] as? [String] ?? [], failed = o["failed"] as? [String] ?? [], kit = o["kit"] as? Bool ?? false, lit = o["lit"] as? Double ?? 0
                    ok(runner.errors.isEmpty && failed.isEmpty && stuck.isEmpty && load < 8,
                       String(format: "%@: loaded in %.1f s, %d frames in 4 s, %d events, %.2f ms per step ", short, load, o["frames"] as? Int ?? 0, o["ran"] as? Int ?? 0, o["ms"] as? Double ?? 0) + (runner.errors + failed + stuck.map { $0 + " never ended" }).joined(separator: " | "))
                    if kit { ok(lit > 0.3, String(format: "%@: picture is not black (%.1f %% lit)", short, lit)); print("JPG \(short)|\(o["jpg"] as? String ?? "")") }
                }
                finish()
            }
        }
    }
}
DispatchQueue.main.async { next(0) }
app.run()
