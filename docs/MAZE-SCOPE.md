# מבוך האוצרות (Treasure Maze) · scope

Scoped with Sagiv on 2026-12-18. Nothing is built yet. The name is a working title; Arielle
names it. `BRIEF.md` stays as it is: this is a second way to play, with its own rules.

## The idea

A maze made of 100 square tiles. Everyone runs through it at the same time, each looking for
the treasure on their card. Stuck behind a wall? Stop time, slide one whole row or column of the
maze, and run on. Nobody fights. The round runs until every treasure is found, and whoever
found the most wins.

The sliding rows come from the board game Sagiv described (a maze of loose tiles with one spare).
We take that one idea only. The name, the pictures, the treasures, the board size and everything
that happens in real time are ours.

## Decided

| Call              | Decision                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------- |
| Where it is built | The Unity iPad app (`native/IslandSurvival`)                                                       |
| Who plays first   | One person and 3 computer hunters. Computer hunters cannot change the maze                         |
| Multiplayer       | Part of v1.0. The first playable is built ready for it (see "Ready for multiplayer")               |
| How a round ends  | A fixed number of treasures. Play until all are found. The most treasures wins, and a tie is a tie |
| Later, not now    | Treasures worth different amounts                                                                  |

## Rules

### The board

- 10 x 10 tiles and one spare tile that waits outside the board.
- A tile is a 6 m square piece of maze, so the board is 60 m across (a native survival world
  is 136 m). Walking across one tile takes a bit over a second.
- Three shapes of tile: a straight path, a corner, and a T. The closed sides are walls.
- 24 treasures to start with, each on its own tile. The number is one setting; bots measure
  the round and we move it until a round takes 5-7 minutes.
- 4 hunters start in the 4 corners.
- The board comes from the seed. A board where a hunter starts closed in is thrown away and
  made again.

### Running (real time)

- Movement is the same as in survival: the stick, and running. Walls stop you.
- No weapons, no hit points, no lives. Hunters pass through each other, so nobody gets stuck
  behind a computer character in a narrow path.
- There is one shuffled deck with a card for every treasure. Each hunter holds one card: the
  treasure to find now. Touch it and it is yours, and you take the next card from the deck.
  Only the hunter holding the card can take that treasure.
- When the deck is empty, a hunter who finds a treasure holds no card. A person with no card
  can still push the maze.

### The end of a round

- The round ends when the last treasure is found.
- The score is the number of treasures found. The highest score wins. Hunters with the same
  top score share the win.
- Each treasure has a value in its data, 1 for all of them now, and the score is the sum of the
  values. Giving treasures different values later changes the data, not the rules.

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

- Only people push. Each person has a push meter that fills in about 15 seconds of running.
  A full meter is one push; it does not save up.
- Tap the push button and everything freezes for everyone. The camera rises above the board.
  Pick an arrow, turn the spare, and see which paths would open for you. Tap "דחיפה!", the row
  slides for a second, the camera comes back down and everyone runs again. Backing out without
  pushing keeps the meter.
- One push at a time. A second push waits for the first to finish.

### When the maze moves by itself

Computer hunters cannot push, and the round only ends when every treasure is found. So a
computer hunter whose treasure is behind walls could wait forever. To stop that: when nobody
has found a treasure for 30 seconds, the maze makes one push by itself. The row flashes for a
second as a warning, everything freezes, the row slides for a second, and everyone runs again.
The push is picked by the seeded random numbers, never by a hunter.

## What the child sees

- **Camera:** higher and steeper than in survival, with walls about shoulder high, so the next
  turns are visible. Jumping stays for fun but never clears a wall.
- **The target:** the card in a corner of the screen (picture and name), a beam of light over
  the treasure that shows above the walls, and a pulsing mark on the map.
- **The map:** the whole board, always on screen. The paths you can reach right now are lit, so
  "can I get there?" is answered at a glance.
- **The push view:** the same map on the full screen, the arrows around it, the spare tile, and
  a preview of what opens.
- **The score:** all 4 hunters with their badges and counts, and how many treasures are left.

## What could go wrong

| Risk                                          | Answer in this design                                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Freezes break the flow                        | The slide is one second, and the meter caps how often anyone pushes                                     |
| A 3D maze hides the puzzle                    | The map and the push view carry the puzzle; the 3D view is for the run                                  |
| Closed in with an empty meter                 | 15 s is the longest wait; the board generator and the numbers are tuned with bots so this is rare       |
| Computer hunters are too weak without pushing | Their walking speed and the maze's own pushes are the dials. Target: a child wins about half the rounds |
| The round never ends                          | The maze moves by itself after 30 s with no find                                                        |
| In multiplayer, one person freezes everyone   | The meter, plus a time limit on planning (about 12 s, with a countdown)                                 |

The first thing to find out is whether stop, push, run is fun for an 8-year-old. That is why
the build starts with a flat, top-down version (see "Build order").

## Computer hunters

They send the same Intent a person does, and the rules are the same for every slot: the brain
simply never asks for a push. A hunter finds the way to its treasure over the tiles and walks
it. When there is no way, it walks to the reachable spot nearest the treasure and waits for
the maze to change. Walking speed and a short pause before each new card are the difficulty
dials; the first playable has one easy setting.

## How it fits the Unity project

- **Rules:** new files in `Island.Simulation`, which is plain C# with no Unity types. They are
  checked without the editor by `native/Tests/Rules.csproj` (`native/Tools/check.sh`), like the
  survival rules. The mode has its own step; it shares `Character`, `Point`, `Rng` and the
  movement code.
- **State:** the 100 tiles (shape, turn, treasure), the spare, the last push, the deck, a phase
  (`running`, `planning`, `warning`, `sliding`), and per hunter a card, a score and a meter.
  Fields only, like the rest of `GameState`, so a snapshot plus the next Intents describe a
  tick.
- **Intent:** two new parts: open or close the push view, and the push itself (line, end,
  turn).
- **After a slide:** walls are rebuilt for the moved line, and a hunter left overlapping a wall
  is moved to the nearest free spot on its own tile.
- **Checks:** same seed and intents give the same game; every tick there are 101 tiles, each
  treasure is on exactly one tile or already found, each card points at a treasure not yet
  found, and no hunter is outside the board or inside a wall; a push followed by its opposite
  gives the board back; a round always ends.
- **Screens:** a fourth card next to the forest, the reef and the city (`Choices.cs`), the play
  screen and map (`Hud.cs`, `IslandMap.cs`), the push view, the result screen, and the words in
  `Hebrew.cs`. A Touch Review journey plays a whole round and saves pictures.
- **Working beside the other native work:** the mode lives in its own files. The shared files
  (`IslandGame.cs`, `Choices.cs`, `Hebrew.cs`, `Hud.cs`) are touched last and as little as
  possible, on top of whatever has landed on `codex/native-expedition` by then.

## Ready for multiplayer

v1.0 has people playing each other. The first playable does not build the network, but it is
built so that adding it changes no rule:

1. **Every slot is a person or a computer.** The maze code is given "my slot" and never assumes
   the person is slot 0 (the survival runtime does: `Player => State.players[0]`).
2. **The freeze is in the simulation.** Planning, the warning and the slide are phases of the
   state, not a pause in the app, so the device that owns the game freezes everyone alike.
3. **Planning has a time limit in the state.** It is switched off with one person and set to
   about 12 seconds, with a countdown, when there are more.
4. **Two pushes in the same tick are settled by the rules,** in slot order, so every device
   agrees on who went first.
5. **The slide is drawn from the state** (which line, which way, how many ticks are left). A
   device that only receives snapshots can still show it.
6. **What belongs to one device stays out of the state:** the camera, the push view, the photo.

Left for v1.0 to decide: how devices find each other (same Wi-Fi or over the internet), how
the app gets onto a second iPad (today it is one USB install through Xcode), how many people
play, and whether the photo is shared (Sagiv's decision, as in the brief).

## The first playable

In:

1. The rules above, with checks and bot measurements.
2. One look for the maze: the forest (hedges and stone).
3. One person and 3 computer hunters.
4. Screens: the way in, the play screen (card, push button with its meter, map, scores), the
   push view, and the result screen (winner or tie, everyone's count, play again).
5. 24 treasures with Hebrew names, as map icons and small 3D models.
6. Sounds for the slide, a find and the end of the round.

Out, until it has been played:

- The network (v1.0).
- Reef and city looks.
- Treasures worth different amounts.
- Coins, the shop, weapons and the map teleport.
- Special tiles and powers (a locked row, a double push, a trap).
- Difficulty levels and other board sizes.

## Build order

1. **Flat first.** The rules, their checks, and a top-down view you can play in the app. This
   view is also the map and the push view later, so nothing is thrown away. Arielle plays it.
   If stop, push, run is not fun flat, 3D will not fix it, and the rules change here, cheaply.
2. **3D.** Tile models, the slide, the camera, the beam over the target.
3. **Screens and words.** Play screen, push view, result screen, Hebrew.
4. **Tuning.** Bots measure round length, time spent frozen and how often a child-like player
   wins. Then Arielle plays on the iPad and says what to change.
5. **v1.0: multiplayer.** Starts from the list in "Ready for multiplayer".

## Defaults picked here (change any)

- It is a mode inside Island Survival, with the same characters, outfits and badge.
- Every row and column can be pushed (the board game fixes every other one).
- Hunters do not block each other.
- A treasure that falls off the board waits on the spare.
- The maze moves by itself after 30 seconds with no find, so a round always ends.
- Treasures pay no coins in the first playable.
