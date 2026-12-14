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
