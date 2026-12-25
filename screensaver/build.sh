#!/bin/bash
# Builds Backgrounds.saver (universal) and Backgrounds-screensaver.zip into screensaver/build/.
# Needs only the Xcode command line tools. An experiment: not part of the app or its releases yet.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
SAVER=build/Backgrounds.saver
if [ -e build ]; then echo "screensaver/build already exists: move it away first"; exit 1; fi
mkdir -p build/obj "$SAVER/Contents/MacOS" "$SAVER/Contents/Resources/Wallpapers"
SDK="$(xcrun --sdk macosx --show-sdk-path)"
SWIFTLIB="$(dirname "$(dirname "$(xcrun -f swiftc)")")/lib/swift/macosx"
for arch in arm64 x86_64; do
  echo "== compiling $arch"
  swiftc -O -parse-as-library -wmo -module-name BackgroundsSaver -target "$arch-apple-macos13.0" -sdk "$SDK" \
    -c SaverView.swift -o "build/obj/$arch.o"
  # a real loadable bundle (MH_BUNDLE), which is what the screen saver host expects
  xcrun clang -bundle -target "$arch-apple-macos13.0" -isysroot "$SDK" -L"$SDK/usr/lib/swift" -L"$SWIFTLIB" \
    -framework AppKit -framework ScreenSaver -framework WebKit "build/obj/$arch.o" -o "build/obj/$arch.bundle"
done
lipo -create -output "$SAVER/Contents/MacOS/Backgrounds" build/obj/arm64.bundle build/obj/x86_64.bundle
cp Info.plist "$SAVER/Contents/Info.plist"; plutil -lint "$SAVER/Contents/Info.plist"
for d in "$ROOT"/Wallpaper\ -\ */; do
  name="$(basename "$d")"; name="${name#Wallpaper - }"
  [ -f "$d/index.html" ] || continue
  rsync -a --exclude '*.zip' --exclude '.DS_Store' "$d" "$SAVER/Contents/Resources/Wallpapers/$name/"
done
codesign --force --deep --sign - "$SAVER"
codesign --verify --verbose "$SAVER"
ditto -c -k --sequesterRsrc --keepParent "$SAVER" build/Backgrounds-screensaver.zip
echo "== built $SAVER"
