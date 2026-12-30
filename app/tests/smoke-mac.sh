#!/bin/bash
# CI smoke test: launches the built app and checks its desktop-level wallpaper windows and settings window.
set -u
cd "$(dirname "$0")/../.."
SHOTS=smoke; mkdir -p "$SHOTS"
APP=app/mac/build/Backgrounds.app
fail=0
check() { if eval "$1"; then echo "  ok   $2"; else echo "  FAIL $2"; fail=$((fail+1)); fi; }

sw_vers
open "$APP"
sleep 20
check 'pgrep -x Backgrounds >/dev/null' 'app is running'
check '[ -f ~/Pictures/Backgrounds/Aquarium/index.html ]' 'built-in wallpapers copied to ~/Pictures/Backgrounds'
check '[ -f ~/Library/Application\ Support/Backgrounds/config.json ]' 'config.json written'
echo "  wallpapers: $(ls ~/Pictures/Backgrounds | tr '\n' ',')"

cat > /tmp/windows.swift <<'EOF'
import CoreGraphics
import AppKit
let desktop = Int(CGWindowLevelForKey(.desktopWindow))
let list = CGWindowListCopyWindowInfo([.optionAll], kCGNullWindowID) as? [[String: Any]] ?? []
var wall = 0, settings = 0
for w in list where (w[kCGWindowOwnerName as String] as? String) == "Backgrounds" {
    let layer = w[kCGWindowLayer as String] as? Int ?? 0
    let b = w[kCGWindowBounds as String] as? [String: Any] ?? [:]
    let onscreen = w[kCGWindowIsOnscreen as String] as? Bool ?? false
    print("  window layer=\(layer) onscreen=\(onscreen) bounds=\(b)")
    if layer == desktop && onscreen { wall += 1 }
    if layer == 0 && onscreen { settings += 1 }
}
for s in NSScreen.screens { print("  screen \(s.localizedName) \(s.frame)") }
print("RESULT \(wall) \(settings)")
EOF
out="$(swift /tmp/windows.swift 2>&1)"; echo "$out"
res=($(echo "$out" | grep RESULT))
check '[ "${res[1]:-0}" -ge 1 ]' "wallpaper window(s) at desktop level (${res[1]:-0})"
check '[ "${res[2]:-0}" -ge 1 ]' "settings window open on first launch (${res[2]:-0})"
screencapture -x "$SHOTS/mac-1-first-launch.png" || echo "  (screencapture failed)"

# Second launch must not start another copy (LaunchServices reuses the running app).
open "$APP"; sleep 3
check '[ "$(pgrep -x Backgrounds | wc -l | tr -d " ")" = 1 ]' 'single instance'

osascript -e 'tell application "System Events" to set visible of every process whose name is "Backgrounds" to false' 2>/dev/null
sleep 3
screencapture -x "$SHOTS/mac-2-desktop.png" || true
log show --last 2m --predicate 'process == "Backgrounds"' --style compact 2>/dev/null | tail -40 > "$SHOTS/mac-log.txt"
cat "$SHOTS/mac-log.txt" | grep -i backgrounds | tail -20
pkill -x Backgrounds; sleep 2

# Settings written the way the settings page writes them reach the wallpaper: Old Terminal in green.
python3 - <<'PY'
import json, os
p = os.path.expanduser('~/Library/Application Support/Backgrounds/config.json')
c = json.load(open(p))
c['settings']['wallpaper'] = 'Old Terminal'
c['settings'].setdefault('params', {})['Old Terminal'] = {'values': {'color': 'green'}, 'hash': 'color=green'}
json.dump(c, open(p, 'w'))
PY
open "$APP"; sleep 15
check 'pgrep -x Backgrounds >/dev/null' 'app restarts with edited settings'
check 'grep -q "color=green" ~/Library/Application\ Support/Backgrounds/config.json' 'settings kept after restart'
osascript -e 'tell application "System Events" to set visible of every process whose name is "Backgrounds" to false' 2>/dev/null
sleep 2
screencapture -x "$SHOTS/mac-3-terminal-green.png" || true
pkill -x Backgrounds; sleep 2

# React to the mouse: a test page turns green when the pointer moves over the desktop, blue on a click and red when
# it leaves. The pointer really moves (events posted to the system); the colour is read from a screenshot.
mkdir -p ~/Pictures/Backgrounds/MouseTest
cat > ~/Pictures/Backgrounds/MouseTest/index.html <<'EOF'
<!DOCTYPE html><html><head><script type="application/json" id="wallpaper-settings">
{"name": "MouseTest", "mouse": "Changes colour.", "params": []}
</script></head><body style="background:#000"><script>
window.wallpaperMouse = (type, x, y) => { document.body.style.background = type === 'down' ? '#00f' : type === 'leave' ? '#f00' : Math.abs(x - 0.3) < 0.02 && Math.abs(y - 0.6) < 0.02 ? '#0f0' : '#ff0'; };
</script></body></html>
EOF
cat > /tmp/mouse.swift <<'EOF'
import AppKit
// mouse move X Y | mouse click X Y | mouse color FILE X Y   (X and Y are fractions of the main screen, from the top left)
let a = CommandLine.arguments, n = a.count, fx = Double(a[n - 2])!, fy = Double(a[n - 1])!
if a[1] == "color" {
    let rep = NSBitmapImageRep(data: try! Data(contentsOf: URL(fileURLWithPath: a[2])))!
    let c = rep.colorAt(x: Int(fx * Double(rep.pixelsWide)), y: Int(fy * Double(rep.pixelsHigh)))!.usingColorSpace(.sRGB)!
    let r = c.redComponent > 0.6, g = c.greenComponent > 0.6, b = c.blueComponent > 0.6
    print(r && g ? "yellow" : r ? "red" : g ? "green" : b ? "blue" : "black")
} else {
    let s = CGDisplayBounds(CGMainDisplayID()), p = CGPoint(x: s.minX + fx * s.width, y: s.minY + fy * s.height)
    func post(_ t: CGEventType, _ q: CGPoint) { CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: q, mouseButton: .left)?.post(tap: .cghidEventTap); usleep(60_000) }
    for i in 0..<6 { post(.mouseMoved, CGPoint(x: p.x - 30 + Double(i) * 6, y: p.y)) }
    if a[1] == "click" { post(.leftMouseDown, p); post(.leftMouseUp, p) }
}
EOF
swiftc -o /tmp/mouse /tmp/mouse.swift
mouse_config() { python3 - "$1" <<'PY'
import json, os, sys
p = os.path.expanduser('~/Library/Application Support/Backgrounds/config.json')
c = json.load(open(p))
c['settings']['wallpaper'] = 'MouseTest'
c['settings']['mouseReactions'] = sys.argv[1] == 'on'
json.dump(c, open(p, 'w'))
PY
open "$APP"; sleep 10
osascript -e 'tell application "System Events" to set visible of every process whose name is "Backgrounds" to false' 2>/dev/null
sleep 1; }
colour() { sleep 1; screencapture -x "$SHOTS/mac-mouse-$1.png"; /tmp/mouse color "$SHOTS/mac-mouse-$1.png" 0.45 0.75; }
mouse_config off
/tmp/mouse move 0.3 0.6; c="$(colour off)"
check '[ "$c" = black ]' "mouse reactions off: the page hears nothing ($c)"
pkill -x Backgrounds; sleep 2
mouse_config on
/tmp/mouse move 0.3 0.6; c="$(colour move)"
check '[ "$c" = green ]' "mouse reactions on: the page follows the pointer ($c)"
/tmp/mouse click 0.3 0.6; c="$(colour click)"
check '[ "$c" = blue ]' "a click on the desktop reaches the page ($c)"
/tmp/mouse move 0.3 0.6; /tmp/mouse move 0.5 0.003; c="$(colour menubar)"
check '[ "$c" = red ]' "over the menu bar the pointer has left ($c)"
log show --last 2m --predicate 'process == "Backgrounds"' --style compact 2>/dev/null | grep "mouse reactions"
pkill -x Backgrounds
rm -rf ~/Pictures/Backgrounds/MouseTest
if [ $fail -gt 0 ]; then echo "$fail FAILED"; exit 1; fi
echo "all passed"
