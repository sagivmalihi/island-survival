#!/bin/bash
# Prepare a fresh private copy of the device export. Swap the active settings
# only after both the Xcode build and the signature check succeed.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
base="$HOME/.local/share/island-survival/ipad"
active="$base/Setup.plist"
exported="../../Builds/iOS"
if [[ ! -f "$exported/Unity-iPhone.xcodeproj/project.pbxproj" ]]; then
    echo 'Export the iOS project from Unity first.' >&2
    exit 1
fi
mkdir -p "$base"
if [[ ! -f "$active" && -z "${ISLAND_APPLE_TEAM:-}" ]]; then
    echo 'Set ISLAND_APPLE_TEAM to the Xcode team ID for the first build.' >&2
    exit 1
fi
./build.sh
stage="$(mktemp -d "$base/build.XXXXXXXX")"
candidate="$stage/Setup.plist"
trap '[[ ! -e "$candidate" ]] || rm -rf "$stage"' EXIT
if [[ -f "$active" ]]; then
    cp "$active" "$candidate"
else
    plutil -create xml1 "$candidate"
    plutil -insert team -string "$ISLAND_APPLE_TEAM" "$candidate"
fi
chmod 600 "$candidate"
plutil -replace staging -string "$stage" "$candidate"
cp -cR "$exported" "$stage/project"
if [[ "$(plutil -extract CFBundleVersion raw "$stage/project/Info.plist")" == "0" ]]; then
    plutil -replace CFBundleVersion -string 1 "$stage/project/Info.plist"
fi
"../../Builds/Install Island on iPad.app/Contents/MacOS/IslandPad" --warm "$candidate"
mv "$candidate" "$active"
echo 'Prepared Install Island on iPad.app in native/Builds.'
