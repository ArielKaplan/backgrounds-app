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
sleep 1
/System/Library/CoreServices/ScreenSaverEngine.app/Contents/MacOS/ScreenSaverEngine -module Backgrounds > smoke/engine.txt 2>&1 &
sleep 14
ps ax | grep -i "[s]creensaver" | tee smoke/ps-running.txt
screencapture -x smoke/2-engine.png
killall ScreenSaverEngine 2>/dev/null; sleep 6
echo "-- after stopping:"; ps ax | grep -i "[s]creensaver" | tee smoke/ps-stopped.txt
/usr/bin/log show --last 1m --style compact --predicate 'eventMessage CONTAINS "BackgroundsSaver" OR (process BEGINSWITH "legacyScreenSaver" AND messageType >= error)' > smoke/engine-log.txt 2>/dev/null
grep -v "host\[" smoke/engine-log.txt | cut -c1-300 | head -60
check 'grep legacyScreenSaver smoke/engine-log.txt | grep -q "fps"' 'real engine: our saver ran in the macOS host'
check 'grep legacyScreenSaver smoke/engine-log.txt | grep -Eq "Room \| your settings \| [1-9][0-9]* fps"' 'real engine: reads settings and animates'
[ $fail -gt 0 ] && { echo "$fail FAILED"; exit 1; }
echo "all passed"
