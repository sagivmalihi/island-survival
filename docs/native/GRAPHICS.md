# What would make the island look real?

**Keep Unity and its Universal Render Pipeline (URP). Start with the bridge, from the height of
the player.** The biggest visual change came from giving the river something worth reflecting.
The water shader supplies ripples and depth. The reflections get their color, shape and scale
from the wood, plants, sky and light around them. The dragon and fox can stay easy to spot.

This is a December 16, 2026 rendering experiment on the native forest in commit `9f66fa4`.
The separate playable study also includes the run and jump changes in `56c0b84`. The regular
game keeps its previous art. All pictures below are real Mac player output with the HUD hidden.
The cameras are matched within each comparison. No changes to the browser game are involved.

**On the development Mac**, open `native/Reports/water-study/index.html` to compare stills.
The optional `native/Builds/Island Water Study.app` starts with the new environment and cached
reflections. Press **G** to cycle through live, original, water only with a live mirror, and
back to cached. **V** from the home screen opens a tour. Use the left and right arrows to
change views, then Escape to return. Enter starts the game. The preview uses a temporary
profile, has no camera button, and keeps the normal app and saved progress separate.

| Original island                                                                    | Water and live reflection only                                                      |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| ![Original turquoise water and rounded trees](graphics/river-old.webp)             | ![New ripples reflect the original trees and bridge](graphics/river-water.webp)     |
| **New environment with cached reflections**                                        | **New environment with live reflections**                                           |
| ![Detailed riverbank reflected using static panoramas](graphics/river-cached.webp) | ![Real-time view of the new banks reflected in the river](graphics/river-live.webp) |

## What is holding the picture back?

| Ingredient | What we have                                                                                                                                                                                                                                                      | What would make the next visible difference                                                                                                                                                                                                       |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Models     | Repeated rounded crowns, straight-edged banks, simple cliff columns and smooth surfaces                                                                                                                                                                           | Shape the silhouettes. Vary trunks, roots, crown heights and rock strata. Break up where objects meet the ground. Keep a few authored landmarks visible through the trees.                                                                        |
| Materials  | [Meshes](../../native/IslandSurvival/Assets/Island/Runtime/Render/Art/Batch.cs) carry positions, normals and vertex colors. The [main shader](../../native/IslandSurvival/Assets/Island/Resources/Shaders/Storybook.shader) paints most of the variation in code. | Choose a consistent real-world texture scale. Use color, surface-normal and roughness maps. Wet rock, dry bark, rough wood, waxy leaves and fabric should reflect different amounts of light. Add seams, edge wear and dirt where it accumulates. |
| Lighting   | A [single sun](../../native/IslandSurvival/Assets/Island/Runtime/Render/World/ForestView.cs), stylized sky, simple fill, cast shadows and fog                                                                                                                     | Give the canopy gaps, put cool sky light in shadow and warm light on the path. Add contact darkening under stones, soft bounce under the bridge and haze in the distance. Tune exposure before adding bloom or other screen effects.              |
| Motion     | A jointed hero, animated plants and painted water patterns                                                                                                                                                                                                        | Coordinate wind, wave direction and cloud motion. Add foot contact, bending plants, rain response, splashes and ripples that start exactly where feet land. Watch the scene in motion for flickering leaves and swimming highlights.              |
| Scale      | One small, deterministic clearing with a river                                                                                                                                                                                                                    | For a bigger world, build a library of reusable trees, rocks and ground layers, rules for distributing them, distance-based detail, visibility culling and streaming. Review paths and landmarks by hand.                                         |

The [mesh inventory](graphics/geometry.csv) contains about 764,000 triangles across 336 renderer
instances, including hidden meshes and repeated models. Leaf crowns, blossoms, grass, ferns
and daisies account for about 474,000 of them. The two costumes total about 26,000.
The lagoon is **two triangles**. A large flat surface can still take significant time to shade
because it covers hundreds of thousands of pixels. Adding polygons everywhere would miss both
the material problem and the cost of drawing overlapping plants and their shadows.

## How far is Far Cry?

A single beautiful river bend is a plausible target for this project. Sustaining comparable
detail across a large island, with a free camera, changing weather and moving people, takes a
different scale of art production and engineering. Ubisoft describes how [Far Cry 6 coordinates
clouds, lighting, fog, reflections and wet materials](https://www.ubisoft.com/en-us/company/how-we-make-games/technology/articles/simulating-tropical-weather-in-far-cry-6).
The [Far Cry 5 world-building talk](https://www.gdcvault.com/play/1025557/Procedural-World-Gen)
covers the tools behind terrain, river networks and vegetation. Every new asset needs consistent
scale, material response, collision, animation where appropriate and cheaper versions for distance.

Unity already supports the ingredients for this smaller scene. [Unity's feature comparison](https://docs.unity.com/en-us/engine/6000.7/manual/render-pipelines/choose-a-render-pipeline/feature-comparison)
lists iOS support for URP. Its High Definition Render Pipeline (HDRP) includes a water system but
does not support iOS. Switching to it would give up the shared iPad path. Another engine would
still need the island art, animation and device testing. For a concrete URP starting point, the
[Shader Graph water examples](https://github.com/Unity-Technologies/Graphics/blob/master/Packages/com.unity.shadergraph/Documentation~/Shader-Graph-Sample-Production-Ready-Water.md)
include lakes, streams and falls. The examples are in the installed package. This experiment
uses its own shaders.

## Where realistic water comes from

1. **Give the water a bottom.** The existing [lagoon shader](../../native/IslandSurvival/Assets/Island/Resources/Shaders/Lagoon.shader)
   estimates the shore from coordinates and paints a few blue bands and white streaks.
   In the study a 512 × 512 depth map samples the actual [ground function](../../native/IslandSurvival/Assets/Island/Runtime/Render/World/Surface.cs).
   The stream is only 21 cm deep along its center. We extend an estimated shelf beyond the
   island and let the color of pebbles fade into teal and then blue with optical distance.
2. **Make different ripples travel at different speeds.** A 256 × 256 repeating texture holds
   slopes from 63 small waves, height variation and foam noise. Sampling it at several scales
   gives soft rolling highlights plus fine glints. Ripples bend the view of the bottom. A
   moving pattern mimics concentrated light on the stones. This is a surface illusion. There
   is no fluid solver and objects below the surface do not appear through it.
3. **Change what the player sees with the angle.** Looking straight down reveals stones.
   At a shallow angle, much more light reflects toward the viewer. This is the Fresnel effect.
   Distort the reflection with the same ripples. Make sunlight sparkle where wave slopes line up
   with the eye, and keep the sparkle out of shadow.
4. **Choose a reflection strategy.** A sky gradient is cheap but misses the bridge. Three local
   panoramas captured once near the river and the north shore keep most of the color and shapes.
   Each has six 256 × 256 faces. Approximate volumes help the reflected posts stay in place as
   the player moves. A live 640 × 480 mirror renders the scene again each frame, excluding water,
   additional shadows and multisampling. It follows moving objects more accurately.
5. **Join land, air and water.** Let foam collect against rocks, darken wet edges, add exposed
   pebbles and reeds, and break the waterfall into luminous streaks and mist. For a shore with
   visible swell, displace a subdivided grid near the camera. A distant ocean needs fewer
   vertices. A narrow stream benefits more from a flow map around obstacles and small wakes.

Unity's [Boat Attack shader](https://github.com/Unity-Technologies/BoatAttack/blob/master/Packages/com.verasl.water-system/Shaders/WaterCommon.hlsl)
and [planar reflection pass](https://github.com/Unity-Technologies/BoatAttack/blob/master/Packages/com.verasl.water-system/Scripts/Rendering/PlanarReflections.cs)
show how these pieces fit together. [GPU Gems on water](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models)
explains the split between large waves in geometry and small waves in surface normals. Ubisoft's
[Far Cry 5 water talk](https://www.gdcvault.com/play/1025033/Advanced-Graphics-Techniques-Tutorial-Water)
goes deeper into production water rendering.

## What did the Mac measure?

Each cell is **median / 95th-percentile GPU time**, in milliseconds for the whole view. Smaller
is faster. Roughly one frame in twenty took longer on the GPU than the second number. Neither
number measures total time between frames.

| Look                                    | Low over the river | Behind the dragon on the bridge | Facing the falls |
| --------------------------------------- | -----------------: | ------------------------------: | ---------------: |
| Original                                |        3.68 / 4.03 |                     4.07 / 4.42 |      1.92 / 2.02 |
| New water, sky estimate                 |        4.76 / 5.41 |                     4.31 / 5.03 |      2.99 / 3.11 |
| New water, live reflections             |        4.89 / 6.55 |                     4.56 / 6.08 |      3.50 / 3.71 |
| New environment, sky estimate           |        4.38 / 4.99 |                     4.31 / 5.62 |      3.14 / 3.40 |
| **New environment, cached reflections** |    **4.54 / 5.18** |                 **4.56 / 5.66** |  **3.23 / 3.47** |
| New environment, live reflections       |        5.46 / 7.81 |                     5.70 / 8.01 |      3.58 / 3.94 |

On the river, moving from cached to live brought the average from about 188 to 289 draws and
from roughly 877,000 to 1.28 million submitted triangles per frame, including shadow passes.
The mirror has a quarter of the main view's pixel count but still needs to process the geometry.
In the narrow river and bridge views, the new banks with cached reflections kept the median
within 1 ms of the original. At the wide lagoon that difference grew to 1.31 ms. A larger
expanse of water makes the per-pixel cost more important.

| From the dragon's height                                                       | Facing the falls                                                                            |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| ![Dragon in the original scene](graphics/bridge-old.webp)                      | ![Original blue falls and round white spray](graphics/lagoon-old.webp)                      |
| ![The dragon with detailed wood and cached water](graphics/bridge-cached.webp) | ![Reflections, shallows, whitewater, mist and textured ground](graphics/lagoon-cached.webp) |

### What is expensive in the current scene?

A second test changed one setting at a time on the **original** forest. The small differences
between the two baseline runs show why comparing tiny fractions of a millisecond is risky.

| Setting                                | River GPU median | Bridge GPU median | What it tells us                                                                                         |
| -------------------------------------- | ---------------: | ----------------: | -------------------------------------------------------------------------------------------------------- |
| Original                               |          3.61 ms |           4.05 ms | Reference within this run                                                                                |
| Hide the lagoon                        |          4.06 ms |           4.15 ms | No net saving. Hiding an opaque surface also exposes terrain underneath it.                              |
| Disable sun shadows                    |          2.11 ms |           2.37 ms | About 42% cheaper in both views. Try fewer shadow casters and shorter range.                             |
| Hide crowns, blossoms, grass and ferns |          2.25 ms |           3.07 ms | Roughly 24–38% cheaper. Reduce distant vegetation detail first.                                          |
| Render at 60% width and height         |          2.93 ms |           2.90 ms | Removing 64% of the main pixels saved 19–28% of GPU time. Geometry, shadows and other fixed work remain. |

These savings overlap. Leaves also cast shadows. Keep the shadows that anchor the feet, trees
and bridge. Use simpler distant crowns, cull small clumps, bake some ground darkening and stop
drawing every blade of grass into a shadow map. Adding dense cutout leaves creates overdraw
even if the triangle count drops.

### Why does it still run at about 56 fps?

The earlier [15-minute gameplay test](MAC-REVIEW.md#mac-performance), on AC power with the HUD
and the game running, averaged 55.32 fps at a target of 60. It spent a median 3.32 ms on GPU
work and 14.07 ms waiting for presentation. The slowest 5% of frames took at least 25.46 ms.
That is visible unevenness. It does not show the Mac GPU is full.

In a third test I changed just the requested frame rate on the low river route. The table
reports completed engine loop iterations per second. It cannot count distinct frames reaching
the display.

| Desired rate |   Original | New island, cached | New island, live |
| ------------ | ---------: | -----------------: | ---------------: |
| 60           |  56.21 fps |          55.90 fps |        56.76 fps |
| 120          | 105.70 fps |         101.73 fps |       105.82 fps |

The cached version's median present wait fell from 14.79 to 7.24 ms. The GPU took 4.51
and 4.86 ms respectively. **The 60 fps results are strongly influenced by pacing.** A
permanent shortage of GPU throughput would not explain the higher rate on the same scene.
Unity counts intentional limiting in [present wait](https://docs.unity.com/en-us/engine/6000.7/script-reference/unityengine/frametiming/cpumainthreadpresentwaittime).
It also [documents uneven intervals with a desktop software cap](https://docs.unity.com/en-us/engine/6000.7/script-reference/unityengine/application/targetframerate).
Rendering, waiting and CPU work can overlap. Adding the reported medians or treating all waiting
as free GPU time would give a misleading budget. Occasional stalls remain. The longest interval
in the first comparison was 135 ms in the original bridge scene.

For a smoother Mac game, compare hardware-synchronized presentation at the display's actual
refresh rate with the current software cap and trace slow frames using Instruments. Keep
the same gameplay recording and camera path, measure input latency and battery cost, and
check more than the average frame rate. The game still uses its original 60 fps target.

## What to build next

1. **Make one playable stretch excellent.** Start with the existing bridge, from both directions,
   plus the waterfall shore. The cached look is the first candidate. Keep the dragon, fox,
   coins and path readable. Check the same sequence at full running speed, with a jump, from
   under a tree and from behind both costumes. The current prototype still has blocky
   distant cliffs, repeated trunks, static reflections of moving scenery and a ribbon waterfall.
2. **Make the scene inexpensive to reuse.** Bake the fixed depth map, ripples, leaf atlas and
   static reflection views during asset preparation. Skip the live camera and its render target
   on lower tiers. Compress and mipmap textures for the target. The three raw RGBA8 cubemaps
   alone cost about 6 MiB with mipmaps, before any depth buffers. Use fewer samples far away.
   Replace costly three-axis texture projections with UVs where practical. Static light maps
   would require an editor-time mesh bake and light-map UVs because this forest is generated
   at runtime. Start with vertex occlusion and light probes for the moving characters.
3. **Add the interactions players notice.** Footstep rings, contact foam at posts, an irregular
   wet waterline, flow around stones, spray and a clear shadow under the jumper matter at normal
   camera height. Use a live mirror only in views where its extra accuracy earns its cost.
   A true refracted view of submerged props needs an additional scene-color source and depth
   handling. [Unity's URP performance guide](https://docs.unity.com/en-us/engine/6000.7/manual/render-pipelines/universal-render-pipeline/introduction/configure-for-better-performance)
   explains the cost of extra image copies on mobile. The study avoids those copies.
4. **Measure on the intended iPad at the end of the Mac phase.** The Mac uses [full scale,
   4× MSAA and two shadow cascades](../../native/IslandSurvival/Assets/Settings/PC_RPAsset.asset).
   The [mobile asset](../../native/IslandSurvival/Assets/Settings/Mobile_RPAsset.asset) uses 0.88
   scale per axis, 2× MSAA and one 1024 shadow map to 29 m. This is about 77% of that device's
   pixel count before multisampling. The device could still render many more pixels than
   the test window. Measure resolution, memory, GPU utilization, stalls, thermal behavior and
   battery over at least 15 minutes of real play with [Apple's Metal tools](https://developer.apple.com/documentation/xcode/analyzing-apple-gpu-performance-using-counter-statistics).
   Compare scene quality and the slowest frames against 16.67 ms at 60 fps or 33.33 ms at
   30 fps. Keep a steady lower tier if sustained heat warrants it.

**Spend so far is $0.** Keep the $100 until the visual direction is chosen. The first useful
purchase would be an art pack only if it supplies a missing family of plants or cliff shapes
with appropriate levels of detail and a compatible license. No new engine or paid water plugin
is needed to make this comparison. The real cost of expanding the scene is producing, placing,
lighting and testing a consistent set of assets.

## How to read the evidence

- **Hardware and scope.** Apple M1 Pro, Metal, 16 GB, 120 Hz reported display, on battery with
  Low Power Mode off. Unity 6000.7.0f1 standalone Mac player at 1280 × 960. The original and
  alternatives shared the same project, shaders in memory, camera path and game state. The
  simulation and HUD were paused. Characters held a pose, and wind and water followed the
  scripted clock. No screen capture or texture baking took place during sampling.
- **Repetitions.** The [six-way comparison](graphics/metrics.csv) used three views × six looks
  × six rounds × 180 readings, with 60 warm-up frames per block. The [removal tests](graphics/ablate.csv)
  used two views × five settings × five rounds × 180 readings with the same warm-up. The
  [frame cap test](graphics/pacing.csv) used one view, two rates, three looks and three rounds
  of 240 readings after 80 warm-up frames. The 60 Hz target ran first. All three experiments
  rotated the order of looks between rounds. The combined count is 32,760 frame intervals.
- **Counters.** GPU, main-thread and wait times come from Unity's FrameTimingManager. Wall
  intervals use a monotonic stopwatch. Timing results are asynchronous. We use
  nearest-rank percentiles over the pooled readings for a view and setting. Draw and triangle
  counters sometimes report zero then two frames together, so the comparison uses totals
  divided by sampled frames. Block averages were checked across repeats. The raw CSVs retain
  those zeros. Small differences can reflect scheduling and GPU clock changes. The results
  establish the scale of costs on this Mac and leave device-specific limits open.
- **Key.** View 3 looks along the river, 2 is on the bridge and 4 faces the falls. Styles
  0, 1, 2, 8, 10 and 3 follow the first timing table in order. Styles 4 through 7 are the
  four removal tests in order. The water-only mirror also changes the reflection strength,
  and the full environment changes multiple art choices together. Treat them as alternative
  looks. They cannot isolate the cost of a single shader instruction.

The diffuse and normal maps are [CC0 from Poly Haven](https://polyhaven.com/license).
See the [asset ledger](../ASSET-COSTS.md) for the six source sets. The local offline study
in `native/Reports/water-study/` includes the comparison viewer, the camera tour, per-frame
data and the reproduction scripts. Build products and working copies are excluded from Git.
