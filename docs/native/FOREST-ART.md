# A walk through the new forest

**December 16, 2026 · [Play on Mac](../../native/README.md#play-on-this-mac)**

Start as the dragon and follow the stars to the bridge. Hold Shift to run and press Space
to jump. Turn left at the river and step into the shallows. Watch the pebbles through the
water, then turn the camera low to see the trees in the reflection. Follow the shore to the
waterfall and look through the sea arch.

![The river in the playable forest, looking back toward the bridge](grove/river.webp)

The forest runs in the regular Unity game. The [first water experiment](GRAPHICS.md) used
the [same river view](graphics/river-old.webp). The browser game and the original experiment
are still available separately. These images come from the Mac review player. The bridge
crossing and the jumping fox use the gameplay camera and controls. The other pictures use
a camera placed in the same scene for a closer look.

On the development Mac, open `native/Reports/grove/Island-Survival-Compare.html` and
drag across the picture. **Before & after** compares ten locations and screens.
**Water study** shows seven views from the earlier experiment alongside the new game.
**Reflections** compares nine views with and without the extra reflection camera.
For the clearest difference, look under the dragon in **Wading**.

The gallery works offline. `Island-Survival-Forest.mp4` in the same folder combines
a scripted run and camera moves with the game's own music at a fixed 30 frames per second.

## The river and coast

The bank shape controls the shallows, the foam line and how far light reaches through the
water. Small ripples bend the view of the riverbed. Out at sea, the actual surface rises
and falls. The dragon and fox leave expanding rings and droplets when they step or land in
water. The waterfall splits over the ledges and ends in spray and white water. The clouds,
trees, cliffs and bridge all give the river something to reflect.

| Between the lily pads                                | Along the tide line                                |
| ---------------------------------------------------- | -------------------------------------------------- |
| ![The dragon wading in the river](grove/wading.webp) | ![Flowers and rocks by the surf](grove/shore.webp) |

**Mac.** A second camera reflects the scene at half width and height, capped at 960 pixels
on the longer edge. It skips small grass, its own shadow rendering and the water itself.
The renderer fades this pass out when close water leaves the view. It also stops copying
camera color and depth for refraction.

**iPad.** The renderer uses three precomputed views of the river and coast, adjusted for
the player's position. This keeps the waves, ripples, shallows and foam without a second
camera. Moving characters are absent from those reflections. Distant water uses the same
approach on Mac. The lighter mode was checked in the Mac player. Device performance,
temperature and image quality still need a real iPad.

## Under the trees

Thirty-five trees have branching trunks, spreading roots, bark grain and wind in their
crowns. Palms and flowering trees change the skyline. Look up for the pink blossoms and
down for shelf mushrooms. A tree that blocks the player fades while its shadow stays on
the ground.

The grass parts around the characters and thins out with distance. Sand, grass, stone and
packed earth follow the terrain. Look along the edge of the path for petals, small stones,
fallen leaves and clusters of flowers. These details add no obstacles to the simulation.

| In the grove                                                   | Beside the path                                           |
| -------------------------------------------------------------- | --------------------------------------------------------- |
| ![Roots, pink blossoms and arching branches](grove/grove.webp) | ![Grass, bracket fungi and a heliconia](grove/trail.webp) |

## The dragon and the fox

![The two playable costumes together on the cedar bridge](grove/cast.webp)

Both costumes have a new silhouette, blinking eyes, a scarf clasp and shadows that follow
each foot. The dragon has overlapping scales and folding wings. The fox has cheek tufts,
dark paws and a layered brush. Its scarf ends move on the dragon's wing joints. A switch
changes the skin on the same 15-joint skeleton and preserves the running or jumping pose.

| Following the stars                                                        | Jumping as the fox                                  |
| -------------------------------------------------------------------------- | --------------------------------------------------- |
| ![Crossing the bridge with the normal controls visible](grove/bridge.webp) | ![The fox jumping above the trail](grove/jump.webp) |

## What it costs to draw

The [recorded frame timings](grove/cost.csv) come from an Apple M1 Pro on power, running
Metal at 1280 × 960. Each row has 120 samples after 46 warm-up frames. These are median
GPU times for the scene with the interface hidden. They measure rendering work. A full
game also needs to run its simulation, process input, draw the interface and present frames.

| Camera                         |     Mac mode | Precomputed reflections | Draw calls, Mac / precomputed |
| ------------------------------ | -----------: | ----------------------: | ----------------------------: |
| River bend, two passes         | 6.99–7.42 ms |            4.68–4.86 ms |                     302 / 221 |
| Wading                         |      5.70 ms |                 3.66 ms |                     160 / 109 |
| Bridge deck                    |      6.81 ms |                 5.19 ms |                     330 / 229 |
| North shore                    |      4.60 ms |                 3.75 ms |                       90 / 53 |
| Start of the trail, two passes | 5.66–6.29 ms |            5.63–5.76 ms |                     315 / 315 |
| Under the trees                |      4.33 ms |                 4.72 ms |                     128 / 128 |

Near the river, the extra pass cost about 2–3 ms. On land, both modes submitted the same
geometry and draws. Small differences there show the run-to-run variation of this test.
Both columns were measured on the same Mac.

### Playing for 15 minutes

The [full run](grove/route.csv) averaged **56.02 fps** at 1280 × 960 on the M1 Pro,
plugged in, with the controls and simulation running. The game completed the same route as
the [first Mac review](MAC-REVIEW.md). Both runs kept the 60 fps target. The difference
in average frame rate is small enough to treat as normal variation.

| Measurement                             |     First forest |   Current forest |
| --------------------------------------- | ---------------: | ---------------: |
| Waypoints visited                       |              493 |              493 |
| Average frame rate                      |        55.32 fps |        56.02 fps |
| Median / 95th percentile frame interval | 17.04 / 25.46 ms | 16.96 / 24.71 ms |
| Frames over 33.33 ms                    |    328 of 49,788 |    314 of 50,416 |
| Longest frame                           |         86.66 ms |        103.29 ms |
| Median / 95th percentile GPU time       |   3.32 / 5.54 ms |   5.31 / 9.97 ms |
| Unity allocation at the end             |          184 MiB |          192 MiB |

The art added about 2 ms to the median GPU time. The game usually had room for that
work within a frame. It still missed some 16.67 ms deadlines. The Mac was under memory
pressure. Two earlier, short development runs on battery fell back to a 30 fps target
and averaged 34 and 27 fps. The builds and conditions differed, so those runs cannot
isolate the cost of battery power or a particular effect.

### Build checks

- All 26 Unity tests passed. The Mac touch and keyboard route passed 85 checks at
  each of 1152 × 864, 1280 × 800 and 1366 × 768. These runs use synthetic inputs.
- Unity exported all 14 island shaders for Metal. Xcode built an unsigned Release
  app for generic iOS. The generated C++ step still emits the [earlier SDK warning](MAC-REVIEW.md#ios-build-on-the-mac).
  The final app and Unity framework both report ARM64 and iOS 16.0 minimum. The
  bundle declares iPad support, both landscape orientations and a Hebrew camera prompt.
  Installation requires signing in Xcode.

## Rebuild the art

A normal build uses the checked-in assets. The six 1K color and normal map pairs come from
[Poly Haven under CC0](../ASSET-COSTS.md#water-and-forest-study--december-16-2026).
All other new assets were made locally. No keys or paid services are required.

1. For the animals, edit their files in [species/](species) and follow [ANIMALS.md](ANIMALS.md);
   for the upright Robot, Explorer and Penguin, edit their files and [skin.js](skin.js). From
   the repository root in the project's Node 22 environment, generate the files in a scratch
   directory. Keep the original `docs/native/IslandDragon.glb` study intact, and never copy
   the upright dragon (`dragon.js` with no argument) into the game: its `IslandDragon.glb` is
   the four-legged one.

   ```sh
   out=$(mktemp -d)
   node docs/native/animals.js --all --out "$out"
   (cd "$out" && node "$OLDPWD/docs/native/dragon.js" --all)
   cp "$out"/Island*.glb native/IslandSurvival/Assets/Island/Resources/Models/
   mise exec -- native/Tools/check.sh
   ```

   The check runs `verify.js`, which regenerates every model, compares it byte for byte with
   the one in `Resources/Models`, and samples each clip's poses.

2. After changing the scenery, lighting or icon, close the Unity editor. Run the following
   from the repository root on Mac with the editor version in the [build guide](../../native/README.md#build).

   ```sh
   native/Tools/forest-art.sh bake
   native/Tools/forest-art.sh views
   native/Tools/forest-art.sh measure
   ```

   The first command regenerates grass, leaves, clouds, wave slopes and shore depths. It
   builds a review player, captures three cubemaps without the actors or water, imports the
   maps, renders the icon and builds both Mac players. The other commands work independently
   after a review build. They save 22 scenes in `native/Reports/Forest`, nine comparisons
   in `native/Reports/Baked` and measurements in `native/Reports/Timing/cost.csv`.

3. Use the [verification steps](../../native/README.md#verify) for the three window sizes,
   a 15-minute run and the Unity tests. Automated captures use an isolated profile and
   a generated camera pattern. The regular game excludes the review controls.

### Check motion

To inspect a particular animation frame by frame, use the review player after a Mac
build. This example saves the river, the wading dragon and a run across the bridge.
Use `10` for the dragon, `11` for the fox, `13` for the canopy or `17` for the forest
floor. Put `play` last because it returns control to the game.

```sh
app="$PWD/native/Builds/Touch Review.app"
player=$(plutil -extract CFBundleExecutable raw "$app/Contents/Info.plist")
"$app/Contents/MacOS/$player" -screen-fullscreen 0 -screen-width 1600 -screen-height 1200 \
  -islandArt "$PWD/native/Reports/Motion" -frames 141 -rate 30 -views 03,15,play
```

Each shot gets its own folder of numbered JPEGs. The matching music loop is
`song.f32le`, mono 22050 Hz. Rendering and encoding can take longer than the playback
duration. Use the real-time run above for frame pacing.
