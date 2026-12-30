#!/bin/bash
# CI only (it changes the screen saver, and locks the Mac at the end): turns the screen saver on through the built
# app, then checks it in macOS's own engine. PART (run side by side in CI): core, wallpapers, menu, still or wake.
set -u
[ "${CI:-}" = true ] || { echo "CI only"; exit 1; }
cd "$(dirname "$0")/.."
mkdir -p smoke
fail=0; PART="${PART:-core}"
check() { if eval "$1"; then echo "  ok   $2"; else echo "  FAIL $2"; fail=$((fail+1)); fi; }
sw_vers
APP=app/mac/build/Backgrounds.app
SAVER="$HOME/Library/Screen Savers/Backgrounds.saver"
STORE="$HOME/Library/Application Support/com.apple.wallpaper/Store/Index.plist"
CONFIG="$HOME/Library/Application Support/Backgrounds/config.json"
python3 -m venv /tmp/venv && /tmp/venv/bin/pip install -q pillow

cat > /tmp/store.py <<'PY'
# show <file> | desktops <file>: the choices in macOS's wallpaper store
import plistlib, sys, zlib
def show(n, path=''):
    for k, v in sorted(n.items()):
        if not isinstance(v, dict): continue
        if k in ('Idle', 'Linked', 'Desktop'):
            if sys.argv[1] == 'desktops' and k == 'Idle': continue
            for c in v.get('Content', {}).get('Choices', []):
                try: cfg = plistlib.loads(c['Configuration'])
                except Exception: cfg = c.get('Configuration')
                print('  store', path + '/' + ('Desktop' if sys.argv[1] == 'desktops' else k), c.get('Provider'), (cfg.get('url') or cfg.get('module') or cfg.get('type')) if isinstance(cfg, dict) else cfg, c.get('Files'), zlib.crc32(repr(sorted(cfg.items()) if isinstance(cfg, dict) else cfg).encode()))
        else: show(v, path + '/' + str(k)[:8])
show(plistlib.load(open(sys.argv[2], 'rb')))
PY
cat > /tmp/config.py <<'PY'
# config.py <wallpaper>: play it as the app's "Try as screen saver" button does
import json, os, sys, time
p = os.path.expanduser('~/Library/Application Support/Backgrounds/config.json'); c = json.load(open(p))
c['screenSaverPreview'] = {'id': sys.argv[1], 'until': time.time() + 15}
json.dump(c, open(p, 'w'))
PY
cat > /tmp/diff.py <<'PY'
# percentage of pixels that differ between two screenshots, without the clock and the info label
import sys
from PIL import Image, ImageChops
a, b = (Image.open(f).convert('RGB').resize((960, 600)).crop((0, 170, 960, 560)) for f in sys.argv[1:3])
d = ImageChops.difference(a, b).convert('L').tobytes()
print(round(100 * sum(1 for v in d if v > 3) / len(d), 2))
PY
moves() { screencapture -x /tmp/m1.png; sleep "${1:-4}"; screencapture -x /tmp/m2.png; /tmp/venv/bin/python /tmp/diff.py /tmp/m1.png /tmp/m2.png; }
saverlog() { /usr/bin/log show --start "$1" --style compact --predicate 'subsystem == "com.arielkaplan.backgrounds.screensaver" AND process BEGINSWITH "legacyScreenSaver"' 2>/dev/null | grep BackgroundsSaver | cut -c12-; }
now() { date '+%Y-%m-%d %H:%M:%S'; }
above() { python3 -c "import sys; sys.exit(not $1 > $2)"; }
turn() { pkill -x Backgrounds; sleep 2; open "$APP" --args --screen-saver "$1"; sleep 12; }
cat > /tmp/stop.swift <<'EOF'
import Foundation
let h = dlopen("/System/Library/PrivateFrameworks/login.framework/Versions/Current/login", RTLD_NOW)
guard let s = dlsym(h, "SACScreenSaverStopNow") else { print("no stop function"); exit(1) }
print("stop returned", unsafeBitCast(s, to: (@convention(c) () -> Int32).self)())
EOF
swiftc -o /tmp/stop /tmp/stop.swift
engine() { open -a /System/Library/CoreServices/ScreenSaverEngine.app; }
cat > /tmp/locked.swift <<'EOF'
import CoreGraphics
let d = CGSessionCopyCurrentDictionary() as? [String: Any]
print(d?["CGSSessionScreenIsLocked"] ?? 0)
EOF
swiftc -o /tmp/locked /tmp/locked.swift
locked() { [ "$(/tmp/locked)" = 1 ]; }
gone() { for i in $(seq 1 25); do pgrep -f 'MacOS/legacyScreenSaver' >/dev/null || return 0; sleep 1; done; return 1; }

shot() { screencapture -x "/tmp/$1.png"; sips -Z 900 -s format jpeg -s formatOptions 55 "/tmp/$1.png" --out "smoke/$1.jpg" >/dev/null && { echo "IMG $1"; base64 -b 4000 -i "smoke/$1.jpg" | sed "s/^/B64 /"; echo "END $1"; }; }

echo "== turning it on in the app"
mkdir -p "$(dirname "$CONFIG")"
# The macOS 26 and Intel CI machines are virtual and can't show any WebGL picture (not even a plain colour), so Flow is
# only checked on macOS 15 / Apple silicon.
WEBGL=; [ "$(uname -m)" = arm64 ] && [ "$(sw_vers -productVersion | cut -d. -f1)" = 15 ] && WEBGL=1
W=Aquarium; [ -n "$WEBGL" ] && W=Flow; case "$PART" in menu|wake) W=Room;; esac
echo '{"settings": {"wallpaper": "'$W'"}}' > "$CONFIG"
echo "before:"; python3 /tmp/store.py show "$STORE"; cp "$STORE" /tmp/before.plist
turn on
echo "after:"; python3 /tmp/store.py show "$STORE"
check '[ -d "$SAVER" ] && codesign --verify "$SAVER"' 'installed, signature intact'
check '[ "$(defaults read "$SAVER/Contents/Info" CFBundleShortVersionString)" = "$(tr -d "[:space:]" < app/VERSION)" ]' 'same version as the app'
check 'python3 /tmp/store.py show "$STORE" | grep Idle | grep -q Backgrounds.saver' 'selected in macOS'
check '! python3 /tmp/store.py show "$STORE" | grep Idle | grep -vq Backgrounds.saver' 'selected on every display and Space'
check '[ "$(python3 /tmp/store.py desktops "$STORE")" = "$(python3 /tmp/store.py desktops /tmp/before.plist)" ]' 'desktop picture untouched'

if [ "$PART" = core ]; then
cat > /tmp/host.swift <<'EOF'
import AppKit
import ScreenSaver
import WebKit
setbuf(stdout, nil)
let app = NSApplication.shared; app.setActivationPolicy(.accessory)
let b = Bundle(path: NSHomeDirectory() + "/Library/Screen Savers/Backgrounds.saver")!
do { try b.loadAndReturnError() } catch { print("LOAD FAILED \(error)"); exit(1) }
let cls = b.principalClass as! ScreenSaverView.Type
let f = NSScreen.main!.frame
let v = cls.init(frame: NSRect(origin: .zero, size: f.size), isPreview: false)!
let w = NSWindow(contentRect: f, styleMask: .borderless, backing: .buffered, defer: false)
w.level = .screenSaver; w.contentView = v; w.orderFrontRegardless(); v.startAnimation()
DispatchQueue.main.asyncAfter(deadline: .now() + 7) {
    let js = "(function(){var c=document.querySelector('canvas'),g=c.getContext('webgl')||c.getContext('webgl2');if(!g)return 'no WebGL';var x=g.getExtension('WEBGL_debug_renderer_info');return [c.width+'x'+c.height,'lost '+g.isContextLost(),'error '+g.getError(),x&&g.getParameter(x.UNMASKED_RENDERER_WEBGL),'errors '+(window.__err||'')].join(', ')})()"
    for case let w as WKWebView in v.subviews { w.evaluateJavaScript(js) { r, e in print("canvas: \(r ?? "-") \(e?.localizedDescription ?? "")") } }
}
DispatchQueue.main.asyncAfter(deadline: .now() + 14) { v.stopAnimation(); print("subviews after stop: \(v.subviews.count)"); exit(0) }
app.run()
EOF
echo "== plain window"
if swiftc -o /tmp/host /tmp/host.swift; then
  /tmp/host > smoke/host.txt 2>&1 &
  sleep 11; shot 1-window; wait; cat smoke/host.txt
fi
check 'grep -Eq "$W \| your settings \| [1-9][0-9]* fps" smoke/host.txt' 'plain window: reads settings and animates'
check 'grep -q "subviews after stop: 0" smoke/host.txt' 'page removed when stopped'


echo "== real screen saver engine: $W"
T=$(now); engine; sleep 9; M=$(moves 4); shot 2-engine
/tmp/stop
if locked; then echo "  --   this Mac locked itself, so the saver rightly keeps playing (shutdown not checked)"
else check 'gone' 'nothing left running after it is dismissed'; fi
L="$(saverlog "$T")"; echo "$L" | cut -c1-260; echo "moved: $M %"
check 'echo "$L" | grep -Eq "$W \| your settings \| [1-9][0-9]+ fps"' 'plays the wallpaper chosen in the app'
check 'above "$M" 1' "$W moves ($M % of the picture changed in 4 s)"

elif [ "$PART" = wallpapers ]; then
  echo "== every wallpaper, as Try as screen saver plays it"
  for d in "$HOME/Pictures/Backgrounds"/*/; do
    n="$(basename "$d")"; python3 /tmp/config.py "$n"
    for try in 1 2; do       # these machines stall now and then: a missing answer gets one more, longer try
      T=$(now); engine; sleep $((3 + 4 * try)); M=$(moves 2); /tmp/stop >/dev/null; gone
      F="$(saverlog "$T" | grep "| $n | your settings" | grep -oE "[0-9]+ fps" | tail -1)"; [ -n "$F" ] && break; echo "       $n: no answer, trying again"
    done
    [ "$n" = "Split-Flap Board" ] && { check '[ -n "$F" ] && [ "${F% fps}" -ge 10 ]' "$n: ${F:-not shown} (mostly still between messages)"; continue; }
    case "$n" in Flow|"Code Rain"|"Laser Lines"|"Light Pegs"|Constellations|"Radar Room"|"Circuit City"|"Old Terminal"|"Pin Wall") [ -z "$WEBGL" ];; *) false;; esac && { check '[ -n "$F" ]' "$n: ${F:-never answered}"; echo "  --   $n: picture not checked (no WebGL on this machine)"; continue; }
    check '[ -n "$F" ] && [ "${F% fps}" -ge 10 ] && above "$M" 0' "$n: ${F:-not shown}, $M % changed in 2 s"
  done
fi

if [ "$PART" = core ]; then
echo "== turning it off and on again"
turn off; echo "off:"; python3 /tmp/store.py show "$STORE"
check '[ "$(python3 /tmp/store.py show "$STORE")" = "$(python3 /tmp/store.py show /tmp/before.plist)" ]' 'the earlier screen saver is back'
turn on
check 'python3 /tmp/store.py show "$STORE" | grep Idle | grep -q Backgrounds.saver' 'on again'
fi
pkill -x Backgrounds; sleep 1; open "$APP"; sleep 8      # a normal start, as after a login

if [ "$PART" = still ]; then
echo "== matching still as the desktop picture"
match() { pkill -x Backgrounds; sleep 2; open "$APP" --args --match-desktop "$1"; sleep 18; }
python3 /tmp/store.py desktops "$STORE" > /tmp/d0
T=$(now); match on; /usr/bin/log show --start "$T" --style compact --predicate 'process == "Backgrounds" AND eventMessage CONTAINS "Backgrounds:"' 2>/dev/null | tail -8 | cut -c1-220; shot 7-desktop; ls -l "$HOME/Library/Application Support/Backgrounds/Stills"; python3 /tmp/store.py desktops "$STORE" | tee /tmp/d1
check 'grep -q Backgrounds/Stills /tmp/d1' 'macOS uses the still'
check 'python3 /tmp/store.py show "$STORE" | grep Idle | grep -q Backgrounds.saver' 'screen saver still selected'
match off; python3 /tmp/store.py desktops "$STORE" | tee /tmp/d2
check 'diff /tmp/d0 /tmp/d2' 'turning it off brings back the earlier desktop picture'
shot 8-back
match on
sed 's/SACScreenSaverStopNow/SACLockScreenImmediate/; s/stop returned/lock returned/' /tmp/stop.swift > /tmp/lock.swift
swiftc -o /tmp/lock /tmp/lock.swift; /tmp/lock; sleep 8; shot 6-still
B=$(/tmp/venv/bin/python -c "from PIL import Image; d=Image.open('/tmp/6-still.png').convert('L').resize((96,60)).crop((0,20,96,45)).tobytes(); print(round(100*sum(v>12 for v in d)/len(d)))")
check 'locked' 'locked the normal way'
check 'above "$B" 40' "the lock screen shows the wallpaper's still ($B % of it is picture, not black)"
fi

if [ "$PART" = menu ]; then
echo "== Lock Screen in the app's menu (last: it stays locked)"
pkill -x Backgrounds; sleep 2; T=$(now); open "$APP" --args --lock; sleep 20; M=$(moves 4); shot 5-menu
L="$(saverlog "$T")"; echo "$L" | cut -c1-200
/usr/bin/log show --start "$T" --style compact --predicate 'process == "Backgrounds" AND eventMessage CONTAINS "Backgrounds:"' 2>/dev/null | tail -4
check 'locked' 'the Mac is locked'
check 'echo "$L" | grep -q loading' 'the wallpaper plays'
check 'above "$M" 0.3' "and keeps moving on the lock screen ($M % changed in 4 s)"
fi
if [ "$PART" = wake ]; then
echo "== the display of the locked Mac goes off and on again"
cat > /tmp/state.swift <<'EOF'
import CoreGraphics
let d = CGSessionCopyCurrentDictionary() as? [String: Any]
print("locked \(d?["CGSSessionScreenIsLocked"] ?? 0) asleep \(CGDisplayIsAsleep(CGMainDisplayID()))")
EOF
swiftc -o /tmp/state /tmp/state.swift
cat > /tmp/type.swift <<'EOF'
import CoreGraphics
import Foundation
let src = CGEventSource(stateID: .hidSystemState)
for (code, text) in [(0, "a"), (1, "s"), (2, "d"), (3, "f")] as [(CGKeyCode, String)] {
    for down in [true, false] {
        let e = CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: down)!, u = Array(text.utf16)
        e.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u); e.post(tap: .cghidEventTap); usleep(40000)
    }
}
EOF
swiftc -o /tmp/type /tmp/type.swift
off() { sudo pmset displaysleepnow; sleep "${1:-12}"; echo "$(date +%T) off: $(/tmp/state)"; }
wake() { caffeinate -u -t 1; sleep "${1:-3}"; echo "$(date +%T) woken: $(/tmp/state)"; }
is() { /tmp/state | grep -q "$1"; }
desk() { python3 /tmp/store.py desktops "$STORE"; }
applog() { /usr/bin/log show --start "$1" --style compact --predicate 'subsystem == "com.arielkaplan.backgrounds"' 2>/dev/null | cut -c12-200; }
hosts() { pgrep -f MacOS/legacyScreenSaver | wc -l | tr -d ' '; }
BACKUP="$HOME/Library/Application Support/Backgrounds/wake-backup.plist"
NEW=; [ "$(sw_vers -productVersion | cut -d. -f1)" -ge 26 ] && NEW=1
# These machines keep the display awake through a helper; each one is thrown away afterwards.
for p in $(pmset -g assertions | grep -i 'DisplaySleep.*named' | grep -oE 'pid [0-9]+' | cut -c5- | sort -u); do sudo kill -9 "$p"; done
sudo pmset -a displaysleep 30; defaults -currentHost write com.apple.screensaver idleTime -int 60; desk > /tmp/d0; T0=$(now)

echo "-- off and on while no password is needed yet: everything must be as before"
for try in 1 2 3; do       # macOS counts idle time anew after this, so the screen saver can start by itself
  off 10; wake; sleep 8
  is "locked 0" && check 'desk | diff /tmp/d0 -' 'desktop picture unchanged after unlocking'
  check '[ ! -e "$BACKUP" ]' 'nothing left to put back'
  for i in $(seq 25); do sleep 3; [ "$(hosts)" -gt 0 ] && break 2; done
done
if [ "$(hosts)" -gt 0 ]; then echo "  ok   the screen saver starts by itself"
else echo "  --   it didn't start by itself on this machine, started by hand"; engine; sleep 8; check '[ "$(hosts)" -gt 0 ]' 'the screen saver runs'; fi
sleep 310                  # these Macs ask for a password only 5 minutes after that
echo "-- off and on while locked"
off 14; desk
if [ -n "$NEW" ]; then check 'is "asleep 1"' 'the display stays off'; check '[ -e "$BACKUP" ] && desk | grep -q Backgrounds.saver' 'the lock screen is prepared'
else check 'desk | diff /tmp/d0 -' 'left alone on this macOS version'; fi
T=$(now); wake 2; M=$(moves 3); shot 9-woken; saverlog "$T" | tail -5 | cut -c1-200
check 'locked' 'still locked'
[ -n "$NEW" ] && check 'above "$M" 0.3' "the wallpaper moves at once after waking ($M % changed in 3 s)"
off; wake 2; M=$(moves 3); shot 10-woken-again
[ -n "$NEW" ] && check 'above "$M" 0.3' "and after the next time ($M %)"
screencapture -x /tmp/k0.png; /tmp/type; sleep 1; shot 11-typed
check 'locked' 'typing reaches the password field, the Mac stays locked'
sudo pmset -a displaysleep 1; for i in $(seq 40); do sleep 3; is "asleep 1" && break; done
check 'is "asleep 1"' 'the display still goes off by itself on the lock screen'
wake
echo "-- the app quits while the Mac is locked (as for an update)"
osascript -e 'quit app "Backgrounds"' || pkill -x Backgrounds; sleep 5
check 'desk | diff /tmp/d0 -' 'the desktop picture is back'
echo "-- the app is killed while its picture is in place"
if [ -n "$NEW" ]; then
open "$APP"; sleep 6; off 14; check 'desk | grep -q Backgrounds.saver' 'prepared again'; pkill -9 -x Backgrounds; sleep 1; wake
check '[ -e "$BACKUP" ]' 'the way back is kept'
fi
check 'python3 /tmp/store.py show "$STORE" | grep Idle | grep -q Backgrounds.saver' 'screen saver still selected'
applog "$T0"; saverlog "$T0" | grep -v fps | tail -40 | cut -c1-160
fi
[ $fail -gt 0 ] && { echo "$fail FAILED"; exit 1; }
echo "all passed"
