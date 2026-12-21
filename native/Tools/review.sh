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
elif [[ $# == 1 && $1 == --expedition ]]; then
  run_review 1280 960 expedition ISLAND_JOURNEY_PASSED -islandExpedition
elif [[ $# == 1 && $1 == --motion ]]; then
  run_review 1280 960 motion ISLAND_JOURNEY_PASSED -islandExpedition -islandMotion
  # One image gives the HTML reader exact scrubbing on a local file URL.
  magick montage -font /System/Library/Fonts/Menlo.ttc -crop 768x960+256+0 Reports/1280x960/motion-[0-9][0-9].png \
    -tile 8x8 -geometry 384x480+0+0 -quality 83 Reports/1280x960/jump.webp
elif [[ $# == 1 && $1 == --worlds ]]; then
  for realm in Reef City; do
    run_review 1280 960 "$realm" ISLAND_SOAK_PASSED -islandSoak 65 -islandRealm "$realm"
  done
  run_review 1280 960 postcards ISLAND_WORLDS_PASSED -islandWorlds "$PWD/Reports/Destinations"
  run_review 1152 864 designs ISLAND_CAST_PASSED -islandCast "$PWD/Reports/Characters"
elif [[ $# == 1 && $1 == --maze ]]; then
  # A stand-in child plays one whole round in each treasure maze. Look at the pictures.
  run_review 1280 960 maze ISLAND_MAZE_PASSED -islandMaze "$PWD/Reports/Mazes"
  # The same screens on a wide laptop window, in one maze.
  run_review 1366 768 maze-wide ISLAND_MAZE_PASSED -islandMaze "$PWD/Reports/Mazes/wide" -islandRealm Forest
elif [[ $1 == --animals && $# -le 2 ]]; then
  # Every four-legged body (or the one named) standing, trotting, galloping, leaping, armed,
  # dressed and swimming. Look at the pictures.
  run_review 960 720 animals ISLAND_GAITS_PASSED -islandGaits "$PWD/Reports/Animals" ${2:+-islandBody "$2"}
elif [[ $# == 1 && $1 == --maze-timings ]]; then
  run_review 1280 960 maze-timings ISLAND_MAZE_TIMED -islandMazeTimings 90
elif [[ $# == 1 && $1 == --timings ]]; then
  for realm in Reef City; do
    run_review 1280 960 "$realm" ISLAND_SOAK_PASSED -islandSoak 90 -islandRealm "$realm"
  done
  run_review 1280 960 soak ISLAND_SOAK_PASSED -islandSoak 900
elif [[ $# == 1 && $1 == --soak ]]; then
  run_review 1280 960 soak ISLAND_SOAK_PASSED -islandSoak 900
else
  echo 'Use review.sh for the input checks, --expedition for anatomy, weapons and maps, --motion for the jump study, --worlds for the areas and studio, --maze for a round in each treasure maze, --animals [Wolf] for pictures of the four-legged bodies moving, --maze-timings for their frame times, --soak for 15 minutes in the forest or --timings for all three measured routes.' >&2
  exit 2
fi
