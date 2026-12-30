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
# a password of our own for this throwaway machine's user, so that signing in can be tried
password() { sudo dscl . -delete "/Users/$USER" AuthenticationAuthority; sudo dscl . -passwd "/Users/$USER" asdfgh; dscl . -authonly "$USER" asdfgh && echo "PROBE test password set"; }
cat > /tmp/type.swift <<'EOT'
import CoreGraphics
import Foundation
let src = CGEventSource(stateID: .hidSystemState)
func key(_ code: CGKeyCode, _ text: String?) { for down in [true, false] { let e = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: down)!; if let t = text { let u = Array(t.utf16); e.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u) }; e.post(tap: .cghidEventTap); usleep(40000) } }
let codes: [Character: CGKeyCode] = ["a": 0, "s": 1, "d": 2, "f": 3, "g": 5, "h": 4]
if CommandLine.arguments[1] == "move" { for i in 0..<30 { CGEvent(mouseEventSource: src, mouseType: .mouseMoved, mouseCursorPosition: CGPoint(x: 300 + i * 8, y: 300), mouseButton: .left)!.post(tap: .cghidEventTap); usleep(20000) } }
else { for c in CommandLine.arguments[1] { key(codes[c]!, String(c)) }; if CommandLine.arguments.count > 2 { usleep(300000); key(36, nil) } }
EOT
swiftc -o /tmp/type /tmp/type.swift
cat > /tmp/desk.py <<'PY'
# the screen saver also as the desktop picture, on every display and Space
import plistlib, os
p = os.path.expanduser('~/Library/Application Support/com.apple.wallpaper/Store/Index.plist'); d = plistlib.load(open(p, 'rb')); n = 0
def walk(x):
    global n
    if 'Desktop' in x and 'Idle' in x: x['Desktop']['Content']['Choices'] = x['Idle']['Content']['Choices']; n += 1
    for v in x.values():
        if isinstance(v, dict): walk(v)
walk(d); plistlib.dump(d, open(p, 'wb'), fmt=plistlib.FMT_BINARY); print('entries', n)
PY
cat > /tmp/post.swift <<'EOT'
import Foundation
DistributedNotificationCenter.default().postNotificationName(Notification.Name(CommandLine.arguments[1]), object: nil, userInfo: nil, deliverImmediately: true); sleep(1)
EOT
swiftc -o /tmp/post /tmp/post.swift
STORE="$HOME/Library/Application Support/com.apple.wallpaper/Store/Index.plist"
open "$APP" --args --screen-saver on; sleep 12; pkill -x Backgrounds; sleep 2; touch "$HOME/Pictures/Backgrounds/.diag"
cp "$STORE" /tmp/normal.plist
agent() { killall WallpaperAgent; at "agent restarted ($1)"; }
open "$APP" --args --lock; sleep 18; look A0-locked; /tmp/state | grep -q "locked 1" || { echo "PROBE did not lock"; exit 1; }
# swap the picture while the display is off
off 5; python3 /tmp/desk.py; agent swap; sleep 6; at "after swap: $(/tmp/state)"; wake; look S1-woken; sleep 8; look S2-later
off; wake; look S3-woken-again
password; /tmp/type move; sleep 2; look S4-mouse-moved; /tmp/type asdfgh; sleep 1; look S5-typed; /tmp/type "" enter; sleep 6; look S6-signed-in
cp /tmp/normal.plist "$STORE"; agent restore; sleep 8; look S7-restored
if /tmp/state | grep -q "locked 1"; then echo "PROBE still locked, so what follows starts locked"; fi
# moving before the Mac locks: why does it stop, and what starts it again?
pkill -x Backgrounds; caffeinate -d -t 200 & caffeinate -u -t 5 & python3 /tmp/desk.py; agent diag; sleep 14; look D0-desktop; /tmp/sac SACLockScreenImmediate; caffeinate -u -t 5 & sleep 8; look D1-locked
for r in activity order readd reload; do /tmp/post bgprobe.$r; sleep 5; look "D-$r"; done
agent again; sleep 8; look D-agent
echo "=== notifications"; cat /tmp/watch.txt | head -150
echo "=== saver"; /usr/bin/log show --info --start "$START" --style compact --predicate 'subsystem == "com.arielkaplan.backgrounds.screensaver" AND process BEGINSWITH "legacyScreenSaver"' 2>/dev/null | cut -c12-300 | head -400
echo "=== loginwindow"; /usr/bin/log show --start "$START" --style compact --predicate '(process == "loginwindow" OR process == "ScreenSaverEngine" OR process == "WallpaperAgent") AND (eventMessage CONTAINS[c] "screensaver" OR eventMessage CONTAINS[c] "screen saver" OR eventMessage CONTAINS[c] "display")' 2>/dev/null | cut -c12-330 | grep -v -i 'coreanim\|PMDisplaySleepIsBlocked\|SkyLight\|IOMobileFrame\|lifecycle action nothing\|No property\|updated in runtime\|AppExit\|TAL\]\|setState' | head -500
