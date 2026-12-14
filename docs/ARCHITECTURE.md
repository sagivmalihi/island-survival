# Architecture

## Stack, and why

TypeScript (strict, plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`), Vite,
three.js, plain DOM modules for screens (no UI framework), Vitest, ESLint (flat config,
typescript-eslint strict type-checked) and Playwright. Node 22, npm.

Why: the game is mostly built by coding agents working in parallel, and each of them has to be
able to _prove_ its work without a human looking: through types, lint, deterministic simulation
tests and a headless browser run that saves screenshots. The output is static files, so hosting
stays the same as the previous game (`sagivmalihi/arielle-dressup`): GitHub Pages on a
`magicvessel.com` subdomain.

TypeScript is pinned to 6.0.x because typescript-eslint does not support 7.x yet.

## Layers

```
            +---------------------------------------------------+
            |                      src/app                      |
            |  screen state machine, fixed-step loop, storage,  |
            |  debug handle, wiring. The only layer that sees   |
            |  every other layer.                               |
            +----+-------------+--------------+-------------+---+
                 |             |              |             |
                 v             v              v             v
          +-----------+ +-------------+ +-----------+ +-----------+
          | src/input | | src/render  | |  src/ui   | |           |
          | devices   | | three.js,   | | DOM       | |           |
          | -> Intent | | reads state | | screens,  | |           |
          |           | |             | | HUD, RTL  | |           |
          +-----+-----+ +------+------+ +-----+-----+ |           |
            import type        |              |       |           |
                 |             v              v       |           |
                 +-------> +------------------------------------+ |
                           |              src/sim               |<+
                           |  GameState, Intent, createGame,    |
                           |  step, rng, data tables, serialize |
                           |  src/sim/ai: NPC brains            |
                           +------------------------------------+
```

| Layer                            | May import                                | Must not                                                                                      |
| -------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| `src/sim` (incl. `ai/`, `data/`) | other `src/sim` files                     | anything else: no npm packages, no DOM, `Math.random`, `Date`, `performance`, timers, classes |
| `src/input`                      | `src/input`; `import type` from `src/sim` | value imports from sim, render, ui, app, three                                                |
| `src/render`                     | `src/render`, `src/sim`, `three`          | ui, input, app                                                                                |
| `src/ui`                         | `src/ui`, `src/sim`                       | three, render, input, app                                                                     |
| `src/app`                        | every layer                               | npm packages directly (three belongs to render)                                               |

Every file under `src/` must live in one of these five folders.

How it is enforced (all part of `npm run check`):

1. `tsconfig.sim.json` compiles `src/sim` with `lib: ["ES2022"]` and `types: []`: any DOM use
   in the sim fails `npm run typecheck`.
2. `eslint-plugin-boundaries` (`boundaries/dependencies`, `no-unknown-files`,
   `no-unknown-dependencies`) enforces the table above, with a message per layer that says what
   to do instead.
3. In `src/sim`, `no-restricted-globals` / `no-restricted-properties` / `no-restricted-syntax`
   ban `Math.random`, `Date`, `performance`, `setTimeout`, `setInterval`,
   `requestAnimationFrame`, `window`, `document`, `navigator`, `localStorage`, `globalThis`,
   `crypto` and classes, each with a message pointing at the replacement.
4. `serialize()` assigns `GameState` to a `Json` type, so a Map, class, function or `undefined`
   field in the state fails typecheck.
5. `tests/guards/` lints and compiles the files in `guard-fixtures/` (one small file per rule,
   `bad-*.ts` must be reported by exactly the expected rule, `ok-*.ts` must be clean), so a rule
   that stops firing fails `npm test`.

## The core contract (src/sim)

Read `src/sim/types.ts`; it is documented line by line. In short:

- `Intent = { moveX, moveZ, attack, teleportTo, equip, buy }`: what one character wants this tick.
  `moveX/moveZ` is a **world-space** vector of length 0..1. Input converts camera-relative stick
  directions to world space before the sim sees them. `step()` sanitizes every Intent (NaN -> 0,
  length clamped to 1).
- `GameState`: one plain JSON object: `tick`, `rng`, `nextEntityId`, `world` (id, bounds,
  obstacles), `characters`, `pickups`, `projectiles`. Fields for later features (hp, lives,
  coins, knock-outs, weapons, inventory, teleport, respawn) already exist, so features fill in
  rules rather than reshape state.
- `createGame({ seed, worldId, players, npcCount })`: same config in, same state out.
- `step(state, intents) => GameEvent[]`: advances exactly one tick of `TICK_DT` (1/30 s).
  **It mutates `state` in place.** Characters with no entry in `intents` are driven by the AI
  (`src/sim/ai`), human or not. All intents are decided before any is applied. It returns the
  tick's events (`attack`, `hit`, `knockout`, `coin`, `pickup`, `teleport`, `respawn`,
  `gameOver`) for render, sound and UI; the sim never reads events back.
- `serialize` / `deserialize` / `cloneState`: JSON round trip, used for saves, snapshots and the
  debug handle.
- Data tables in `src/sim/data/`: `WEAPONS` (melee vs projectile, damage, range, cooldown,
  price), `OUTFITS` (Hebrew name, human/animal, price; purely cosmetic), `WORLDS` (generation
  numbers), `NPC_NAMES`.

What step() does today (Phase 0): movement, facing, collision with world bounds and obstacles,
weapon cooldown and an `attack` event. Not yet: hits, damage, knock-outs, coins, pickups,
projectiles, teleport, respawn, game over, character-to-character collision.

## Phase 2 contract

Landed before the Phase 2 agents (sim rules, rendering, UI) start, so none of them reshapes a
shared type under the others. Ids, types and fields only: every new rule, model and screen is
still to be built. `SCHEMA_VERSION` is 3.

- **Weapons** (`WEAPONS`, table order = ascending tier = shop order): `sword` (1, melee),
  `hammer` (2, melee, slow and heavy), `bow` (3), `wand` (4, a magic wand: quick, weak-ish),
  `rifle` (5, fast), `bazooka` (6, slow, `splashRadius > 0`); the last four are `projectile`.
  Numbers other than the sword's are placeholders. No world pickups yet, so nobody holds them.
- **Outfits** (`OUTFITS`): the 7 free ones (price 0, `FREE_OUTFIT_IDS`) plus 10 sold in the
  shop (20-60 coins, placeholders): people `princess`, `pirate`, `ninja`, `astronaut`,
  `superhero`; animals `bunny`, `panda`, `fox`, `penguin`, `lion`.
- **Obstacle looks:** `CircleLook` adds `seaweed`, `barrel`, `lamp` (to tree, pine, bush,
  coral, post); `BoxLook` adds `car`, `crate`, `ruinWall` (to rock, wreck, building). No world
  generates the new ones yet.
- **Intent** gains `equip: WeaponId | null` (switch to an owned weapon this tick) and
  `buy: ShopItem | null`, with
  `ShopItem = { kind: 'life' } | { kind: 'weapon'; weaponId } | { kind: 'outfit'; outfitId }`.
  `sanitizeIntent` turns unknown ids into null; `step()` ignores both fields (and `teleportTo`)
  for now (`TODO(Phase 2, sim agent ...)` in `step.ts` and `combat.ts`).
- **Character** gains `ownedOutfits: OutfitId[]` (always contains `outfitId`, no duplicates;
  an NPC owns just what it wears) and `teleportCooldownTicks` (0 = ready). **PlayerSetup**
  gains `ownedOutfits`; `createGame` adds the worn outfit if missing and drops duplicates. The
  app passes the free outfits for now.
- **GameEvent** gains `purchase { characterId, item, cost }`, `equip { characterId, weaponId }`,
  `explosion { position, radius, weaponId }` and
  `projectileHit { position, weaponId, targetId: CharacterId | null }`. Render and the HUD
  handle them as no-ops for now.
- `tests/sim/invariants.ts` checks the new fields; `tests/sim/phase2Contract.test.ts` pins the
  ids and shapes.

Every stand-in is marked `PHASE2-PLACEHOLDER` (`grep -rn PHASE2-PLACEHOLDER src e2e`): new
outfits drawn as a tinted free outfit (`OUTFIT_LOOKS`) and a free outfit's card
(`OUTFIT_ART`), new looks drawn with existing obstacle models (`obstacleLooks.ts`), weapon
models by attack kind (`buildWeapon`), no-op event cases (`render/index.ts`, `hudFormat.ts`),
the outfit screen, gallery and gallery e2e showing only the free outfits, NPCs wearing only
free outfits (`create.ts`, `population.ts`), and the app passing the free outfits as owned
(`playSession.ts`).

## Determinism rules

- Same seed + same intents => identical state, tick for tick (tested over 900 ticks, and a
  deserialized copy keeps matching the original).
- Randomness only via `random(state)`, `randomRange`, `randomInt`, `randomPick` from
  `src/sim/rng.ts`; the RNG state is `state.rng`.
- Time only via `state.tick`. Durations are counted in ticks (`cooldownTicks`, `respawnTicks`).
- Iterate arrays in order; never iterate object keys whose order could differ.
- Determinism is exact within one JavaScript engine. `Math.sin`/`Math.cos`/`Math.atan2` may
  differ in the last bit between engines (e.g. Safari vs Chrome), so do not plan on lockstep
  multiplayer across browsers; the plan below does not need it.

## The frame loop and rendering

`src/app/playSession.ts` runs a fixed-step accumulator (`src/app/fixedStep.ts`): every
animation frame it runs as many 30 Hz ticks as wall time requires (up to 15 per frame, so slow
devices keep real-time speed), then draws once. Before each tick it calls
`renderer.captureBeforeTick(state)`; `renderer.draw(state, alpha)` interpolates characters
between the captured and current positions, so motion is smooth at 60-120 Hz. The camera yaw
lives in render (it is per-device, not game state) and input reads it to make the stick
camera-relative.

## Multiplayer, later

The sim is already shaped for it:

1. A host (a small Node server, or one peer) owns `GameState` and calls `step()` at 30 Hz.
2. Each client sends its local player's `Intent` every tick (the same object `src/input`
   produces today). The host keeps the latest one per player and repeats it if a packet is
   late, so a lagging human is not handed to the AI for a tick.
3. The host sends snapshots (`serialize`) or deltas plus events to clients. Clients render
   snapshots with the same interpolation path used today, optionally predicting their own
   character by running `step()` locally.
4. Before trusting data from the network, `deserialize` needs a full validator (today it checks
   only the top level).
5. The selfie is not sent anywhere by default; sharing it is Sagiv's decision.

Because `src/sim` has no DOM and no npm dependencies, the server can import it as is.

## How to add...

**A weapon.** Add an entry to `WEAPONS` in `src/sim/data/weapons.ts` (melee: damage, range,
arc; projectile: damage, range, speed, splashRadius; plus cooldownTicks and price). Rules in
`step()` read the table. Today every character is drawn with a sword; when weapons get their
own models, key that look-up by `Record<WeaponId, …>` so typecheck catches a missing one. Add
a sim test if the weapon needs special rules.

**An outfit.** Add an entry to `OUTFITS` in `src/sim/data/outfits.ts`.
`src/render/characterModels.ts` has `OUTFIT_LOOKS: Record<OutfitId, …>` (the 3D model) and
`src/ui/art.ts` has `OUTFIT_ART` (the picker card), so typecheck fails until the outfit has a
model and a drawing. Look at it front and back in `gallery.html?scene=closeup&outfit=<id>`.
Outfits never change rules.

**A world.** Add an entry to `WORLDS` in `src/sim/data/worlds.ts` (size and obstacle numbers),
a look in `LOOKS` in `src/render/worldView.ts`, a card drawing in `WORLD_ART` (`src/ui/art.ts`),
map colours in `PALETTES` (`src/ui/minimap.ts`) and a line in `WORLD_OPEN`
(`src/ui/worldScreen.ts`); typecheck enforces all four. Set `WORLD_OPEN[id] = true` to let
players pick it; until then `?world=<id>` opens its card for testing. Look at it without
playing in `gallery.html?scene=world&world=<id>`. A new obstacle `look` needs a model in
`src/render/obstacleLooks.ts` (also a typed `Record`).

**A screen.** Build it in `src/ui` as a function returning `{ element, dispose }`, with its text
in `src/ui/strings.ts`. Add its name and exits to `src/app/screens.ts` (the transition table
rejects illegal jumps), a `show…()` in `src/app/app.ts`, and a screenshot step in `e2e/`.

**A sim rule.** Write it in `src/sim` as a function over plain data, called from `step()`. Add
tests in `tests/sim/` that build a state with `createGame`, adjust it (it is plain data), step
it and check the result. Emit a `GameEvent` if render or UI should react.

## Debug handle

`window.__island` (installed by `src/app/debugHandle.ts`, shipped in production on purpose):

- `screen()`: `'home' | 'selfie' | 'outfit' | 'world' | 'play' | 'gameOver' | 'error'`.
- `getState()`: a deep copy of the current `GameState`, or `null` when no game is running.
- `paused()`: true while the pause dialog is open.

URL options: `?seed=123` (reproducible game), `?world=nature|underwater|city` (opens that card
in the world picker even if it is still locked).

## Screens and the player's data

`src/app/screens.ts` is the screen machine: home -> selfie -> outfit -> world -> play ->
gameOver -> home, with `back` from each setup screen and `home` from a game (pause, then leave).
`src/app/app.ts` owns the profile (name, selfie, outfit), stored on this device only by
`src/app/storage.ts` (localStorage, every call guarded). A game over or leaving a game drops the
`GameState`; the next game starts from `createGame()`, so coins, knock-outs and weapons reset
while the profile stays.

The selfie (`profile.selfie`, a 256x256 JPEG data URL, or null for the drawn default face
`DEFAULT_FACE_URL` from `src/ui`) never leaves the device: `index.html` has a
Content-Security-Policy that blocks connections to other origins, and `e2e/smoke.spec.ts` fails on
any request that is not a same-origin GET of a static file.

The play HUD (`src/ui/playScreen.ts`) is DOM over the canvas and never takes the joystick's or
attack button's touches. The corner map (`src/ui/minimap.ts`) draws the whole `world.bounds`,
north-up; `src/ui/mapMath.ts` has the pure `worldToMap` / `mapToWorld`, and
`playScreen.minimap.clientToWorld(clientX, clientY)` turns a tap on the map into a world point
(or null outside the playable area), ready for teleport.
