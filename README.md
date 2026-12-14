# לשרוד באי (Island Survival)

A 3D survival game in Hebrew for the browser, designed by Arielle (8) and her dad. Pick a name,
land on an island, and survive. Made for an iPad in landscape first.

See [BRIEF.md](BRIEF.md) for what the game is, and
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how it is built.

## Run it

Needs Node 22.

```sh
npm install
npm run dev        # http://localhost:5173
```

## Check it

```sh
npm run check      # typecheck, lint, unit + guard tests, build, browser smoke test
```

The browser test (`npm run e2e`) runs headless Chromium as an iPad in landscape and saves
screenshots of each step to `e2e/screenshots/`. If Chromium for Playwright is missing, run
`npx playwright install chromium`.

## Deploy

A push to `main` runs every check, and only if they all pass publishes `dist/` to GitHub Pages
at island.magicvessel.com (the `deploy` job in `.github/workflows/ci.yml`).
