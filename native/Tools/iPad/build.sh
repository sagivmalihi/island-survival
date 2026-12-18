#!/bin/bash
# Build a local Mac utility. The game, development profiles and key references
# are outside this bundle. No network access, device changes or keychain required.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p ../../Builds
work="$(mktemp -d ../../Builds/.IslandInstaller.XXXXXXXX)"
trap 'rm -rf "$work"' EXIT
app="$work/Install Island on iPad.app"
target="../../Builds/Install Island on iPad.app"
mkdir -p "$app/Contents/"{MacOS,Resources}
cp ../../../docs/native/expedition/friends.jpg "$app/Contents/Resources/Friends.jpg"
cp Info.plist "$app/Contents/Info.plist"
icon="../../Builds/Island Survival.app/Contents/Resources/PlayerIcon.icns"
if [[ -f "$icon" ]]; then
    cp "$icon" "$app/Contents/Resources/Island.icns"
else
    plutil -remove CFBundleIconFile "$app/Contents/Info.plist"
fi
xcrun swiftc -swift-version 5 -target "$(uname -m)-apple-macos14.0" -O \
    Device.swift Install.swift Window.swift Main.swift -o "$app/Contents/MacOS/IslandPad"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict "$app"
if [[ -e "$target" ]]; then
    [[ "$(plutil -extract CFBundleIdentifier raw "$target/Contents/Info.plist")" == "com.magicvessel.islandforest.padinstaller" ]]
    mv "$target" "$work/previous.app"
fi
if ! mv "$app" "$target"; then
    if [[ -d "$work/previous.app" ]]; then mv "$work/previous.app" "$target"; fi
    exit 1
fi
echo "Built $target"
