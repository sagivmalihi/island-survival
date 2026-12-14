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
- **2026-12-14: Badges replace the ground rings.** Every character has a name badge over its
  head: a player's has a face in a yellow-ringed circle (the selfie for the player on this
  device, a drawn face for everyone else, since selfies never leave the device), a computer
  character's has a robot in a purple circle. The rings are gone.
- **2026-12-14: Trees never hide the player: the camera sees through them.** Obstacle pixels
  between the camera and the player dissolve in a dithered oval around the player, instead of
  pulling the camera in, which jitters in a dense forest. No transparency sorting, no raycasts.
- **2026-12-14: Render picks each obstacle's model from its kind and size** (tall circle: tree,
  low circle: bush or rock, box: building). If the sim later adds a `look` field, render uses it
  first (`obstacleLook` in `src/render/obstacleLooks.ts`).
- **2026-12-14: Characters use toon shading** (three light steps), so faces stay bright on the
  shaded side.
- **2026-12-14: `gallery.html` ships with the site but no link points to it.** It shows every
  outfit, the worlds and the effects for review and for screenshot tests, with a drawn
  placeholder selfie (never a real face).
