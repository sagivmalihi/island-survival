#!/bin/bash
# Build the review player from the Island menu first. Runs on the Mac only.
set -euo pipefail
cd "$(dirname "$0")/.."
app="$PWD/Builds/Touch Review.app"
if [[ ! -d "$app" ]]; then
  echo 'Build the touch review player in Unity first.' >&2
  exit 1
fi
info="$app/Contents/Info.plist"
if [[ $(plutil -extract CFBundleIdentifier raw "$info") != *.review ]]; then
  echo 'Rebuild Touch Review with the Island menu to isolate test preferences from the game.' >&2
  exit 1
fi
name=$(plutil -extract CFBundleExecutable raw "$info")
run_review() {
  local width=$1 height=$2 label=$3 success=$4
  shift 4
  local folder="$PWD/Reports/${width}x${height}"
  local log="$folder/$label.log"
  mkdir -p "$folder"
  echo "Running $label at ${width}x${height}"
  if ! "$app/Contents/MacOS/$name" -screen-width "$width" -screen-height "$height" \
       -screen-fullscreen 0 -logFile "$log" "$@" || ! grep -q "$success" "$log"; then
    tail -45 "$log" >&2
    exit 1
  fi
  grep -E '^(Reviewing|PASS |ISLAND_)' "$log"
}

if [[ $# == 0 ]]; then
  run_review 1152 864 route ISLAND_REVIEW_PASSED
  run_review 1280 800 route ISLAND_REVIEW_PASSED
  run_review 1366 768 route ISLAND_REVIEW_PASSED
elif [[ $# == 1 && $1 == --worlds ]]; then
  for realm in Reef City; do
    run_review 1280 960 "$realm" ISLAND_SOAK_PASSED -islandSoak 65 -islandRealm "$realm"
  done
  run_review 1280 960 postcards ISLAND_WORLDS_PASSED -islandWorlds "$PWD/Reports/Destinations"
  run_review 1152 864 designs ISLAND_CAST_PASSED -islandCast "$PWD/Reports/Characters"
elif [[ $# == 1 && $1 == --soak ]]; then
  run_review 1280 960 soak ISLAND_SOAK_PASSED -islandSoak 900
else
  echo 'Use review.sh for the input checks, --worlds for the new areas and studio or --soak for 15 minutes in the forest.' >&2
  exit 2
fi
