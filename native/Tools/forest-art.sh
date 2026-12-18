#!/bin/bash
# Capture the native forest in the isolated review player. On a checkout,
# build "Island > Build touch review player" once before requesting stills.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(awk '/^m_EditorVersion:/ {print $2}' IslandSurvival/ProjectSettings/ProjectVersion.txt)
editor="/Applications/Unity/Hub/Editor/$version/Unity.app/Contents/MacOS/Unity"
app="$PWD/Builds/Touch Review.app"
mkdir -p Reports

run_editor() {
  "$editor" -batchmode -disableManagedDebugger -quit -projectPath "$PWD/IslandSurvival" \
    -buildTarget StandaloneOSX -executeMethod "Island.Editor.IslandArt.$1" \
    -logFile "$PWD/Reports/$1.log"
}

run_view() {
  local info="$app/Contents/Info.plist" player folder log
  if [[ ! -f "$info" || $(plutil -extract CFBundleIdentifier raw "$info") != *.review ]]; then
    echo "Build the touch review player first." >&2
    exit 1
  fi
  player=$(plutil -extract CFBundleExecutable raw "$info")
  folder="$PWD/Reports/$1"
  mkdir -p "$folder"
  log="$folder/photography.log"
  shift
  if ! "$app/Contents/MacOS/$player" -screen-fullscreen 0 -screen-width 1280 -screen-height 960 \
      -logFile "$log" -islandArt "$folder" "$@" || ! grep -q ISLAND_ART_READY "$log"; then
    tail -40 "$log" >&2
    exit 1
  fi
  echo "Saved $folder"
}

case "${1:-views}" in
  bake)
    # No second camera or moving actors in the three offline environment maps.
    run_editor BakeReview
    run_view Panoramas -panoramas 1
    run_editor BuildWithPanoramas
    ;;
  views)
    run_view Forest
    run_view Baked -reflections baked -views 00,01,02,03,04,05,07,08,15
    ;;
  measure)
    run_view Timing -measure 120 -views 12,06,03,02,04,13,19,15,12,03
    cat Reports/Timing/cost.csv
    ;;
  *)
    echo "Usage: native/Tools/forest-art.sh [views|measure|bake]" >&2
    exit 2
    ;;
esac
