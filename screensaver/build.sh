#!/bin/bash
# Builds Backgrounds.saver (universal) into screensaver/build/ or $OUT. Needs only the Xcode command line tools.
# app/mac/build.sh runs this and ships the result inside the app, which installs it (Sources/ScreenSaver.swift).
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
OUT="${OUT:-build}"
VERSION="${VERSION:-$(tr -d '[:space:]' < ../app/VERSION)}"
SAVER="$OUT/Backgrounds.saver"
if [ -e "$OUT" ]; then echo "$OUT already exists: move it away first"; exit 1; fi
mkdir -p "$OUT/obj" "$SAVER/Contents/MacOS" "$SAVER/Contents/Resources/Wallpapers"
SDK="$(xcrun --sdk macosx --show-sdk-path)"
SWIFTLIB="$(dirname "$(dirname "$(xcrun -f swiftc)")")/lib/swift/macosx"
for arch in arm64 x86_64; do
  echo "== compiling $arch"
  swiftc -O -parse-as-library -wmo -module-name BackgroundsSaver -target "$arch-apple-macos13.0" -sdk "$SDK" \
    -c SaverView.swift -o "$OUT/obj/$arch.o"
  # a real loadable bundle (MH_BUNDLE), which is what the screen saver host expects
  xcrun clang -bundle -target "$arch-apple-macos13.0" -isysroot "$SDK" -L"$SDK/usr/lib/swift" -L"$SWIFTLIB" \
    -framework AppKit -framework ScreenSaver -framework WebKit "$OUT/obj/$arch.o" -o "$OUT/obj/$arch.bundle"
done
lipo -create -output "$SAVER/Contents/MacOS/Backgrounds" $OUT/obj/arm64.bundle $OUT/obj/x86_64.bundle
sed "s|<string>VERSION</string>|<string>$VERSION</string>|g" Info.plist > "$SAVER/Contents/Info.plist"; plutil -lint "$SAVER/Contents/Info.plist"
for d in "$ROOT"/Wallpaper\ -\ */; do
  name="$(basename "$d")"; name="${name#Wallpaper - }"
  [ -f "$d/index.html" ] || continue
  rsync -a --exclude '*.zip' --exclude '.DS_Store' "$d" "$SAVER/Contents/Resources/Wallpapers/$name/"
done
codesign --force --deep --sign - "$SAVER"
codesign --verify --verbose "$SAVER"
echo "== built $SAVER"
