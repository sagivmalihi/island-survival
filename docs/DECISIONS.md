# Decisions

Calls the brief (BRIEF.md) left to us. One dated line each, newest at the bottom. If a decision
changes, add a new line that supersedes the old one rather than rewriting history.

- **2026-12-14: Stack.** TypeScript strict + Vite + three.js, plain DOM for screens, Vitest,
  ESLint (typescript-eslint strict type-checked), Playwright; static build on GitHub Pages.
  Why: agents prove their work through types, lint, deterministic sim tests and a headless
  browser run; static output keeps hosting the same as `sagivmalihi/arielle-dressup`.
- **2026-12-14: 30 Hz fixed simulation tick.** Rendering interpolates between ticks, so motion
  is smooth at any refresh rate. 30 Hz is plenty for walking and sword fights, cheap on old
  iPads, and a sensible rate for a multiplayer host to broadcast.
- **2026-12-14: Bought outfits survive a game over (coins, knock-outs and weapons reset).**
  Outfits are cosmetic, so keeping them does not change balance, and losing something she chose
  and paid for would feel unfair to an 8-year-old.
- **2026-12-14: `step()` mutates the state in place** and returns the tick's events. No
  allocation of a new state 30 times a second; callers copy what they need (`cloneState`, or the
  renderer's captured poses).
- **2026-12-14: A character with no Intent in a tick is driven by the AI**, human or not, so a
  server runs the same `step()`. For multiplayer, the host repeats a human's last Intent while
  a packet is late.
- **2026-12-14: TypeScript 6.0, not 7.** typescript-eslint supports TypeScript below 6.1 only.
- **2026-12-14: Content names live with their data** (`nameHe` in `src/sim/data/`), because the
  sim and a future server need them (NPC names are in the state). All other interface text is in
  `src/ui/strings.ts`.
- **2026-12-14: Collision shapes are circles and axis-aligned boxes.** Characters do not collide
  with each other yet.
- **2026-12-14: Players start facing the nearest other character**, so an opponent is on screen
  from the first frame.
- **2026-12-14: Lazy follow camera.** The camera swings behind the player only as much as the
  player walks away from it; walking sideways or toward the camera does not turn it. This avoids
  the "running in circles" loop of camera-relative controls.
- **2026-12-14: Joystick bottom-left, attack bottom-right, whatever the text direction.** Thumbs
  do not read Hebrew. The joystick "floats": touching anywhere in the lower-left zone puts the
  stick under the finger.
- **2026-12-14: Keyboard uses physical key codes** (`KeyW`, not `w`), so WASD works when the
  keyboard is switched to Hebrew.
- **2026-12-14: Until badges exist, a ring on the ground marks who is who:** yellow for a real
  player, red for a computer character.
- **2026-12-14: Until the pickers exist, a game uses the nature world, the "pants and shirt"
  outfit and 3 NPCs.**
- **2026-12-14: The e2e test emulates the iPad at device scale 1, not 2.** Software WebGL needs
  about 400 ms per frame at 2x (78 s per run vs 26 s); CSS layout is identical.
- **2026-12-14: The pickers exist (supersedes "Until the pickers exist").** Flow: home -> selfie +
  name -> outfit -> world -> play -> game over -> home, with a back button on every setup screen.
  A first-time player starts on "pants and shirt" until they pick; a game uses 3 NPCs.
- **2026-12-14: The selfie is a 256x256 JPEG data URL in localStorage** (about 30 kB), stored as
  soon as it is taken and removed by "delete". The shot is mirrored like the live preview, so
  the child gets exactly what she saw. If storage fails, the photo is used for this visit only.
- **2026-12-14: A Content-Security-Policy in index.html** allows connections, images and media
  only from the same origin, `data:` and `blob:`. "The selfie never leaves the device" is then
  enforced by the browser, not only by review; the e2e test also fails on any other request.
- **2026-12-14: No name or no photo is fine.** An empty name becomes "שחקנית"; no photo shows a
  drawn default face. After a refused or missing camera, the camera button is not offered again
  that visit and "pick a photo" (file input) becomes the main button.
- **2026-12-14: Only the nature world is open.** Underwater and city show as "בקרוב";
  `WORLD_OPEN` in `src/ui/worldScreen.ts` opens one. `?world=<id>` opens that card for testing.
- **2026-12-14: Laptop: a left click anywhere attacks, the keys move.** The touch joystick ignores
  the mouse and is hidden on devices with no touch screen.
- **2026-12-14: The corner map is north-up, north = -z** (the world seen from the sky, not a
  mirror image), and never rotates. It shows the whole playable area.
- **2026-12-14: Pause asks before leaving.** The pause button opens a dialog that stops the sim;
  "leave" goes home and the next game starts from zero, like after a game over.
- **2026-12-14: Interface Hebrew without gender:** present plural for instructions ("מצלמים",
  "ממשיכים"), past tense for what happened to the player ("נפלת", "ניצחת"), which is spelled the
  same for a boy and a girl.
- **2026-12-14: "Turn the screen" only on screens up to 600 px wide held upright** (phones). An
  iPad held upright still plays.

- **2026-12-14: Phase 1 rules (src/sim). Every number is a named constant in
  `src/sim/constants.ts`, the weapon/world tables, or `src/sim/ai/fighter.ts`.** Measured with
  6 NPCs in the forest over 12 seeds each: a player who stands still is out after a median
  of 4 min (1.7 to 7.3); a bot that walks at the nearest opponent and taps attack lasts a
  median of 4.6 min and wins about 10 fights per game; an AI-driven player lasts 2.7 min.
- **2026-12-14: Sword fights last four hits.** 25 damage of 100 hp, a swing every 0.5 s at
  most, reach 1.8 m to the target's edge, a 120-degree arc (wide, so a child steering with a
  touch stick hits what she walks toward). Swings in one tick land together, whatever the
  character order. A hit stuns for 0.2 s and pushes the target 0.8 m back, so hits read on
  screen.
- **2026-12-14: Spawn protection is 2 s, and attacking ends it**, so nobody is hit the moment
  they appear and nobody fights from behind it.
- **2026-12-14: A knock-out gives the winner 5 coins** (five coins' worth from the ground) and
  takes one life from the loser, who comes back after 3 s with full hp, at least 12 m from
  everyone (in a clearing if one is free), facing the nearest character. At 0 lives the
  character is out for good; a player stays in the list, out, for the game-over screen.
- **2026-12-14: Beat someone and you get a copy of their weapon.** The loser keeps theirs.
  The new weapon is equipped automatically only if its `tier` (weapon table) is higher than the
  one in hand, so beating a sword holder never swaps a better weapon away. Weapons are kept
  across lives (lost only at game over, with everything else).
- **2026-12-14: NPCs have 1 life; the world keeps `npcCount` of them.** An NPC that is out is
  cleared away when its poof is over (3 s, event `despawn`) and a fresh one with a new id
  appears 5 s later (event `spawn`), 25 m or more from every player. `src/sim/population.ts`
  and `createGame` are the only sim code that reads `Character.kind`
  (`tests/sim/kindRule.test.ts` checks). Suggested `npcCount` for the 120 m forest: 6 (about
  5 of them are up at any moment).
- **2026-12-14: NPCs fight everyone, but a child wins.** They notice others within 9 m,
  react after 0.4 to 0.8 s, chase at 80% of full speed (a child at full stick gets away),
  swing every 0.9 to 1.6 s with an aim error that misses about a quarter of the time, back off
  after 30% of swings, may run when at 35 hp or less, and leave someone be a quarter of the
  times they notice them. Wandering, they head for where someone is 35% of the time (everyone
  sees the map), so a player who stands still still meets opponents.
- **2026-12-14: Coins: 40 lying in the forest (one per ~360 square metres), 24 in the smaller
  worlds, worth 1 each; one missing coin comes back every 1.5 s**, always where a character can
  stand. The measured bot picks up about 13 coins a minute.
- **2026-12-14: The nature world is a 120 x 120 m forest:** 9 clearings (the centre one and 8
  more; their centres are spawn points), about 24 dense clumps of broadleaf trees and pines,
  scattered lone trees, bushes and rocks, about 210 obstacles. Obstacles keep 1.2 m apart and
  from the edge, wider than a character, so every free spot is reachable (a flood-fill test
  proves it). Obstacles carry a `look` ('tree', 'pine', 'bush', 'rock'; 'coral'/'wreck' and
  'post'/'building' in the other worlds) for the renderer. NPCs start 15 m or more from the
  centre: a calm first few seconds.
- **2026-12-14: No health regeneration for now.** The numbers above already give minutes per
  game; regeneration is a lever if Arielle finds it too hard.
- **2026-12-14: Badges replace the ground rings.** Every character has a name badge over its
  head: a player's has a face in a yellow-ringed circle (the selfie for the player on this
  device, a drawn face for everyone else, since selfies never leave the device), a computer
  character's has a robot in a purple circle. The rings are gone.
- **2026-12-14: Trees never hide the player: the camera sees through them.** Obstacle pixels
  between the camera and the player dissolve in a dithered oval around the player, instead of
  pulling the camera in, which jitters in a dense forest. No transparency sorting, no raycasts.
  Other characters dissolve the same way, and their badges fade out when they come within
  about 4 m of the camera, so a fight in front of the camera never hides the player.
- **2026-12-14: Render draws each obstacle from its sim `look`** ('tree' becomes a round or a
  fruit tree, 'rock' a boulder or a flat rock, and so on), with the variant picked from size
  and position, so a forest does not look copy-pasted (`src/render/obstacleLooks.ts`).
- **2026-12-14: Characters use toon shading** (three light steps), so faces stay bright on the
  shaded side.
- **2026-12-14: `gallery.html` ships with the site but no link points to it.** It shows every
  outfit, the worlds and the effects for review and for screenshot tests, with a drawn
  placeholder selfie (never a real face).

- **2026-12-14: Phase 2 weapons, weakest to strongest: sword, hammer, bow, magic wand, rifle,
  bazooka** (tiers 1 to 6, in that order in the table and the shop). The hammer is a slow,
  heavy melee weapon; the bow, wand, rifle and bazooka shoot; the bazooka hurts everyone near
  where it lands. Every number but the sword's is a placeholder until the sim agent balances
  them.
- **2026-12-14: Ten more outfits, sold in the shop:** people princess, pirate, ninja,
  astronaut, superhero; animals bunny, panda, fox, penguin, lion (20-60 coins for now). The 7
  original outfits stay free. Until the new ones have models, NPCs wear only free outfits.
- **2026-12-14: Buying and switching weapons go through the Intent** (`buy`, `equip`), and
  step() checks the price and ownership, like every other action, so a server can own
  purchases and a peer cannot buy what it cannot pay for.
- **2026-12-14: Buying an outfit wears it at once and adds it to `ownedOutfits`.** The app
  keeps owned outfits across a game over (as decided above for bought outfits).
- **2026-12-14: Teleport stays with the player once found, with a cooldown between jumps
  (`teleportCooldownTicks`), until game over.** To be confirmed with Arielle.
- **2026-12-14: Each character on screen is one skinned mesh.** Its bones are the old pivots
  (legs, torso, head, arms, weapon, tail, wings) and every vertex belongs to one bone, so the
  parts still move rigidly; a character now costs one draw call (and one in the shadow pass)
  instead of about eight of each, and the held weapon is part of it. Cached per outfit and
  weapon; an outfit or weapon change rebuilds the view with a pop.
- **2026-12-14: Picture quality follows the device (src/render/quality.ts).** Five levels,
  from 2x pixels with 2048 shadows down to 0.85x, no shadows, a quarter of the decoration
  and a 40 m draw distance hidden by fog. The game starts at level 1 and measures the time
  between frames actually drawn: 2.5 s of over-budget time (frames over 22 ms) steps down a
  level; 12 s of fast frames (under 18 ms) steps up; an upgrade that fails twice is not tried
  again. Two frames over 400 ms in a row (software WebGL) go straight to the lowest level.
  The gallery fixes level 0 (`&quality=` to change it).
- **2026-12-14: How weapons are held and used.** Swords, hammers and wands are built along
  the arm (out of the fist); the bow, blaster and bazooka are built as held and turned back by
  the arm's rest pose, so they sit as modelled. Each kind has its own attack animation
  (slash, overhead smash, zap, bow draw, blaster kick, bazooka push), always finished within
  the weapon's cooldown. Shots are drawn per weapon (arrow, spinning magic star with
  sparkles, blaster streak, rocket with smoke); melee weapons never fire.
- **2026-12-14: Explosions are clouds and stars, never fire.** Cream and white puffs, yellow
  stars and a ring on the ground as wide as the splash radius, so a child sees who was in it.
- **2026-12-14: Under the sea and the abandoned city.** The render picks models by look and
  world (a rock under the sea wears coral; a city post is a street sign); long models (ship,
  car, wall) turn to lie along the longer side of their box; buildings, cars, barrels and
  corals take a colour per instance on their painted parts only. City streets are straight,
  with pavements and kerbs round every building; worlds without a sea are ringed by a reef or
  road barriers, so the edge is visible. Fish, bubbles, light beams and drifting leaves are
  background only, thinned at low quality.
