# Forest trial · Mac review

[Build, play and test](../../native/README.md) · [Original handover](README.md)

## December 16, 2026 · Run and jump

| Shift and Space                                                     | Stick at the rim and a tap on the arrow                                       |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![The dragon tucks its knees above the trail](mac-dragon-jump.webp) | ![The fox in the air while the orange stick stays engaged](mac-fox-jump.webp) |

Running takes the player from 4.5 to 7.2 m/s. Both costumes reach 1.35 m above the ground and
cover up to 4.8 m on a clear path in two thirds of a second. A tap just before landing queues
the next jump. Holding Space gives one jump. F or left click now activates the star.

The local checks covered 7,012 clear approaches to stones, stopping above one, blocked routes at
trees and rails, a save in midair and teleporting back to ground level. Unity passed 12 EditMode
and 7 PlayMode tests. Three early batch runs reported a corrupt Unity connection header during
different tests. Two complete runs after the editor finished starting passed all 19 tests.

The Mac review player passed 85 checks at each of the three sizes below. We reviewed all 123
captures. An early run stopped during a costume change with the stick centered. Starting a
second editor at the same time may have affected focus. We separated the costume and movement
checks and logged focus changes. Two later sweeps passed, with 6.58–6.60 m of movement through
both taps in the final sweep. Recheck this with real thumbs on the iPad.

The updated Mac ZIP matched the app after extraction and passed a strict local signature check.
The unsigned iOS export also compiled for arm64 with a minimum target of iOS 16. The screenshots
use simulated input and a generated badge. Physical iPad testing is still pending.

## December 15, 2026 · Original forest build

This is the first playable forest route on Apple silicon. The browser game still has the full
world picker and wardrobe. The new project goes from the home screen directly into one forest
with one computer opponent. There is no network session. The pictures below are captures from
the Mac player with a synthetic badge.

## What the player sees

| Home                                                | Bridge                                                            |
| --------------------------------------------------- | ----------------------------------------------------------------- |
| ![Dragon and Hebrew name entry](mac-home.png)       | ![Two fingers moving and attacking on the bridge](mac-bridge.png) |
| **Fox preview**                                     | **Fox in play**                                                   |
| ![Orange fox with a 30 coin price tag](mac-fox.png) | ![The fox running toward the lagoon](mac-run.png)                 |

The route starts on a line of coins. A bridge leads to the first encounter. The crystal beyond
it enables map jumps. Two paths loop past the waterfall and back along the shore. The map, shop
and menus use the same Hebrew text direction as the badges. The purple robot marks the opponent.

## Checks

Unity passed all 12 EditMode and 6 PlayMode tests. The Mac review player passed 67 checks at
each of 1152 × 864, 1280 × 800 and 1366 × 768. We reviewed all 38 screenshots from each run.
The regular Mac build also started a run with Enter, moved along the trail with an arrow key
and paused with Escape. We extracted the ZIP, matched all 197 files against the built app
and launched the copy. A mouse click started the game, an arrow key collected a coin and B
opened the shop. Hiding the window paused the run. After focusing the window again, we
resumed with the mouse and opened the map with M.

- **Models.** The supplied dragon is unchanged. The new fox has 13,288 triangles. Both use one
  skinned mesh, one material and the same 15 joints. Recreating the GLBs from source reproduced
  both files exactly. Sampling each clip at 48 poses put the lowest point of each costume at
  ground level while idle and 0.001–0.063 m above ground while running. Unity also bakes the
  animated skins for a separate motion test.
- **Rules.** TypeScript and C# replay the same 98-tick [journey](../../native/Tests/journey.json)
  in a quiet arena. It checks coin and crystal collection, purchases, equipment, losing a life,
  respawn protection and the map cooldown. It leaves differences in map geometry and opponent
  behavior outside the comparison. The C# checks exercise 36,000 replay ticks, 20,000 tap
  destinations, 128 complete idle games and 512 routes around obstacles.
- **Input and presentation.** The automated player enters `אלה 72!`, uses a checkerboard camera,
  holds two touches over the bridge, lifts just the attack finger, taps the map, tries purchases
  with and without enough coins and changes the costume twice while moving. It checks 72 camera
  angles by the blossom tree, the three lost hearts, clean restart and removal of the badge.
  A second run exercises real Input System keyboard events and pausing while holding attack.
  It also earns enough to buy back a lost heart, confirms that the game deducts 40 coins once
  and checks the resulting life count.
- **Landscape margins.** With the map open, the test moves a simulated 10% inset from the left
  to the right at the same resolution. The map has to fit, its backdrop must cover the whole
  screen and the name badge must keep its position over the character. Tapping after the move
  must still take the player to the selected spot. The test exaggerates these margins to make
  layout errors easy to see.
- **Photos and audio.** The tests cover camera permission denied in the UI, loss of focus,
  backgrounding, rotating and cropping generated pixels, cache reload, deletion and a simulated
  storage failure. They check the generated music samples, mute both audio sources during
  automation and verify that changing sound in pause also updates the home button.
- **Scope of the evidence.** Touch events go through the Mac player's Input System. The Hebrew
  keypad is part of the game. The camera in the review player always uses generated pixels.
  These checks leave the iPad's glass, OS keyboard, real camera and device performance to a
  later playtest.

### A longer two-thumb check

During the preview recording, one extended run failed a combined check for distance, outfit
and mesh after the second costume tap. That run did not record which condition failed. Five
replays with extra logging each covered 10.52 m, changed to the dragon and back to the fox,
and kept the movement finger down throughout. The last replay recorded the entire sequence
and confirmed both taps landed in the centre of the costume button. We could not reproduce
the failure. Repeat this on the iPad with one thumb on the stick while the other changes
costumes twice.

## Mac performance

The [review player](../../native/Tools/review.sh) followed the trails at normal speed on an
Apple M1 Pro with 16 GB of memory. The Mac was on AC power, with the editor closed. Metal
rendered a 1280 × 960 window on a 120 Hz display. This run includes the game camera, characters,
effects and interface. The scripted player has muted audio and a temporary profile.

| Measurement over 15 minutes                       | Result                           |
| ------------------------------------------------- | -------------------------------- |
| Rendered frames and waypoints                     | 49,788 frames, 493 waypoints     |
| Mean frame rate and one-minute range              | 55.32 fps, 54.48–55.95 fps       |
| Frame time at the 50th, 95th and 99th percentiles | 17.04, 25.46 and 32.10 ms        |
| Frames over 33.33 ms and longest frame            | 328 (0.66%), 86.66 ms            |
| Unity allocated and managed memory                | 184 MiB and 5 MiB at each minute |

The player targeted 60 fps throughout and fell short of a steady 16.67 ms per frame.
In 4,978 timing samples, median GPU time was 3.32 ms and median wait for presentation was
14.07 ms. Keep the full Mac render resolution for now. Measure the iPad separately before
changing its quality settings.

**Fallback.** A separate temporary copy of the review player added a 28 ms delay each frame
until the normal frame limiter switched targets. This took 8.04 seconds. After removing the
delay and allowing 15 frames to settle, we measured two minutes on the same Mac. The game
stayed on its 30 fps target and averaged 28.80 fps across 3,456 frames, with a median of
33.81 ms and a 95th percentile of 41.65 ms. A fresh run returned to a 60 fps target on its
first tick. This checks the transition in software. It leaves performance under sustained
thermal load on iPad for the device trial.

**Encounters.** In the 15-minute run, the player scored six knock-outs in the first two minutes
and then kept out of reach. In a separate simulation replay that also reached 493 waypoints,
the fox covered about 171–172 m per minute during the chase. Stopping the player at four
points brought the fox within hitting distance in 3.2–5.2 seconds. Circling the trails can
keep the player out of reach.

## iOS build on the Mac

A fresh import of the staged project with Unity 6000.7.0f1 exported the Xcode project. Xcode
27.2 built the Release configuration for generic iOS with signing disabled. The resulting app
and its Unity framework both contain ARM64 code and report an iOS 16.0 minimum. The bundle
includes the iPad icons, both landscape orientations and the Hebrew camera explanation.
No microphone or photo library permission was requested in the bundle.

The generated IL2CPP compile step passes `-mios-version-min=11.0` to Clang. The SDK reports
libc++ support warnings for this intermediate step. We verified the 16.0 deployment target
on the final binaries with `xcrun vtool -show-build`. The export uses Unity's generated
build scripts unchanged. The unsigned build checks compilation and packaging only.

## First device playtest

On the target iPad, record its model and OS version. Run the same route in landscape with each
edge up. Check the home indicator, camera permission denied and accepted, background and resume,
two thumbs while turning and opening the map, and the name mixed with digits and punctuation.
Keep the photo on the device. Record frame times and heat after 15 minutes at normal speed.

Let Arielle try without a walkthrough. Watch where she first stops, whether she discovers the
shop and the crystal, and whether she wants another run. Use that feedback and the device
measurements to decide where to spend effort before adding two more worlds and more costumes.
