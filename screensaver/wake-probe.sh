#!/bin/bash
# CI only, an experiment: what happens to the screen saver when the display of a locked Mac goes off and on again?
set -u
[ "${CI:-}" = true ] || { echo "CI only"; exit 1; }
cd "$(dirname "$0")/.."; sw_vers; pmset -g | grep -i sleep; pmset -g assertions | head -20
APP=app/mac/build/Backgrounds.app; CONFIG="$HOME/Library/Application Support/Backgrounds/config.json"
python3 -m venv /tmp/venv && /tmp/venv/bin/pip install -q pillow
cat > /tmp/diff.py <<'PY'
import sys
from PIL import Image, ImageChops
a, b = (Image.open(f).convert('RGB').resize((960, 600)).crop((0, 170, 960, 560)) for f in sys.argv[1:3])
d = ImageChops.difference(a, b).convert('L').tobytes(); print(round(100 * sum(1 for v in d if v > 3) / len(d), 2), '% moved; mean', round(sum(b.convert('L').tobytes()) / (960 * 390), 1))
PY
cat > /tmp/state.swift <<'EOF'
import CoreGraphics
let d = CGSessionCopyCurrentDictionary() as? [String: Any]
print("locked", d?["CGSSessionScreenIsLocked"] ?? 0, "asleep", CGDisplayIsAsleep(CGMainDisplayID()), "idle", CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!))
EOF
cat > /tmp/sac.swift <<'EOF'
import Foundation
let h = dlopen("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login", RTLD_NOW)
guard let s = dlsym(h, CommandLine.arguments[1]) else { print("no", CommandLine.arguments[1]); exit(1) }
print(CommandLine.arguments[1], unsafeBitCast(s, to: (@convention(c) () -> Int32).self)())
EOF
cat > /tmp/watch.swift <<'EOF'
import AppKit
setbuf(stdout, nil)
let f = DateFormatter(); f.dateFormat = "HH:mm:ss.SSS"
func p(_ n: Notification) { let s = n.name.rawValue; if s.contains("creen") || s.contains("ake") || s.contains("leep") || s.contains("ession") { print(f.string(from: Date()), "NOTE", s) } }
DistributedNotificationCenter.default().addObserver(forName: nil, object: nil, queue: .main, using: p)
for s in ["com.apple.screensaver.didstart", "com.apple.screensaver.willstop", "com.apple.screensaver.didstop", "com.apple.screenIsLocked", "com.apple.screenIsUnlocked"] {
    DistributedNotificationCenter.default().addObserver(forName: Notification.Name(s), object: nil, queue: .main) { n in print(f.string(from: Date()), "NAMED", n.name.rawValue) } }
NSWorkspace.shared.notificationCenter.addObserver(forName: nil, object: nil, queue: .main, using: p)
NSApplication.shared.setActivationPolicy(.accessory); NSApplication.shared.run()
EOF
for n in state sac watch; do swiftc -o /tmp/$n /tmp/$n.swift || exit 1; done
/tmp/watch > /tmp/watch.txt 2>&1 &
at() { echo "$(date +%H:%M:%S) $*"; }
engine() { open -a /System/Library/CoreServices/ScreenSaverEngine.app; }
look() { screencapture -x /tmp/m1.png; sleep 3; screencapture -x /tmp/m2.png; at "$1: $(/tmp/venv/bin/python /tmp/diff.py /tmp/m1.png /tmp/m2.png) | $(/tmp/state) | hosts $(pgrep -f 'MacOS/legacyScreenSaver' | wc -l | tr -d ' ') engine $(pgrep ScreenSaverEngine | wc -l | tr -d ' ')"
  sips -Z 480 -s format jpeg -s formatOptions 40 /tmp/m2.png --out "/tmp/s.jpg" >/dev/null && { echo "IMG $1"; base64 -b 4000 -i /tmp/s.jpg | sed 's/^/B64 /'; echo "END $1"; }; }
off() { sudo pmset displaysleepnow; sleep "${1:-12}"; at "display off: $(/tmp/state)"; }
wake() { caffeinate -u -t 2 & sleep 4; at "woken: $(/tmp/state)"; }

LW=/System/Library/CoreServices/loginwindow.app/Contents/MacOS/loginwindow
echo "=== loginwindow methods and strings"; strings -a "$LW" | grep -i 'screensaver\|displaysleep\|displaywake\|DidWake\|WillSleep\|preheat\|desktopLayer\|deepidle' | sort -u | cut -c1-200 | head -260
# this VM's helper keeps the display awake; the machine is thrown away afterwards
for p in $(pmset -g assertions | grep -i 'DisplaySleep.*named' | grep -oE 'pid [0-9]+' | cut -c5- | sort -u); do ps -p $p -o pid,comm; sudo kill -9 $p; done
sudo pmset -a displaysleep 1; sleep 2; echo "still blocking:"; pmset -g assertions | grep -i 'DisplaySleep'; ioreg -lw0 | grep -i 'IODisplayWrangler\|DevicePowerState' | head
mkdir -p "$(dirname "$CONFIG")"; echo '{"settings": {"wallpaper": "Room"}}' > "$CONFIG"
defaults -currentHost write com.apple.screensaver idleTime -int 60
START=$(date '+%Y-%m-%d %H:%M:%S')
open "$APP" --args --screen-saver on; sleep 12; pkill -x Backgrounds; sleep 2
open "$APP" --args --lock; sleep 18; look A0-locked
off; wake; look A1-woken; sleep 8; look A2-later; sleep 60; look A3-idle
at "== launch the engine after waking"; off; wake; engine; sleep 6; look B1
at "== SACScreenSaverStartNow after waking"; off; wake; /tmp/sac SACScreenSaverStartNow; sleep 6; look C1
at "== while the display is off"; off 6; engine; sleep 6; wake; look D1
off 6; /tmp/sac SACScreenSaverStartNow; sleep 6; wake; look D2
at "== lock again after waking"; off; wake; /tmp/sac SACLockScreenImmediate; sleep 3; engine; sleep 6; look E1
echo "=== notifications"; cat /tmp/watch.txt | head -150
echo "=== saver"; /usr/bin/log show --start "$START" --style compact --predicate 'subsystem == "com.arielkaplan.backgrounds.screensaver" AND process BEGINSWITH "legacyScreenSaver"' 2>/dev/null | cut -c12-230 | head -150
echo "=== loginwindow"; /usr/bin/log show --start "$START" --style compact --predicate '(process == "loginwindow" OR process == "ScreenSaverEngine" OR process == "WallpaperAgent") AND (eventMessage CONTAINS[c] "screensaver" OR eventMessage CONTAINS[c] "screen saver" OR eventMessage CONTAINS[c] "display")' 2>/dev/null | cut -c12-330 | grep -v -i 'coreanim\|WallpaperAgent\|PMDisplaySleepIsBlocked' | head -500
