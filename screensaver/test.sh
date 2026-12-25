#!/bin/bash
# CI only (it writes a Backgrounds config into the home folder): runs the built saver (1) in a plain window and
# (2) in macOS's own screen saver engine, with the settings and wallpapers folder the app would have written.
set -u
[ "${CI:-}" = true ] || { echo "CI only"; exit 1; }
cd "$(dirname "$0")/.."
mkdir -p smoke
fail=0
check() { if eval "$1"; then echo "  ok   $2"; else echo "  FAIL $2"; fail=$((fail+1)); fi; }
sw_vers
find /System/Library/Frameworks/ScreenSaver.framework /System/Library/ExtensionKit /System/Library/CoreServices -maxdepth 6 -name 'legacyScreenSaver*.appex' 2>/dev/null | while read -r h; do
  echo "host: $h"; lipo -archs "$h/Contents/MacOS/$(basename "$h" .appex)"
  codesign -d --entitlements - --xml "$h" 2>/dev/null | plutil -convert xml1 -o - - 2>/dev/null | grep -E "<key>|<string>|<true" | tr -d '\t\n'; echo
done

# What the app writes
mkdir -p ~/Pictures/Backgrounds ~/Library/Application\ Support/Backgrounds ~/Library/Screen\ Savers
cp -R screensaver/build/Backgrounds.saver/Contents/Resources/Wallpapers/ ~/Pictures/Backgrounds/
python3 - <<'PY'
import json, os
h = os.path.expanduser('~')
json.dump({'folder': h + '/Pictures/Backgrounds', 'settings': {'wallpaper': 'Room', 'params': {'Room': {'hash': 'room=cabin&time=20:30&offline'}}}},
          open(h + '/Library/Application Support/Backgrounds/config.json', 'w'))
PY
cp -R screensaver/build/Backgrounds.saver ~/Library/Screen\ Savers/

cat > /tmp/host.swift <<'EOF'
import AppKit
import ScreenSaver
setbuf(stdout, nil)
let app = NSApplication.shared; app.setActivationPolicy(.accessory)
let b = Bundle(path: NSHomeDirectory() + "/Library/Screen Savers/Backgrounds.saver")!
do { try b.loadAndReturnError() } catch { print("LOAD FAILED \(error)"); exit(1) }
let cls = b.principalClass as! ScreenSaverView.Type
let f = NSScreen.main!.frame
let v = cls.init(frame: NSRect(origin: .zero, size: f.size), isPreview: false)!
let w = NSWindow(contentRect: f, styleMask: .borderless, backing: .buffered, defer: false)
w.level = .screenSaver; w.contentView = v; w.orderFrontRegardless(); v.startAnimation()
DispatchQueue.main.asyncAfter(deadline: .now() + 14) { v.stopAnimation(); print("subviews after stop: \(v.subviews.count)"); exit(0) }
app.run()
EOF
echo "== plain window"
if swiftc -o /tmp/host /tmp/host.swift; then
  /tmp/host > smoke/host.txt 2>&1 &
  sleep 11; screencapture -x smoke/1-window.png; wait; cat smoke/host.txt
fi
check 'grep -Eq "Room \| your settings \| [1-9][0-9]* fps" smoke/host.txt' 'plain window: reads settings and animates'
check 'grep -q "subviews after stop: 0" smoke/host.txt' 'page removed when stopped'

echo "== real screen saver engine"
defaults -currentHost write com.apple.screensaver moduleDict -dict moduleName Backgrounds path "$HOME/Library/Screen Savers/Backgrounds.saver" type -int 0
# Since macOS 14 the choice lives in the wallpaper store, as the "Idle" part of each entry.
STORE="$HOME/Library/Application Support/com.apple.wallpaper/Store/Index.plist"
python3 - "$STORE" <<'PY'
import datetime, os, plistlib, sys
p = sys.argv[1]
d = plistlib.load(open(p, 'rb')) if os.path.exists(p) else {}
print('store before:', {k: (list(v) if isinstance(v, dict) else v) for k, v in d.items()})
url = 'file://' + os.path.expanduser('~/Library/Screen%20Savers/Backgrounds.saver')
now = datetime.datetime.now()
idle = {'Content': {'Choices': [{'Configuration': plistlib.dumps({'module': {'relative': url}}, fmt=plistlib.FMT_BINARY),
                                 'Files': [], 'Provider': 'com.apple.wallpaper.choice.screen-saver'}], 'Shuffle': '$null'},
        'LastSet': now, 'LastUse': now}
def everywhere(n):   # per-display and per-Space entries override the general ones
    if not isinstance(n, dict): return
    if 'Linked' in n: n['Desktop'] = n.pop('Linked'); n['Type'] = 'individual'; n['Idle'] = idle
    if 'Idle' in n: n['Idle'] = idle
    for k, v in n.items():
        if k not in ('Idle', 'Desktop'): everywhere(v)
everywhere(d)
os.makedirs(os.path.dirname(p), exist_ok=True)
plistlib.dump(d, open(p, 'wb'), fmt=plistlib.FMT_BINARY)
PY
killall -9 WallpaperAgent 2>/dev/null; sleep 5   # -9: a polite stop lets it write its old choice back
cat > /tmp/store.py <<'PY'
import plistlib, sys
def show(n, path=''):
    if not isinstance(n, dict): return
    for k, v in n.items():
        if k in ('Idle', 'Linked'):
            for c in v.get('Content', {}).get('Choices', []):
                try: cfg = plistlib.loads(c['Configuration'])
                except Exception as e: cfg = c.get('Configuration')
                print('  store', path + '/' + k, c.get('Provider'), str(cfg)[:160], [x for x in v['Content'] if x != 'Choices'])
        elif k != 'Desktop': show(v, path + '/' + str(k)[:8])
show(plistlib.load(open(sys.argv[1], 'rb')))
PY
echo "store after:"; python3 /tmp/store.py "$STORE"
open -a /System/Library/CoreServices/ScreenSaverEngine.app
sleep 14
ps ax | grep -i "[s]creensaver" | tee smoke/ps-running.txt
screencapture -x smoke/2-engine.png
# Dismiss it the way a key press does: ask the login window to stop it.
cat > /tmp/stop.swift <<'EOF'
import Foundation
let h = dlopen("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login", RTLD_NOW)
guard let s = dlsym(h, "SACScreenSaverStopNow") else { print("no stop function"); exit(1) }
print("stop returned", unsafeBitCast(s, to: (@convention(c) () -> Int32).self)())
EOF
swiftc -o /tmp/stop /tmp/stop.swift && /tmp/stop; T0=$(date +%s)
for i in $(seq 1 25); do pgrep -f 'MacOS/legacyScreenSaver' >/dev/null || break; sleep 1; done
echo "host process gone after $(( $(date +%s) - T0 )) s (gives up at 25)"
screencapture -x smoke/3-stopped.png
echo "-- after stopping:"; ps ax | grep -i "[s]creensaver" | tee smoke/ps-stopped.txt
echo "-- engine decisions:"; /usr/bin/log show --last 1m --info --style compact --predicate '(process CONTAINS[c] "ScreenSaver" OR process CONTAINS "Wallpaper") AND (eventMessage CONTAINS[c] "saver" OR eventMessage CONTAINS[c] "module" OR eventMessage CONTAINS[c] "idle")' 2>/dev/null | grep -viE "xpc connection|TCC|runningboard" | cut -c1-330 | head -45 | sed 's/^/LOG /'
/usr/bin/log show --last 2m --style compact --predicate 'eventMessage CONTAINS "BackgroundsSaver" OR (process BEGINSWITH "legacyScreenSaver" AND messageType >= error)' > smoke/engine-log.txt 2>/dev/null
grep "legacyScreenSaver.*BackgroundsSaver" smoke/engine-log.txt | cut -c12-300 | sed 's/^/SAVER /'
check 'grep legacyScreenSaver smoke/engine-log.txt | grep -q "fps"' 'real engine: our saver ran in the macOS host'
check 'grep legacyScreenSaver smoke/engine-log.txt | grep -Eq "Room \| your settings \| [1-9][0-9]* fps"' 'real engine: reads settings and animates'
# small copies in the log, readable without downloading the artifact
for f in 1-window 2-engine 3-stopped; do
  sips -Z 900 -s format jpeg -s formatOptions 55 "smoke/$f.png" --out "/tmp/$f.jpg" >/dev/null && { echo "IMG $f"; base64 -b 4000 -i "/tmp/$f.jpg" | sed 's/^/B64 /'; echo "END $f"; }
done
check 'grep -q "BackgroundsSaver: stopAnimation\|BackgroundsSaver: com.apple.screensaver" smoke/engine-log.txt' 'real engine: saver is told to stop'
check '! grep -q legacyScreenSaver smoke/ps-stopped.txt' 'real engine: nothing left running afterwards'
[ $fail -gt 0 ] && { echo "$fail FAILED"; exit 1; }
echo "all passed"
