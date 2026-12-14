# לשרוד באי (Island Survival)

A 3D third-person survival game in the browser, in Hebrew (RTL), designed by Arielle (8) and
Sagiv. iPad landscape first, then laptop, then phone. Static site on GitHub Pages.

- **BRIEF.md is the spec.** Never edit it without Sagiv. If code and brief disagree, ask.
- **docs/ARCHITECTURE.md**: layers, the Intent/step contract, determinism, multiplayer plan, how
  to add a weapon / outfit / world / screen. **docs/DECISIONS.md**: calls the brief left open;
  add a dated line when you make one.

## Layers (enforced by checks, not by trust)

- `src/sim`: pure simulation. No DOM, no three.js, no `Math.random`/`Date`/`performance`/timers.
  All state is one plain JSON object (`GameState`); randomness only via `src/sim/rng.ts`; time is
  `state.tick`. `step(state, intents)` is the only way the game advances.
- `src/sim/ai`: NPC brains return the same `Intent` a human sends. Never special-case the human.
- `src/input`: devices -> `Intent`. May only `import type` from `src/sim`.
- `src/render`: three.js. Reads state, never mutates it.
- `src/ui`: DOM screens and HUD. No three.js, no render/input/app.
- `src/app`: the only layer that wires the others.

`npm run lint` and `npm run typecheck` enforce these; `tests/guards` proves the rules still fire.
If a rule blocks you, its message says what to do instead. Do not disable a rule to get past it.
Changing a rule means updating `guard-fixtures/` and `tests/guards/` and saying why in the PR.

## Commands

- `npm run check`: everything, fails fast (typecheck, lint with 0 warnings, unit + guard tests,
  build, e2e). Run it before saying you are done.
- `npm run check:fast`: the same without the browser run (about 30 s). The git pre-commit hook
  runs it; never commit with `--no-verify`. `npm run format` fixes formatting.
- `npm run dev`: local dev server. `npm test`: unit + guard tests only.
- `npm run e2e`: builds, then Playwright on an emulated iPad in landscape (touch) in headless
  Chromium with software WebGL. Screenshots land in `e2e/screenshots/` (`01-home.png`,
  `03-play.png`, ...). **Open and look at the screenshots before claiming UI or render work is
  done.** A new screen gets its own screenshot step in `e2e/`.
- Debug: `window.__island.getState()` and `.screen()`; URL `?seed=123&world=city`.

## Product rules

- Hebrew, RTL, short simple words for an 8-year-old. All interface text lives in
  `src/ui/strings.ts`; names of game content (`nameHe`) live in `src/sim/data/`.
- Cartoon knock-outs (a poof), nothing gory on screen.
- Never commit a real face. The selfie never leaves the device (local storage only); tests use
  generated images and Chromium's fake camera.
- Touch first: big targets, `touch-action: none` on game surfaces, multi-touch safe.

## Rules and what enforces them

| Rule                                                                   | Enforced by                                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Layer imports (sim / input / render / ui / app)                        | eslint `boundaries/*`, `tsconfig.sim.json` (no DOM), `tests/guards` |
| Sim is deterministic: no clock, random, timers, DOM, classes           | eslint bans in `src/sim`, `tests/guards`, determinism tests         |
| GameState is plain JSON                                                | `Json` type in `serialize()`, round-trip tests                      |
| Sim invariants hold every tick (hp, bounds, inventory...)              | `tests/sim/invariants.ts`, run by the soak test                     |
| A new union member is handled everywhere                               | `switch-exhaustiveness-check`, `Record<Id, ...>` look-ups           |
| Formatting                                                             | prettier, `format:check`                                            |
| Nothing lands red                                                      | pre-commit hook (`check:fast`), CI on push gates deploy             |
| The game works in a browser on an iPad-sized touch screen              | `e2e/smoke.spec.ts`                                                 |
| Screenshots were looked at before "done"                               | none (judgment, untested)                                           |
| Simple Hebrew for an 8-year-old; interface text in `src/ui/strings.ts` | none (judgment, untested)                                           |
| No real face in the repo; selfie stays on the device                   | none (judgment; the orchestrator reviews every diff)                |
| No API key in the repo or bundle                                       | `.gitignore` `.env*`; review                                        |

## Shipping

Work goes through pull requests. The orchestrator reviews the diff and the e2e screenshots, and
merges once CI is green; the `deploy` job then publishes `main` to GitHub Pages
(island.magicvessel.com) only after every check passed. Agents commit on their own branch and
do not push or merge.

API keys (`~/.config/island-survival/SERVICES.md`) are for build-time asset scripts only: never
in the repo, a log, or the client bundle. Generated files are committed; spend is tallied in
`docs/ASSET-COSTS.md`. No real face goes to any API.

## Review loops

If a PR ping-pongs with a reviewer (repeated fix/review rounds without converging), stop
patching. Escalate to a fresh-context strong model that reads the whole diff and the full review
history and gives a verdict. Such a PR is never auto-merged.
