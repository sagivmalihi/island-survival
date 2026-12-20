# Island Survival on iPad · Mac handover

**Update on 2026-12-20.** The nine animals walk on four legs and have their own gaits: see the
[authoring guide](ANIMALS.md), the [art direction](ANIMALS-ART.md) and the
[contract with the game](ANIMALS-CONTRACT.md). The robot, the explorer and the penguin stay
upright. The maze's push view is now [a map you drag](MAZE.md).

![The nine four-legged animals standing in the forest](animals/cast.webp)

**Update on 2026-12-18.** The world picker has a second row: three
[treasure mazes](MAZE.md) with sliding tiles, played against three computer hunters. They run
in the Mac review player and have not been tried on an iPad yet.

**Update on 2026-12-17.** Each native world now has six named rivals, six weapon choices and a
68 m radius. [Draw and test your own antennae](../../native/README.md#draw-a-new-pair-of-antennae)
in the character studio. See the illustrated [graphics playbook](Island-Graphics-Playbook.pdf),
[interactive comparisons and code](graphics-playbook.html) and the [starter brief](NEXT-GAME.md).

The editable HTML uses only local images. The [jump study](graphics-playbook.html#jump) shows
64 frames at full or quarter speed. It also accepts arrow keys on the slider. To recapture it,
build Touch Review, then run `native/Tools/review.sh --motion` with ImageMagick available. Inspect
`native/Reports/1280x960/jump.webp` before copying it over `docs/native/expedition/jump.webp`.

To regenerate the PDF with the browser from the web
tests, run `mise exec -- node docs/native/print-playbook.js` in the repository root. The script checks
the local references, page widths and print margins before writing the guide.

**Update on 2026-12-16.** The [new worlds and character studio](WORLDS.md) are playable
in the Mac app. Open the [Unity project guide](../../native/README.md) for the controls,
build instructions and checks.

**Update on 2026-12-15.** Sagiv approved phase one on macOS with a $100 tool budget.
Testing on an actual iPad comes at the end. See the [Unity project](../../native/README.md)
for the playable route, local builds and checks. The [forest art review](FOREST-ART.md) shows
the updated playable game. The [first Mac review](MAC-REVIEW.md) covers the earlier version.

The original planning handover below describes the state before approval.

## Where things stand

Arielle and Sagiv designed [לשרוד באי](../../BRIEF.md). The existing game is a Hebrew,
landscape-first, third-person survival game in Three.js. The browser game remains playable.
The base for this handover is `ec367d0` on main. This branch contains a proposal and an
existing AI-made model study. There is no native project yet.

- Read [AGENTS.md](../../AGENTS.md), the [brief](../../BRIEF.md),
  [architecture](../ARCHITECTURE.md) and [decisions](../DECISIONS.md) before development.
  Preserve the brief and the web app. Sagiv explicitly opened up a native install on iPad.
  The web-only brief still governs this repository. The proposed native edition belongs in
  a separate project. Keep recommendations below distinct from agreed game rules.
- All production work must be possible with AI and code, without a human designer.
  Arielle and Sagiv guide playtests. Sagiv says the Mac already has Xcode and an Apple
  developer account. Verify locally when needed. Keep signing credentials on the Mac.
- No new paid budget was approved. See [the existing asset ledger](../ASSET-COSTS.md).
  The discussed $200–500 exploration budget was an estimate. No additional AWS resources
  have been provisioned. Keep secrets out of Git, prompts, logs and the game.
- In the Linux review, formatting, types, lint, 570 tests and the web build passed.
  The full Playwright run was interrupted. The focused three-world smoke test passed.
  Browser emulation gives no native iPad performance measurement.

## Proposed direction

Try **Unity 6.7 LTS, C#, Universal Render Pipeline and Blender**. The case for Unity
is its mobile tooling, animation system, camera controls and scriptable editor.
Godot with GDScript is a reasonable alternative if Unity automation proves costly.
Revisit after an actual device test. The Mac can handle local builds using Xcode.

![Concept art of a dragon at the fork between a bridge and a reef](island-concept.png)

This is concept art. A possible new idea is one clock tower, seen in a forest, a submerged
reef and an abandoned city. Follow the fox over a bridge or take a shortcut through the
reef. Keep the world picker and the special map teleport. Ask Arielle and Sagiv about the
clock tower and fixed portals before adopting them. Preserve endless survival, three lives,
the shop, coin rewards, cosmetic-only outfits, distinct NPC badges and cartoon poofs.
The selfie stays on the device, including in multiplayer. Use only generated faces in tests.

## First milestone after approval

1. Check the target iPad model, iPadOS, Mac storage and existing tools. Confirm the Apple
   team locally. Install missing dependencies as needed. Prefer a small local device build
   before setting up any hosted services.
2. In a separate Unity project, try a forest path, a follow camera, the dragon and one fox.
   Check a Hebrew name with numbers and punctuation, the on-screen keyboard and two-thumb
   touch. See whether the camera keeps the character visible when turning near trees.
3. Make a second costume on the same skeleton. Try swapping at runtime and inspect feet,
   tail, wings and outline in motion at actual gameplay size. Measure on the iPad after
   15 minutes. Aim for 60 fps with a stable 30 fps fallback. These are goals.
4. If that works, build one short playable route with an encounter, coins, a purchase, map
   teleport, loss of all lives and restart. Watch whether Arielle can navigate unprompted
   and wants another run. Re-estimate before scaling to three worlds and all costumes.

The earlier planning estimate was 2–5 working days for a first device test and 2–6 weeks
for a polished playable sample. Those estimates depend on device access, automation and
how much repair generated models require. They are not commitments.

## AI character study

![Dragon model preview](dragon-preview.png)

- [IslandDragon.glb](IslandDragon.glb) is the source model for the first import test.
  One skinned mesh, one material, 12,976 triangles, 15 joints, Idle and Scamper clips.
  It was reloaded with Three.js and sampled at 48 poses per clip on Linux.
- [dragon.js](dragon.js) is the editable generator. To reproduce later, use the repo's
  existing Node 22 and npm dependencies. From an empty output directory, run
  `node /absolute/path/to/island-survival/docs/native/dragon.js`. It writes
  `IslandDragon.glb` there. The local tsconfig scopes the JS tooling to this study.
- This is a prototype with overlapping pieces and no costume swaps. Check the importer's
  handling of skinning, scale, animation clips and vertex colors. Use a material that reads
  vertex colors. Verify the result on hardware before choosing the production pipeline.
- Compare Astra, Fable and Neon on the same fox design and skeleton if available. Give
  each the same time and spend limit. Check the exported geometry, recognizable silhouette
  from behind, motion, repair time and cost per usable asset. Keep an editable source,
  reference views and a gameplay screenshot for each accepted model. Never send a real
  face to a service.

## Later engineering plan

Keep the browser simulation as the behavioral reference. Port the rules into a plain C#
library independent of Unity scenes. Keep fixed ticks, seeded RNG, serializable state and
one intent interface for players and NPCs. Compare recorded input runs for coins, lives,
inventory and respawn. Allow for floating-point differences across runtimes.

Start with offline NPCs. Then test two local players before hosting private rooms on AWS
with an authoritative server. Keep invitations private and omit public chat. A managed
fleet can wait until concurrency justifies it.

For reference, see [Unity iOS setup](https://docs.unity3d.com/6000.0/Documentation/Manual/ios-environment-setup.html),
[Unity agent plugin](https://github.com/Unity-Technologies/unity-agent-plugin),
[Unity skills](https://github.com/Unity-Technologies/skills) and
[Blender background scripting](https://docs.blender.org/manual/en/5.1/advanced/command_line/arguments.html).
These are options to evaluate. No extra plugin is required for handover.
