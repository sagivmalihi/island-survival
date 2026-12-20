# מבוך האוצרות · the Treasure Maze

**December 18, 2026 · [How to play](../../native/README.md#treasure-mazes) · [Rules and scope](../MAZE-SCOPE.md)**

The second row of the world picker holds three treasure mazes: the forest, the reef and the city.
One person and three computer hunters collect 24 treasures in a maze of 10 x 10 sliding tiles.
Whoever touches a treasure first takes it, and the most treasures wins. Everything in
[the scope](../MAZE-SCOPE.md#what-gets-built) is in this build.

Everything below was run on the Mac review player. **The iPad has not been tried yet.**

![The picker: three islands above three mazes](maze/choose.webp)

## Three mazes

| Forest                                                                                      | Reef                                                                         | City                                                                     |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| ![A path between stone banks and hedges, with a gem under its beam ahead](maze/forest.webp) | ![The dragon swimming along a sand path between coral banks](maze/reef.webp) | ![A lane between old houses, just after finding a crown](maze/city.webp) |

You walk through the maze in third person, as on the islands. The camera rides about 4 m up and
looks down 27 degrees, so the next turns show over the walls. A wall or a tree that comes between
the camera and your hunter fades.

- **The map** in the corner is the whole board. Your marker glows, the paths you can walk to right
  now are a shade lighter, and pulses of light run out along them from where you stand.
- **A beam of light** stands over every treasure you can reach, so there is always somewhere to run.
- **The scores** show all four hunters and how many treasures are left.
- **The orange button** opens the push view when its ring is full. The ring fills in 10 seconds.

## The push

| A finger rests on an arrow                                                                     | A line dragged most of the way                                                      |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| ![A column starts to move; the spare tile shows at the top edge of the board](maze/nudge.webp) | ![The column has moved; light runs along the paths as they will be](maze/drag.webp) |

Everything stops while the push view is open. The map is the control (changed on 2026-12-20, after
Sagiv played the first version, which had a chosen arrow, a still preview and a push button):

- **Drag any tile** along its row or its column. The whole line follows the finger. The spare tile
  comes in behind it at the edge of the board and the tile at the far end slides out over the
  frame. Let go past half way and the push is made; let go sooner and the line springs back.
- **An arrow** pushes its line with one tap. A finger resting on it, or the mouse over it, makes
  the line start to go and come back, with the spare where the arrow was. The push that would
  undo the last one stays grey and gives only a little.
- **The spare** turns under a tap on the tile itself or on the button beside it. After a push the
  tile that fell off flies to the card and is the next spare.
- **What you can reach** is shown by light, not by a second colour of path: your marker glows and
  pulses run out from it along every path in reach. From half way through a drag they run along
  the paths as they will be after the push, and the line under the map counts the treasures in
  reach: here 13 before and 18 after. Treasures in reach keep a thin gold ring.

Computer hunters never push.

![The round is over. A tie: two hunters with 10 treasures each](maze/result.webp)

A treasure on the tile that drops off the board waits on the spare tile. It has no beam and no
place on the map, so the play screen says where it went until a push brings it back.

![The play screen after a treasure fell off: "there is a treasure on the spare tile"](maze/fallen.webp)

## No seams

The tiles show only on the map. In 3D the land is one piece, before and after a push. These three
pictures look along the line that has just moved, one in each maze.

| Forest                                                         | Reef                                                    | City                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------- |
| ![Hedges and trees over the moved line](maze/line-forest.webp) | ![Coral banks over the moved line](maze/line-reef.webp) | ![Roofs and lanes over the moved line](maze/line-city.webp) |

How it works:

- The ground and the banks are not built from tile models. They are sampled on one lattice that
  every tile place shares, from the board's 30 x 30 grid of path and wall cells, so two places
  always agree along their border.
- A push rebuilds the moved line and the lines beside it, six places a frame, while the push view
  covers the screen. The land has joined up before the view closes; the review run fails if it
  has not.
- Plants, corals, awnings and street furniture belong to a tile and ride with it. The walls they
  stand on belong to the place.
- Each maze has a rim with two landmarks to steer by: a blossom tree and a rock spire in the
  forest, an arch and a coral mound in the reef, a clock tower and a lighthouse in the city.

![The city's clock tower north of the maze](maze/north-city.webp)

## What was checked

| Check                                                       | Result                                                                                                 |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Rules, in `native/Tools/check.sh`                           | Pass. 300 boards dealt, 40,000 points settled on open ground, 40 pushes undone exactly                 |
| Stand-in players in the same check, 60 whole rounds each    | A careful player: 2.1 minutes a round. A child who walks and guesses: 4.2 minutes, wins or ties 2 in 3 |
| Unity EditMode                                              | 18 of 18 pass, 2 of them new: a maze survives a save, and a save from before the maze still loads      |
| Unity PlayMode                                              | 19 of 20 in each of three runs. The 3 maze checks pass every time. See the note below                  |
| `native/Tools/review.sh --maze`, all three at 1280 x 960    | Pass. Forest 10, 10, 2, 2 (a tie) after 4 pushes; reef 11, 6, 1, 6 after 8; city 7, 5, 8, 4 after 4    |
| The same run, the forest at 1366 x 768                      | Pass                                                                                                   |
| `native/Tools/review.sh`, the islands at three window sizes | Pass at 1152 x 864, 1280 x 800 and 1366 x 768                                                          |
| The iPad project compiles in Xcode, unsigned                | Pass: the Unity iOS export and `xcodebuild` both succeed. Nothing was installed on a device            |

In each PlayMode run one island test failed in its set-up with Unity's "message header is
corrupted" connection error, a different test each time. Every test passed in at least two of
the three runs. The error is logged by the test editor's own connection to players and devices,
not by the game, and the [first Mac review](MAC-REVIEW.md) met it too.

In the review run a stand-in child plays through the real controls. A finger on the touch screen
picks the maze card, opens the push view, backs out with the red button, rests on an arrow and
slides off it, drags a line a third of the way and lets go, turns the spare by a tap on the tile
and on the button, drags the line most of the way and lets go, pushes another line by a tap on its
arrow, plays again, pauses and goes home. The rest of each round is steered through the
stick. The run checks that nobody moves while the maze is frozen, that a finger that lets go early
pushes nothing, that the push taken is the one the fingers chose, that the land is rebuilt when the slide ends and that the scores add up to 24.
The PlayMode checks read the wall meshes over all 900 path and wall cells of each maze after three
pushes and compare them to the board.

## Frame times on this Mac

The stand-in child played each maze for 90 seconds at normal speed, at 1280 x 960 with a 60 fps
target and three or four pushes in each run (`native/Tools/review.sh --maze-timings`).

| Measurement                    |      Forest |        Reef |         City |
| ------------------------------ | ----------: | ----------: | -----------: |
| Average frame rate             |    54.9 fps |    54.9 fps |     54.2 fps |
| Median frame interval          |    16.95 ms |    16.95 ms |     17.00 ms |
| 95th percentile frame interval |    28.61 ms |    28.60 ms |     29.56 ms |
| Frames over 33.33 ms           | 99 of 4,944 | 89 of 4,916 | 103 of 4,863 |
| Main thread, median / 95th     |  4.8 / 14.0 |  5.0 / 13.7 |   4.7 / 14.5 |
| Render thread, median / 95th   |   1.2 / 2.8 |   1.1 / 2.7 |    1.2 / 2.8 |
| GPU, median / 95th             |   4.8 / 7.9 |   4.1 / 7.0 |    3.5 / 5.4 |

Thread and GPU times are in milliseconds. The islands' recorded runs on the same Mac
([gameplay.csv](expedition/gameplay.csv)) show 55 to 56 fps, a main thread of 3.8 to 3.9 ms at the
median and 10 to 12 ms at the 95th percentile, and about 0.6% of frames over 33 ms. So a maze
costs about a quarter more main-thread time than an island and about 2% of its frames run long.
The GPU cost is the same as an island's. The city maze has the most to draw: about 300,000
vertices of lane scenery on the board and 136,000 on the rim.

**The iPad is not measured.** Its processor is slower than this Mac's, so the long frames are the
thing to watch there.

## Not in this build

- **The iPad.** Nothing here was run on one. Try both thumbs, the push view and a whole round, and
  watch heat and frame rate.
- **The network.** It is v1.0. The freeze, the planning countdown and the slide are in the
  simulation state, and the game, the view, the map and the result screen are given "my slot", so
  a second person changes no rule. The list is in
  [Ready for multiplayer](../MAZE-SCOPE.md#ready-for-multiplayer).
- Treasures worth different amounts, special tiles, difficulty levels and other board sizes.
