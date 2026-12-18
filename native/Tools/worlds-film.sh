#!/bin/bash
# Feed numbered frames from the review player to ffmpeg. Reuse the game's
# own mono soundtracks, starting each as that destination comes into view.
set -euo pipefail
cd "$(dirname "$0")/.."
app="$PWD/Builds/Touch Review.app"
info="$app/Contents/Info.plist"
if [[ ! -f "$info" || $(plutil -extract CFBundleIdentifier raw "$info") != *.review ]]; then
  echo "Build the touch review player first." >&2
  exit 1
fi
if ! command -v ffmpeg >/dev/null; then
  echo "The optional movie export requires ffmpeg." >&2
  exit 1
fi
out="$PWD/Reports/worlds"
folder="$out/tour"
mkdir -p "$folder"
if [[ ${1:-} != --encode ]]; then
  name=$(plutil -extract CFBundleExecutable raw "$info")
  "$app/Contents/MacOS/$name" -screen-width 1280 -screen-height 960 -screen-fullscreen 0 \
    -logFile "$folder/play.log" -islandTour "$folder"
fi
cd "$folder"
grep -q '^ISLAND_TOUR_PASSED 870 frames' play.log
ffmpeg -hide_banner -loglevel error -y -framerate 30 -i 'frames/%04d.jpg' \
  -f f32le -ar 22050 -ac 1 -i Forest.f32le \
  -f f32le -ar 22050 -ac 1 -i Reef.f32le \
  -f f32le -ar 22050 -ac 1 -i City.f32le \
  -filter_complex '
  [1:a]atrim=duration=8.7,afade=t=out:st=8.1:d=0.6[one];
  [2:a]atrim=duration=10.4,afade=t=in:d=0.22,afade=t=out:st=9.8:d=0.6[two];
  [3:a]atrim=duration=10.5,afade=t=in:d=0.22,afade=t=out:st=9.6:d=0.9[three];
  [one][two]acrossfade=d=0.3[sea];
  [sea][three]acrossfade=d=0.3,aresample=44100[music]' \
  -map 0:v -map '[music]' -frames:v 870 -c:v libx264 -threads 4 -pix_fmt yuv420p -crf 18 \
  -preset fast -c:a aac -b:a 128k -movflags +faststart "$out/Island-Survival-Worlds.mp4"
echo "$out/Island-Survival-Worlds.mp4"
