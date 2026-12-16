# לשרוד באי · Mac game

A playable Unity trial for Arielle and Sagiv. This folder is separate from the [browser game](../BRIEF.md).
See [the worlds and character studio](../docs/native/WORLDS.md) for the new destinations and how to make a character.
The [forest tour](../docs/native/FOREST-ART.md) covers the river, trees and trails.
The [first Mac review](../docs/native/MAC-REVIEW.md) and
[water experiment](../docs/native/GRAPHICS.md) document the earlier builds.

![Choosing the forest, reef or city](../docs/native/worlds/choose.webp)

## Play on this Mac

From the repository root, launch the local app.

```sh
open "native/Builds/Island Survival.app"
```

The app runs offline. The generated app and test reports stay out of Git. For a new checkout, follow
the build instructions below. Open **Island Survival**, the regular player. **Touch Review** drives
itself through a test run and quits.

Enter a name, use the little keyboard for Hebrew, or go straight to **מתחילים**. A photo is optional.
Drag the character to turn it. Click the name below it to open the grid, or step through the
twelve characters with the arrows. Eleven are free and the original fox costs 30 coins in the shop.

Click **יוצרים דמות** to make a character. Try **חתולה סגולה עם כתר זהב וכנפי פרפר** or
**blue wolf in a gold crown**. Try **קפיברה** to balance a mandarin on a capybara’s head. The
preview follows the words. Try another version with **עוד גרסה**.
Choose **זו הדמות שלי!** to save it. The studio remembers six designs on this device. Tap a saved
portrait and type a change like **red cape** or **בלי כתר**. Save the new version or tap the old one to start over. Descriptions
stay in the editor while you work and are discarded when you leave. Only the design choices are saved.
The offline creator matches familiar Hebrew and English words to bodies, colors, markings and
accessories. Use the suggested ideas for examples of combinations it understands.

Choose **מתחילים** and pick a picture. From right to left, the choices are the forest, the reef and the
abandoned city. Enter chooses the forest. From a run, pause and return home to change worlds.

| Action           | Mac                              | Touch                            |
| ---------------- | -------------------------------- | -------------------------------- |
| Start            | Enter or click the orange button | Tap the orange button            |
| Choose a world   | 1 forest, 2 reef, 3 city         | Tap a picture                    |
| Walk             | Arrow keys or WASD               | Drag the left stick              |
| Run              | Hold Shift while moving          | Drag to the outer ring           |
| Jump             | Press Space                      | Tap the blue up arrow            |
| Look around      | Drag with the right mouse button | Drag outside the buttons         |
| Attack           | Hold F or the left mouse button  | Hold the star                    |
| Map              | M, then click a point            | Tap the corner map, then a point |
| Shop             | B                                | Tap the shop                     |
| Change equipment | Q or E, or select with 1 and 2   | Tap the equipment icon           |
| Change costume   | C                                | Tap the shirt                    |
| Pause or go back | Escape                           | Tap pause or close               |

### A first run

Follow the gold stars over the bridge, through the reef arch or along the tram line. Run and jump to clear low rocks. On touch, the stick turns
orange when you run. Keep one thumb there and tap the blue arrow with the other. Each press gives
one jump. You can steer in the air and tap again just before landing for another jump.

Hold the star as the other player approaches. A knock-out adds five coins. Keep going to find the blue
crystal. Open the map and choose a place on a trail. The crystal needs eight seconds of play
before another teleport. Keep collecting coins. The shop sells a hammer for
15, the fox for 30 and a replacement heart for 40 when one is missing.

There is no finish line. Lose all three hearts to see the score. Restart with three hearts, the
starting sword, zero coins and zero knock-outs. A purchased costume stays unlocked. The map, shop
and pause menu stop the simulation. Leaving for home during a run asks for confirmation.

### Photos and sound

In the regular app, the camera button opens a local preview. The shutter keeps a 240 × 240 square.
Open the camera again and choose **מוחקים** to remove it. The picture lives in the app's temporary
cache and can disappear if the OS clears that cache. Switching away from the live camera closes
the preview and discards the unsaved frame. The simulation has no image fields. The name, sound
choice, selected costume and unlock use local preferences. The editor and touch review player
use temporary profiles, a generated checkerboard and muted audio. The Mac review app has its
own bundle identifier and window preferences.

## Build

Use the Apple silicon Unity Editor **6000.7.0f1** with the Universal Render Pipeline. Open
`native/IslandSurvival` in Unity Hub and load `Assets/Scenes/Forest.unity`. The package manifest and
lockfile pin the renderer, Input System, glTFast, test framework and editor tooling. The first editor
import needs the packages in the Unity cache or access to Unity's registry. No game service, paid API
or signing identity is required to play locally on Mac.

With the Mac build platform selected, use **Island → Build Mac player**. **Island → Build touch review
player** builds the separate test player. Both commands write under `native/Builds/`. Use **Island →
Render wardrobe portraits** after changing a character model. Use **Island → Render dragon icon**
if the app icon also needs an update. Both commands render in an isolated preview scene.

For a command-line build with the editor closed, use the same menu entry points. Run the following
commands at the repository root.

```sh
editor=/Applications/Unity/Hub/Editor/6000.7.0f1/Unity.app/Contents/MacOS/Unity
project="$PWD/native/IslandSurvival"
"$editor" -batchmode -quit -projectPath "$project" -buildTarget StandaloneOSX \
  -executeMethod Island.Editor.IslandBuild.Mac -logFile -
"$editor" -batchmode -quit -projectPath "$project" -buildTarget StandaloneOSX \
  -executeMethod Island.Editor.IslandBuild.Review -logFile -
```

To export for iPad, install iOS Build Support for this editor and use the iOS build platform.
**Island → Export iOS project** creates `native/Builds/iOS/`. The command-line equivalent is below.

```sh
"$editor" -batchmode -quit -projectPath "$project" -buildTarget iOS \
  -executeMethod Island.Editor.IslandBuild.ExportIOS -logFile -
```

To check that Xcode can compile the project without an iPad or a signing identity, run this
from the repository root after export. The unsigned output cannot be installed directly.

```sh
xcodebuild -project native/Builds/iOS/Unity-iPhone.xcodeproj -scheme Unity-iPhone \
  -configuration Release -destination 'generic/platform=iOS' \
  -derivedDataPath "$PWD/native/Builds/Derived" -jobs 4 \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM="" build
```

Use Xcode for a device build later. Pick the signing team locally. Keep credentials, profiles and
build products outside Git. Check both landscape orientations on the target iPad, especially the
safe area, real keyboard, camera permission and interruption, two thumbs and sustained frame times.

## Verify

From the root, use the same Node 22 environment and npm dependencies as the web project. The first
command uses the .NET SDK bundled with this Unity editor on Mac, or a .NET 10 SDK on PATH. It
regenerates all twelve models in a temporary directory and runs the pure C# checks. The browser suite
includes the same [recorded journey](Tests/journey.json).

```sh
mise exec -- native/Tools/check.sh
mise exec -- npm run check
```

In Unity's Test Runner, run both **EditMode** and **PlayMode**. With the editor open and the Unity
CLI installed, the following also runs both suites. Read the operation ID from the first command.

```sh
unity command test run --mode all --async-tests true --filter-type TestName \
  --filter Island.Tests --project-path "$project" --format json
unity command test status --id "$operation_id" --detail failures --project-path "$project" --format json
```

After building the touch review player, run these separately on Mac.

```sh
native/Tools/review.sh
native/Tools/review.sh --worlds
native/Tools/review.sh --soak
```

The first exercises the real Unity input and rendering path at 1152 × 864, 1280 × 800 and 1366 × 768.
It sends synthetic touch contacts and keyboard events. The longer coin route uses a scripted stick
and advances up to three fixed ticks per drawn frame. Check the screenshots in
`native/Reports/<width>x<height>/` as well as the test log. A checkerboard in the player badge is
intentional. The journey includes the grid, English and Hebrew input, an album, returning to a design,
repeat jumps while moving and collecting treasure in each world. The second command runs the reef
and city for 65 seconds each, then photographs the destinations and the character studio. The
[world guide](../docs/native/WORLDS.md) explains the measurements and where to find the stills.
The third command runs for 15 minutes at normal speed, following the forest trails.
It records frame intervals, memory and game progress in `native/Reports/1280x960/performance.csv`.
Keep the game visible. A stall of two seconds or more fails the continuous-play check and remains
in the report. The review build also samples CPU and GPU timings and reports the median and 95th
percentile in `soak.log` when the platform supplies them. These review tools are compiled out of
the regular player.

The map captures `11b-left.png` and `11c-right.png` use deliberately exaggerated landscape insets.
Look for a fully shaded background and an unobstructed map moving away from each inset.
Check `28b-keyboard-controls.png` for readable Hebrew with English key names. In
`28c-sprint-jump.png` and `32-fox-jump.png`, look for both costumes off the ground with bent
knees, the badge above the head and the shadow on the trail.

## Code and art

The source lives under [Assets/Island](IslandSurvival/Assets/Island). Unity assembly definitions
enforce the main dependencies.

- **Island.Simulation** has no engine references. The JSON state includes the clock, random stream,
  characters, pickups and obstacles. `Runner.Step` is the only way a run advances. Missing intents
  invoke the same deterministic brain for any slot. Navigation caches a route grid derived from
  obstacle geometry and the target cell. Restoring a snapshot needs only the state.
- **Island.Input** translates devices into intents, matches descriptions to costume parts and owns the local camera. **Island.UI** has the
  Hebrew strings, RTL screens, controls, name badges and map. Both map sizes use the same projection.
- **Island.Render** reads snapshots and draws all three landscapes, skinned characters, effects and camera.
  Decoration has its own seed. **Island.Shared** contains color and transform helpers.
- **Island.Game** wires the layers, interpolates 30 Hz simulation ticks and keeps the local profile.
  The editor build commands live in **Island.Editor**.
- The [generator](../docs/native/dragon.js) writes every character with `--all`. Run it in
  an empty directory using Node 22 and the repository's Three.js dependency. The original fox
  lives in [fox.js](../docs/native/fox.js). The [ten new characters](../docs/native/characters.js)
  use the same [mesh builder](../docs/native/skin.js).
  The GLBs in `Resources/Models` share the same bind pose and clips. The player keeps one rig
  and changes the skinned mesh. Leave the archival study in `docs/native` intact.
- The checked-in art includes six [CC0 surface scans](../docs/ASSET-COSTS.md) from Poly Haven.
  Generated maps are ready to use. See [rebuilding the forest](../docs/native/FOREST-ART.md#rebuild-the-art)
  after editing foliage, shore geometry or lighting.
- [Fredoka](https://github.com/googlefonts/Fredoka-One/tree/35c584ff23450c9bcdf8819706e12fcdeefe1712)
  Medium and Bold include their [SIL Open Font License](IslandSurvival/Assets/Island/Resources/Fonts/OFL.txt).
  The interface art, music and sound cues are generated locally by the project.
