# מבוך האוצרות (Treasure Maze) · scope

Scoped with Sagiv on 2026-12-18 and built the same day. The [maze notes](native/MAZE.md) show
the build and what was checked; the iPad has not been tried yet. **We build the whole game in one go:
third-person 3D, all three maze worlds, every screen and sound. There is no prototype, no flat
test version and no stage where the work stops to decide whether to go on.** The name is a working title; Arielle
names it. `BRIEF.md` stays as it is: this is a second way to play, with its own rules.

## The idea

A maze made of 100 square tiles with treasures scattered in it. Everyone runs through it at the
same time, after the same treasures: whoever touches one first takes it. Stuck behind a wall?
Stop time, slide one whole row or column of the maze, and run on. Nobody fights. The round runs
until every treasure is found, and whoever found the most wins.

You play it in 3D and in third person, walking through the maze as you walk on the islands.
The tiles are only how the game thinks. You see them on the map, and they decide where you can
walk, but the land itself looks like one place, with no seams.

It shows up as three new maze worlds in the world picker, next to the three islands where you
fight (the "deathmatch" islands): a forest maze, a reef maze and a city maze.

The sliding rows come from the board game Sagiv described (a maze of loose tiles with one spare).
We take that one idea only. The name, the pictures, the treasures, the board size and everything
that happens in real time are ours.

## Decided

| Call              | Decision                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Where it is built | The Unity iPad app (`native/IslandSurvival`)                                                                                                     |
| How you get to it | Three new maze worlds you can pick, next to the three existing deathmatch islands                                                                |
| How it looks      | 3D, third person, walking through the maze. Tiles are logic only: they show on the map and decide where you can walk. The landscape has no seams |
| Treasures         | Shared. Whoever gets to a treasure first takes it. No cards and no personal targets                                                              |
| What gets built   | The whole game in one build, not a prototype and not a test version first                                                                        |
| Who plays         | One person and 3 computer hunters. Computer hunters cannot change the maze                                                                       |
| Multiplayer       | Part of v1.0, the version after this build. This build is made ready for it (see "Ready for multiplayer")                                        |
| How a round ends  | A fixed number of treasures. Play until all are found. The most treasures wins, and a tie is a tie                                               |
| Later, not now    | Treasures worth different amounts                                                                                                                |

## Rules

### The board

- 10 x 10 tiles and one spare tile that waits outside the board.
- A tile is a 6 m square piece of maze, so the board is 60 m across (a native survival world
  is 136 m). Walking across one tile takes a bit over a second.
- Three shapes of tile: a straight path, a corner, and a T. The closed sides are walls.
- Every path leaves its tile through the middle of a side, at one width, so the paths of
  neighbouring tiles always join.
- 24 treasures to start with, each on its own tile. The number is one setting; bots measure
  the round and we move it until a round takes 5-7 minutes.
- 4 hunters start in the 4 corners. Treasures are spread evenly and none starts within two
  tiles of a corner, so no hunter gets a head start.
- The board comes from the seed. A board where a hunter starts closed in is thrown away and
  made again.

### Running (real time)

- Movement is the same as on the islands: the stick, and running, and swimming along the floor
  in the reef maze. Walls stop you.
- No weapons, no hit points, no lives. Hunters pass through each other, so nobody gets stuck
  behind a computer character in a narrow path.
- Every treasure is for everyone. The first hunter to touch a treasure takes it, and it is
  gone from the maze.
- If two hunters touch the same treasure in the same tick, the one closer to it takes it.

### The end of a round

- The round ends when the last treasure is found.
- The score is the number of treasures found. The highest score wins. Hunters with the same
  top score share the win.
- Treasures come in about 5 kinds (a gem, a crown and so on). Today the kind is only a look.
  Each kind has a value in its data, 1 for all of them now, and the score is the sum of the
  values. Giving kinds different values later changes the data, not the rules.

### The push

```
spare > [A][B][C][D][E][F][G][H][I][J]          before
        [S][A][B][C][D][E][F][G][H][I] > J      after: J fell off and is the new spare
```

- The spare goes in at either end of any row or column: 40 places.
- Before pushing you may turn the spare (4 ways).
- You may not push the spare straight back in where it just fell out (no undo).
- Everything on a tile rides with it. A hunter standing on the tile that falls off comes back
  in on the new tile at the other end. A treasure on the tile that falls off stays on it,
  outside the board, until the next push brings that tile back in.

### Stopping time

- Only people push. Each person has a push meter that fills in about 10 seconds of running.
  A full meter is one push; it does not save up.
- Tap the push button and everything freezes for everyone. The screen changes to the push
  view: the map, full screen, where the tiles show. Turn the spare if you like, then drag a
  row or a column with a finger (or tap the arrow at its end). From half way the map shows
  which treasures you could then reach; let go and the row finishes its slide, the screen goes
  back to your character and everyone runs again. Backing out without pushing keeps the meter.
- One push at a time. A second push waits for the first to finish.

## What the child sees

- **The view:** 3D and third person, with the camera behind the character as on the islands.
  You walk through the maze; you do not look down on it.
- **The land:** one seamless landscape. The walls are part of the world (thick hedges and trees
  in the forest, coral and rock in the reef, buildings and fences in the city) and run on
  across tile borders. The ground is one surface. Nothing in 3D shows a grid line, a gap or the
  edge of a tile. A wall that comes between the camera and the character fades, as trees do on
  the islands. Jumping stays for fun but never clears a wall.
- **After a push:** the slide plays on the push view. When the screen goes back to the
  character, the land has already joined up, with no seam where the row moved.
- **The treasures:** every treasure glows on its tile. The ones you can reach right now also
  have a beam of light that shows above the walls, so there is always somewhere to run.
- **The map:** the whole board, always on screen, with every treasure still in the maze and
  every hunter. This is the one place where the tiles show as tiles. Light runs out from your
  marker along the paths you can reach right now, so "which ones can I get?" is answered at a
  glance.
- **The push view:** the same map on the full screen, where a finger drags a row or a column,
  with the arrows around it, the spare tile, and the light showing what a push opens.
- **The score:** all 4 hunters with their badges and counts, and how many treasures are left.

## What could go wrong

| Risk                                             | Answer in this design                                                                                                                               |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Freezes break the flow                           | The slide is one second, and the meter caps how often anyone pushes                                                                                 |
| A 3D maze hides the puzzle                       | The map and the push view carry the puzzle; the 3D view is for the run                                                                              |
| Closed in with an empty meter                    | 10 s is the longest wait; the board generator and the numbers are tuned with bots so this is rare                                                   |
| Computer hunters are too weak without pushing    | Every push a person makes opens paths for them too. Their walking speed is the dial. Target: a child wins about half the rounds                     |
| The round never ends                             | A person can always reach what is left by pushing. A bot that pushes toward the nearest treasure must finish every test round                       |
| A tile edge shows in 3D, or a push leaves a seam | Ground and walls are joined again after every push. The Touch Review journey takes pictures along a row that has just moved, and they are looked at |
| In multiplayer, one person freezes everyone      | The meter, plus a time limit on planning (about 12 s, with a countdown)                                                                             |

Whether stop, push, run is fun for an 8-year-old is answered by Arielle playing the finished
game. The meter time, the number of treasures and the hunters' speed are settings, so changing
them after she plays is cheap.

## Computer hunters

They send the same Intent a person does, and the rules are the same for every slot: the brain
simply never asks for a push. A hunter walks to the nearest treasure it can reach. When it can
reach none, it walks to the reachable spot nearest a treasure and waits for the maze to change.
Walking speed and a short pause before it sets off again after the maze changes are the
difficulty dials; this build has one easy setting.

## How it fits the Unity project

- **Rules:** new files in `Island.Simulation`, which is plain C# with no Unity types. They are
  checked without the editor by `native/Tests/Rules.csproj` (`native/Tools/check.sh`), like the
  survival rules. The mode has its own step; it shares `Character`, `Point`, `Rng` and the
  movement code.
- **State:** the 100 tiles (shape, turn, treasure), the spare, the last push, a phase
  (`running`, `planning`, `sliding`), and per hunter a score and a meter. Fields only, like the
  rest of `GameState`, so a snapshot plus the next Intents describe a tick.
- **Intent:** two new parts: open or close the push view, and the push itself (line, end,
  turn).
- **After a slide:** walls are rebuilt for the moved line, and a hunter left overlapping a wall
  is moved to the nearest free spot on its own tile.
- **Checks:** same seed and intents give the same game; every tick there are 101 tiles, each
  treasure is on exactly one tile or already found, the scores add up to the treasures found,
  and no hunter is outside the board or inside a wall; a push followed by its opposite gives
  the board back; a bot that pushes toward the nearest treasure finishes every test round.
- **Landscape:** the render builds the land from the tiles but never draws a tile: one ground
  surface, walls merged into runs across tile borders, and scenery filling the closed parts.
  Scenery belongs to its tile and rides with it, so a place looks the same after it moves. A
  push rebuilds only the moved line and the two lines beside it.
- **Worlds:** a maze world is a look (forest, reef or city) plus the maze rules, and the saved
  state records both. The three looks share one set of rules, one board size and one set of
  numbers; only the walls, the floor and the music differ.
- **Screens:** the world picker (`Choices.cs`) shows two groups of three, the islands and the
  mazes, each with a short Hebrew label. Then the play screen and map (`Hud.cs`,
  `IslandMap.cs`), the push view, the result screen, and the words in `Hebrew.cs`. A Touch
  Review journey plays a whole round in each maze and saves pictures.
- **Working beside the other native work:** the mode lives in its own files. The shared files
  (`IslandGame.cs`, `Choices.cs`, `Hebrew.cs`, `Hud.cs`) are touched last and as little as
  possible, on top of whatever has landed on `codex/native-expedition` by then.

## Ready for multiplayer

v1.0 has people playing each other. This build does not include the network, but it is built
so that adding it changes no rule:

1. **Every slot is a person or a computer.** The maze code is given "my slot" and never assumes
   the person is slot 0 (the survival runtime does: `Player => State.players[0]`).
2. **The freeze is in the simulation.** Planning and the slide are phases of the
   state, not a pause in the app, so the device that owns the game freezes everyone alike.
3. **Planning has a time limit in the state.** It is switched off with one person and set to
   about 12 seconds, with a countdown, when there are more.
4. **Ties are settled by the rules.** Two pushes in the same tick go in slot order, and a
   treasure touched by two hunters in the same tick goes to the closer one, so every device
   agrees on who went first.
5. **The slide is drawn from the state** (which line, which way, how many ticks are left). A
   device that only receives snapshots can still show it.
6. **What belongs to one device stays out of the state:** the camera, the push view, the photo.

Left for v1.0 to decide: how devices find each other (same Wi-Fi or over the internet), how
the app gets onto a second iPad (today it is one USB install through Xcode), how many people
play, and whether the photo is shared (Sagiv's decision, as in the brief).

## What gets built

The whole game, in one build:

1. The rules above, with checks and bot measurements.
2. Three maze worlds in third-person 3D, each one seamless landscape: the forest (thick hedges
   and trees), the reef (coral and rock) and the city (buildings and fences), made from the
   art the three islands already have.
3. One person and 3 computer hunters.
4. Screens: the way in, the play screen (push button with its meter, map, scores), the push
   view, and the result screen (winner or tie, everyone's count, play again).
5. About 5 kinds of treasure, each with a Hebrew name, a map icon and a small 3D model.
6. Sounds for the slide, a find and the end of the round.

Not in this build:

- The network (v1.0, the version after this one).
- Treasures worth different amounts.
- Coins, the shop, weapons and the map teleport.
- Special tiles and powers (a locked row, a double push, a trap).
- Difficulty levels and other board sizes.

## Order of work

This is the order the work is done in. It is not a list of stages: nothing is dropped if an
earlier part runs long, and the game goes to Arielle when all of it works.

1. **Rules.** The simulation, its checks, and the bots that play it.
2. **The map and the push view.** Every later part needs them to be played.
3. **The 3D mazes.** The seamless landscape built from the tiles, the third-person camera with
   fading walls, the treasures and their beams, for the forest, the reef and the city.
4. **Screens, words and sounds.** The way in, the play screen, the result screen, Hebrew.
5. **Tuning.** Bots measure round length, time spent frozen and how often a child-like player
   wins. Then Arielle plays the whole game on the iPad and says what to change.

After this build comes v1.0 with multiplayer, starting from the list in "Ready for
multiplayer".

## Defaults picked here (change any)

- The mazes use the same characters, outfits and badge as the islands.
- All three mazes play by the same rules and numbers. Only the look differs.
- Every row and column can be pushed (the board game fixes every other one).
- Hunters do not block each other.
- A treasure that falls off the board waits on the spare.
- The maze never moves by itself. Only a person's push changes it.
- Treasures pay no coins.
