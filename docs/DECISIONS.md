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

- **2026-12-14: The shop and the big map pause the game, like the pause dialog.** One player
  can browse without being hit. Multiplayer will not pause: there the shop and the map open
  over a running game.
- **2026-12-14: A purchase made while paused is sent on exactly one tick, with no movement or
  attack**, and the shop waits for that tick's `purchase` event. The UI never assumes success:
  without the event it says "this did not work, try again" and nothing changes.
- **2026-12-14: Prices reach the UI through one adapter, `src/app/shopPrices.ts`.** The life
  price is 30 there until the sim exports its own constant.
- **2026-12-14: A life is sold only below 3 hearts.** At 3 the card says so and cannot be
  bought.
- **2026-12-14: The weapon bar sits beside the attack button, weakest weapon nearest to it, and
  shows only owned weapons; it is hidden while the sword is the only one.** Laptop keys 1-6
  pick the weapon of that tier (as numbered on the bar), Q and E step back and forward, M opens
  or closes the map, Escape closes the open dialog.
- **2026-12-14: The corner map is the teleport button.** With the teleport it glows and wears a
  portal badge; a tap opens the big map, and a tap on the big map jumps there. While it
  recharges, or while the player is knocked out, a tap shakes the corner map and shows the
  seconds left. Without the teleport, the map opens just to look. The hint "tap the map"
  comes with every teleport found, which is once per game since it is kept.
- **2026-12-14: All three worlds are open in the world picker.** The lock mechanism stays in
  the code, unused.
- **2026-12-14: Locked outfits can be previewed on the outfit screen** (the 3D figure and a
  note that they are bought in the shop during the game), but not chosen.
- **2026-12-14: Bought outfits are saved on the device** (`island-survival:bought-outfits`,
  next to the profile), and an outfit bought during a game becomes the chosen outfit.

- **2026-12-14: Phase 2 weapon numbers (sim balance pass; supersedes the placeholders).**
  Damage / time between attacks / reach: sword 25 / 0.5 s / 1.8 m, 120-degree arc (unchanged);
  hammer 35 / 0.73 s / 2.1 m, 100-degree arc; bow 25 / 0.7 s / 16 m, arrows at 20 m/s; wand
  17 / 0.3 s / 12 m, sparks at 16 m/s; rifle 34 / 0.6 s / 24 m, bullets at 40 m/s; bazooka 50 /
  1.2 s / 20 m, rockets at 14 m/s, 3 m blast. Best time to knock someone out (every hit lands):
  1.5, 1.5, 2.1, 1.5, 1.2, 1.2 s. Why: each feels different (a slow heavy push, dodgeable
  arrows, a spray of weak sparks, a far fast rifle, a slow rocket for groups); higher tiers win
  mostly by reach and safety, not by speed, and nothing knocks out in under 1.2 s, so whoever is
  hit always has time to run, teleport or hit back.
- **2026-12-14: Shots fly straight** and hit the first other living character in their path;
  obstacles and the world's edge stop them; at the end of their range they vanish (no
  `projectileHit`). A rocket bursts where it hits, or at the end of its range. A knocked-out
  shooter's shots in flight still land and still credit it.
- **2026-12-14: No self-damage.** A rocket never hurts its own shooter; spawn protection
  shields from blasts as from swords. Blast damage falls off linearly from full at the centre to
  40% at 3 m (a direct hit always does full damage); walls do not shield from a blast (simpler,
  and a child would not expect it).
- **2026-12-14: Aim assist, the same for everyone:** a shot goes towards the best-placed
  opponent within range, within 35 degrees either side of facing and in clear view, leading a
  moving target by half its travel; otherwise straight ahead. Why: a child on a touch screen
  cannot aim precisely; NPCs get their imperfect aim from their brain, not from the rule.
- **2026-12-14: Knock-back grows with damage:** 0.8 m for 25 damage (as Phase 1), at most
  1.6 m, so the hammer (1.1 m) and the bazooka (1.6 m) push hardest.
- **2026-12-14: Weapons lying around:** 3 in each world, one more every 40 s while fewer; never
  the sword; odds hammer 35%, bow 30%, wand 17%, rifle 12%, bazooka 6%. One teleport lies
  around, back 60 s after it is taken. Something a character cannot use (a weapon it owns, a
  second teleport) stays on the ground for others.
- **2026-12-14: Computer characters get better weapons as a game goes on.** A newcomer carries
  a better weapon (besides the sword) with a chance of 15% at the start, plus 6 points a minute,
  at most 60% (from minute 8); the wand fades in over minutes 1-3, the rifle 3-5, the bazooka
  5-7. Expected newcomer mix (sword/hammer/bow/wand/rifle/bazooka): minute 0 86/10/4/0/0/0%,
  minute 4 61/15/13/8/3/0%, minute 8 on 40/21/18/11/7/4%. It depends only on the tick, so it is
  deterministic. Measured over 72 fifteen-minute games: 21% of newcomers armed in minutes 0-2,
  45% in minutes 4-6, about 60% from minute 8; the first bazookas in minutes 4-6.
- **2026-12-14: NPCs wear any of the 17 outfits** (supersedes "NPCs wear only free outfits").
- **2026-12-14: Switching weapons (`Intent.equip`)** to any owned weapon is instant, with the
  `equip` event; the new weapon is ready 0.2 s later (`EQUIP_DELAY_TICKS`), and a switch never
  shortens a cooldown already running (no faster bazooka by switching back and forth).
- **2026-12-14: Teleport rules:** 8 s between jumps (`TELEPORT_COOLDOWN_TICKS`); a point
  outside the map is pulled inside; a point on an obstacle moves to the nearest free spot;
  arriving ends any knock-back. NPCs never teleport, switch weapons or shop. Buying, switching
  and teleporting work during hit-stun (a tap is never lost to a hit), not while knocked out.
- **2026-12-14: Shop prices:** a life 40 coins (only with fewer than 3 lives), hammer 15, bow
  30, wand 45, rifle 70, bazooka 100; outfits unchanged at 20-60 (390 for all ten, a
  collection over several games). The sword is never sold. Measured with a bot that always
  fights and saves up (8 seeds per world, 15 minutes): it earns 5-27 coins a minute (median
  about 12; less in the city, where it fights more), buys its first item after a median of
  0.6 min in the forest and the reef and 1.6 min in the city (at most 8.6 min), and bought the
  bazooka after 5-14 minutes when no fight had given it one first. A lost life costs about three
  minutes of coins, so buying it back is a real choice.
- **2026-12-14: NPC brain with a weapon that shoots:** it keeps 4-9 m away (backing off when
  closer), waits 1.2-2.2 s between shots (2.5-4 s with the bazooka), and aims up to 64 degrees
  off (76 with the bazooka; the aim assist corrects only within 35), so it hits about half its
  shots at someone standing still. It also notices, from up to 14 m, someone aiming a shooting
  weapon at it, so a sniper draws a reply. Measured: a human driven by the same brain is out
  after a median 1.9-2.7 min; one standing still after 3.5-5.7 min (forest 3.7, reef 5.7, city
  3.5); the always-attacking bot above (perfect aim, no reaction time) was never out in 15
  minutes in any world. A child should land between those.
- **2026-12-14: The underwater world is a reef, the city an abandoned city, both 120 m like the
  forest.** Reef: 8 sandy clearings (spawn points), a few wrecks, about 20 coral clumps, 12
  seaweed forests and lone rocks. City: 5x5 blocks with 7-9.5 m streets, a plaza at the centre
  and 3 more (spawn points), buildings (30% ruined, with broken walls), 18 cars, street lamps,
  barrels and crates. Every obstacle keeps at least 1.2 m from every other and from the edge,
  so every free spot can be reached (a flood-fill test checks it for each world).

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

- **2026-12-14: Free outfits are never sold.** Price 0 means everyone owns it (like the sword):
  the app gives every player all free outfits in `PlayerSetup`, and step() refuses
  `Intent.buy` for any price-0 outfit, owned or not, so a free outfit missing from
  `ownedOutfits` counts as owned instead of selling for 0 coins.
- **2026-12-14: Nothing lies within 3 m of a spawn point or a living character when it appears**
  (`PICKUP_SPAWN_CLEARANCE`), at the start of a game and when coins and items are topped up, so
  nobody gets a pickup for free on the first tick or on coming back.
- **2026-12-14: Losing the last life keeps the play screen up 2.5 s** (`GAME_OVER_DELAY_SECONDS`,
  counted in ticks) with "נגמרו החיים!" over the game, the sim still running and the player's
  input ignored; then the game-over card. The child sees the last poof and the empty hearts.
- **2026-12-14: A message stays up 2.5-6 s, longer for more text (a hint at least 4 s), one at a
  time;** a plain coin count never cuts short a win or a hint. Over the shop or the big map it
  sits at the bottom, clear of the title, the coins and the close button, and opening either
  clears the message on screen.
- **2026-12-15 · Native forest trial.** Sagiv approved a separate Unity project and starting on
  macOS. Keep the browser game and brief intact. The first playable build covers the forest,
  one computer opponent, the dragon and fox, two equipment choices and one map power. Testing
  on an actual landscape iPad comes last.
- **2026-12-15 · Costumes in the trial.** Start as the dragon and preview either animal at home.
  Unlock the fox for 30 coins. A costume changes the mesh on the same animated skeleton. The
  unlock and chosen look stay on this device, along with the name and sound preference. A new
  run resets combat equipment, coins, map power and knock-outs. A photo is optional, removable
  and kept in the app's local cache, outside the saved simulation.
- **2026-12-15 · Forest controls.** Small stick errors snap to straight motion. Holding the star
  with the stick at rest turns toward a close rival through the same move intent as the NPC.
  The two bodies stay apart, a solid tree or rail blocks a hit and the camera can fade a tree
  between the player and the lens. Every character follows the same rules.
- **2026-12-15 · Native timing.** Keep the 30 Hz simulation independent of drawing. Target 60 fps,
  dropping to 30 for the rest of a run after two consecutive four-second windows below 46 fps.
  A new run retries 60. Revisit the thresholds after measuring on the target iPad.
- **2026-12-15 · Native screen edges.** Let the forest and background shading fill the screen.
  Keep controls inside the safe area. Recheck the insets when turning the tablet even if its
  pixel dimensions stay the same. An active camera preview closes on focus loss. A system
  permission prompt can take focus before the preview starts.
- **2026-12-16 · Running and jumping in the native forest.** Hold Shift or drag the stick to the
  rim to run at 7.2 m/s. The inner range still reaches 4.5 m/s. Space or the blue arrow jumps,
  and F, left click or the star attacks. Both costumes can steer through the same 20-tick arc,
  clear low stones and tap again in the last four ticks to jump on landing. Holding the button
  gives a single jump. Trees and bridge rails stay solid. Map teleport starts on the ground.
- **2026-12-16 · Native forest art.** Use the river study in the playable Unity forest. Reflect
  nearby water with a second camera on Mac and use three baked environments on iPad. Both paths
  use the same shore depths, foam and ripples. The denser scenery has no simulation colliders.
  The dragon and fox keep the same joints, moves and reach. The new models live in the game
  project and the original dragon study stays in the handover.
- **2026-12-16 · Native destinations.** After Start, offer the forest, the reef and the
  abandoned city. Each run uses one map, obstacle layout, music loop and set of finds.
  Restart keeps the destination. Return home to pick another. Swimming follows the reef
  floor and the jump button kicks up. All three worlds share the same movement rules.
- **2026-12-16 · Native character studio.** Ten new characters join the dragon and fox.
  Keep the original fox at 30 coins. All twelve share a rig and the same abilities. A local
  Hebrew and English vocabulary selects the body, colors, markings and 3D accessories.
  The last six distinct designs are kept as choices on this device. The app discards the
  description when the editor closes. The camera and badge stay separate from the studio.

- **2026-12-17 · Native scale and rivals.** Each circular world now has a 68 m playable
  radius, close in area to the web game's 120 m square. Keep the landmarks and movement
  speed. Add routes around them. Each run has one local player and six computer rivals.
  Reserve distinct names per world and keep them after a knock-out. Use the web weapon
  order, prices and attack stats for both players and opponents.
- **2026-12-17 · Drawn features.** Mirror one stroke on the shared rig. Save 24 samples
  of its curve, the number of tails and the jump-light choice in the local album.
  Movement of antennae and tails follows the character's pose. It has no effect on reach,
  collision, movement or damage. Preserve old designs with empty defaults.
- **2026-12-17 · Family iPad installation.** Use a direct Xcode development build. Prepare it
  locally and register the selected USB iPad only when installation starts. Keep signing
  credentials and device identifiers outside the repository and the Mac installer.
- **2026-12-18 · Treasure Maze.** Sagiv scoped a second way to play: a 10 x 10 maze of sliding
  tiles where hunters collect treasures and nobody fights. Treasures are shared: the first
  hunter to touch one takes it. It is played in 3D and third person; the tiles show only on the
  map and the landscape has no seams. Build it in the Unity app as three maze worlds (forest,
  reef, city) in the picker, next to the three deathmatch islands. Build the whole game in one
  go, with no prototype or test version first. One person plays three computer hunters that
  cannot push. Play until every treasure is found; the most treasures wins and a tie stands.
  Multiplayer is part of v1.0, so the freeze is a phase of the simulation. The rules, defaults
  and order of work are in [MAZE-SCOPE.md](MAZE-SCOPE.md).
- **2026-12-18 · Treasure Maze numbers.** Tuned with stand-in players that play whole rounds in
  `native/Tests/MazeChecks.cs`. The 101 tiles are 16 straights, 30 bends and 55 T-junctions, and
  about a third are laid to meet their neighbours: a board turned fully at random is mostly
  dead ends (17-minute rounds). The push meter fills in 10 seconds, not 15: at 15 the stand-in
  child stood waiting for a third of the round. Meters start full so the first push can be
  tried at once. Computer hunters walk at 95% of walking speed and wait 1.5 seconds after the
  maze moves; at that speed the stand-in child wins or ties about two rounds in three, and a
  round takes it about 4 minutes. Running out of planning time (shared games only) spends the
  push. In the same tick the closer hunter takes a treasure, then the lower slot.
- **2026-12-18 · Treasure Maze in 3D.** The land is a function of the board and the place, never
  of a tile: the ground and the banks are sampled on one lattice that every tile place shares,
  so borders match exactly, and a push rebuilds the moved line and its two neighbours while
  the push view covers the screen. The push view is opaque for that reason. Plants, corals and
  street furniture belong to a tile and ride with it; the walls they stand on do not. The
  camera stays behind the hunter and rides higher than on the islands (about 4 m up, looking
  down 27 degrees, a little more in the city) so the next turns show over the walls. Walls are
  2.2 m in the forest, 2.05 m in the reef and 3 m in the city. The sun stands higher than on
  the islands and across the grid, so every path keeps a lit side. Only the wall beside the
  hunter is cut away; the banks under the camera stay whole. A maze round is built fresh each
  time, behind the loading screen, and leaving a maze brings the island of that world back
  for the home screen. The five treasures are named יהלום, כתר, טבעת, גביע and פנינה. Number
  keys 4 to 6 pick a maze in the world picker and E opens the push view.
- **2026-12-18 · Treasure Maze, after the review.** The camera rides at the height of the tree
  crowns, so a tree near the line from the camera to the hunter fades whole, boughs with
  leaves, by the size of its crown; tile kelp stays under 3.3 m for the same reason. A tile that
  carries a treasure gets no awning and no tree over its middle. Each hunter starts looking
  down a path out of its corner. A treasure that falls off the board with its tile has no beam
  and no place on the map, so the play screen says "יש אוצר בחלק הנוסף. דחיפה מחזירה אותו!"
  while it waits there. The game, the view, the map, the scores and the result screen are
  given "my slot" and no longer read slot 0; the slot is 0 today because one person plays. The
  three maze cards in the picker are stills from the review run, cropped 3:2. Leaving the play
  screen forgets a tap on the push button that no step has taken yet, and a second world
  change is ignored while one is under way.
- **2026-12-20 · The push view is the map itself.** Sagiv played the mazes and asked for a map
  that moves, so the push button, the chosen arrow and the still preview are gone. A finger on
  any tile drags its row or its column, whichever way it first moves; the line follows the
  finger, the spare comes in behind it over the frame and the last tile slides out. Letting go
  from half a tile on makes the push, sooner springs back, and the slide goes on from where the
  finger left it. A tap on an arrow pushes its line at once; a finger resting on it, or the
  mouse over it, makes the line go a third of a tile and come back. The push that would undo the
  last gives a tenth of a tile and no more. The spare turns under a tap on the tile or on the
  button, and after a push the fallen tile flies to the card. Reach is light, not a second path
  colour: the hunter's marker glows and pulses run out from it at 4.4 tiles a second, 6.5 tiles
  apart, along every path in reach; from half way through a drag they run on the board as it
  will be. On the big map all paths have one colour; on the corner map, read at a glance, the
  paths in reach are also a shade lighter and the light is redrawn 15 times a second. Treasures
  in reach keep a thin gold ring. The words are "מזיזים שורה או טור" and "או לוחצים על חץ".
- **2026-12-20 · Animals on four legs.** Sagiv asked for characters that are "less
  anthropomorphic / more realistic, e.g. wolves can run on all fours". In the native game the
  nine animals (wolf, fox, cat, unicorn, panda, capybara, bunny, dragon, axolotl) are now
  animals: four legs, their own skeleton and gaits, no scarves or medals. The robot, the
  explorer and the penguin stay upright and their files are unchanged. The web game is
  unchanged. A first, naturalistic grey wolf looked small and plain beside the old cast, so the
  look is "a young animal from an animated film": real anatomy and movement, the proportions of
  a pup or a foal, the old palettes, big glossy eyes, fur as soft shapes, and the dragon's
  screen mass (`docs/native/ANIMALS-ART.md`). The unicorn is a pony, small animals are scaled
  up to the cast's size, and the axolotl is the one low animal. The wolf, fox, cat, unicorn,
  capybara and dragon trot at walking speed and gallop in a sprint. The panda ambles, the bunny
  hops and the axolotl snakes, and these three sprint with the same gait played faster. All
  swim in the reef and leap with the jump. The dragon has real wings that fold on its back,
  open in a gallop and spread in a leap. A child's saved designs keep working: hats and glasses sit on the head,
  capes and packs lie on the back, wings stand up from the back, a skirt wraps the belly and
  extra tails grow from the tail base, through socket joints that map the old upright body
  onto the new one. Studio wings take the place of the dragon's own pair. A sword or hammer swings in front of the muzzle and a bow, wand, rifle or
  bazooka rides on the withers; no animal holds anything in a paw. The picker's card of an
  animal is a close-up of its face.
