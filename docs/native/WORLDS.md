# From the forest to the reef and the old city

**December 16, 2026 · [Play on Mac](../../native/README.md#play-on-this-mac)**

> The December 17 build extends all three maps to 136 m across with six named opponents and 148
> pickups each. [Current controls and drawing instructions](../../native/README.md) cover the expanded
> version. The measurements and screenshots below document the December 16 build.

Choose **מתחילים** and pick a picture. On a keyboard, press Enter, then 1 for the forest,
2 for the reef or 3 for the city. Pressing Enter twice starts in the forest. Restart a run
to stay in the same world. To choose another one, pause and go home. You keep your character,
the local album and the fox unlock. New runs begin with three hearts and no coins.

![Three places to explore, ordered right to left](worlds/choose.webp)

## Two new places

| Under the sea                                                    | The abandoned city                                           |
| ---------------------------------------------------------------- | ------------------------------------------------------------ |
| ![A turtle crossing in front of the reef arch](worlds/arch.webp) | ![Broken tram and overgrown clock station](worlds/tram.webp) |
| ![The cat kicking up above the sand](worlds/reef.webp)           | ![The same cat following the street](worlds/city.webp)       |

- **מתחת לים**. Follow the bubbles to the first stone arch. Look up to see a turtle and the
  light moving above the sand. Two loops take you through coral and past fish, rays, giant
  clams and jellyfish. Your arms and feet paddle as you move. Shift makes you swim faster
  and Space kicks you up. The swimming path follows the seabed. You can stay underwater
  as long as you like.
- **העיר הנטושה**. Follow the tram tracks beneath the station clock. Look for the café,
  broken windows and vines. Go through the arch to the fountain, then follow the alleys back
  past the shops. The old vehicles and buildings block the way. Try cutting across at a junction.

Each world has its own score, landmarks, obstacles, finds and map. The reef contains 53 pickups,
the city 51 and the [forest](FOREST-ART.md) 45. Collect the blue crystal and tap the map to travel.
The map and the simulation use the same coordinates. The camera fades nearby obstructions so
you can follow your character.

## Choose or make a character

Tap the character's name to open the grid. The cat, unicorn, wolf, axolotl, robot, bunny, panda,
explorer, dragon, capybara and penguin are free. Earn the original fox with 30 coins. Use the shirt button
or C to switch during a run. Every character has the same movement, reach and abilities.

![The twelve animated characters](worlds/cast.webp)

Choose **יוצרים דמות**. Type a description in Hebrew or English, use the Hebrew keys or try a
suggestion. The preview changes as words become recognizable. Drag the character to turn it.
**עוד גרסה** tries another combination while keeping requested colors. **עוד רעיונות** changes the
suggestions. Pick **זו הדמות שלי!** to save and play.

![Creating a purple cat with a gold crown and butterfly wings](worlds/cat.webp)

| Try a description                                            | Try another                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------------ |
| נסיכה בשמלה ורודה ושיער סגול                                 | רובוט ירוק מנומר עם פפיון כחול                               |
| ![A princess in pink with purple hair](worlds/princess.webp) | ![A green robot with dots and a blue bow](worlds/robot.webp) |
| A wolf with antlers and white angel wings                    | פנדה פיראטית עם גלימה אדומה                                  |
| ![A wolf with antlers and white feathers](worlds/angel.webp) | ![The back of the panda's red cape](worlds/pirate.webp)      |

Type **קפיברה** for a capybara with a mandarin on its head. **קפיברה עם כתר** swaps the fruit
for a crown. **פינגווין עם גלימה סגולה** gives the penguin a purple cape.

![The capybara with a little mandarin on its head](worlds/capybara.webp)

### How the studio works

[DesignPrompt.cs](../../native/IslandSurvival/Assets/Island/Runtime/Input/DesignPrompt.cs)
matches words, Hebrew prefixes, common phrases, negations and color modifiers to a
[design](../../native/IslandSurvival/Assets/Island/Simulation/Design.cs). You can name
a body or start with colors and accessories on the current character. Some words suggest
a combination. For example, a tiger starts from a striped cat. An explicit color can change
the fur, clothing, eyes or wings. Unknown words are ignored. If nothing matches, the studio
offers examples and keeps the save button disabled.

The creator runs entirely on the device. It combines twelve animated bodies with separately
colored areas, surface patterns, headpieces, eyewear, garments, back accessories and effects.
It cannot sculpt arbitrary new anatomy from text. A new type of body needs an artist-authored
model. The game builds pieces such as skirts and wings in 3D on the animated joints. It can
reuse the skeleton and clips when the body changes.

The six most recent distinct designs live in local preferences. Choosing one again moves it
to the front. Tap a portrait in the album, then try **גלימה אדומה בלי כתר** or
**a red cape without a crown**. This changes the selected design while keeping its body and
other details. Save the variation as another entry, or tap the original portrait to start over.
Naming a body starts fresh.

![Changing the saved cat's cape while the original stays in the album](worlds/revise.webp)

The app saves numbers for the parts, color choices and variation. It discards the description
when you leave. The little portraits come from an isolated render of the dressed model.
No prompt, photo or profile is sent to a server. There is no API key or usage charge.

## Measurements on this Mac

The Apple M1 Pro review player ran a 65-second route in each new world at 1280 × 960 on
battery. The test drove movement, encounters, pickups, camera and HUD at normal speed.
The target remained 60 fps. Some frames missed it.

| Measurement                    |        Reef |        City |
| ------------------------------ | ----------: | ----------: |
| Waypoints reached              |          32 |          33 |
| Average frame rate             |   56.16 fps |   55.49 fps |
| Median frame interval          |    16.94 ms |    16.97 ms |
| 95th percentile frame interval |    23.93 ms |    25.64 ms |
| Frames over 33.33 ms           | 16 of 3,651 | 32 of 3,607 |
| Median GPU time                |     3.74 ms |     4.22 ms |
| Unity allocation at the end    |     199 MiB |     200 MiB |

The studio test changed designs 60 times at 1152 × 864 after loading the 12 bodies.
It rendered 30 complete descriptions before starting that timer.
From submitting a description to reading a pixel from the completed frame took **25 ms**
at the median and **36 ms** at the 95th percentile. Parsing and updating the controls took
0.07 ms at the median. Initial game startup, first asset imports and typing time are excluded.
These are measurements on a Mac. Physical iPad performance and the native touch keyboard
still need testing on the device.

## Verification

The Mac review completed 158 checks in each of three landscape windows at 1152 × 864,
1280 × 800 and 1366 × 768. These included typing **קפיברה** on the Hebrew keyboard,
editing a saved design, using the same character in all three worlds, and travelling
from each map. The Unity tests passed in Edit Mode (16) and Play Mode (14). The profile
test covers the first studio build's numeric selection so adding animals preserves an
existing custom look.

Xcode 27.2 built the release export for generic iOS without signing. The app and Unity
framework both target iOS 16.0 on ARM64. The bundle includes iPad and supports both
landscape directions. The [existing libc++ warning](MAC-REVIEW.md#ios-build-on-the-mac)
also appears here. The generated Unity code reports deprecated calls and an incomplete
camera depth delegate. Signing, launching on an actual iPad and testing touch, camera,
frame rate and thermals on that device remain open.

## Reproduce the review

1. Build **Touch Review** using the [project guide](../../native/README.md#build). The separate
   app uses a temporary profile and muted audio. Run `native/Tools/review.sh` to exercise
   both touch and desktop controls. Check frames 33 through 40 in each resolution folder.
2. Run `native/Tools/review.sh --worlds`. The timing logs and CSVs go in
   `native/Reports/1280x960/`. The world and studio captures go in
   `native/Reports/Destinations/` and `native/Reports/Characters/`. Look at the three JPG
   crops before copying them to `Assets/Island/Resources/UI/Worlds` in the Unity project.
   The portraits in the grid come from **Island → Render wardrobe portraits**.
3. To export the optional 29-second movie with the game's three music loops, run
   `native/Tools/worlds-film.sh` with ffmpeg available. The result is
   `native/Reports/worlds/Island-Survival-Worlds.mp4`. It uses scripted inputs, camera moves
   and a fixed 30 fps capture clock. Use the real-time measurements above for performance.
4. To rebuild the editable characters, run the following from the repository root with Node 22.
   The command writes in a fresh directory to protect the archived study.

```sh
generator="$PWD/docs/native/dragon.js"
output=$(mktemp -d)
(cd "$output" && node "$generator" --all)
ls "$output"
```

The checked-in GLBs live in `native/IslandSurvival/Assets/Island/Resources/Models`.
`mise exec -- native/Tools/check.sh` verifies each file against a fresh build and samples
1,152 animated poses across the twelve characters. It also exercises the bilingual descriptions,
world replays, controls and travel destinations without Unity.
