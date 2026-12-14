/**
 * Browser smoke test of the whole flow, against the production build, on an emulated iPad in
 * landscape with touch. Screenshots of every step go to e2e/screenshots/ (git-ignored):
 * LOOK at them before calling UI work done.
 */
import { expect, test } from '@playwright/test';
import type { CDPSession, Page } from '@playwright/test';
import type { Character, GameState } from '../src/sim/types';
import { STRINGS } from '../src/ui/strings';

const SHOTS = 'e2e/screenshots';

type IslandHandle = { getState(): GameState | null; screen(): string };

/** Collects console errors and uncaught exceptions; the test fails if any appear. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  return errors;
}

async function screen(page: Page): Promise<string> {
  return page.evaluate(() => (window as unknown as { __island: IslandHandle }).__island.screen());
}

async function gameState(page: Page): Promise<GameState> {
  const state = await page.evaluate(() =>
    (window as unknown as { __island: IslandHandle }).__island.getState(),
  );
  if (state === null) throw new Error('no game running');
  return state;
}

async function player(page: Page): Promise<Character> {
  const p = (await gameState(page)).characters.find((c) => c.kind === 'player');
  if (p === undefined) throw new Error('no player character');
  return p;
}

function distance(a: Character, b: Character): number {
  return Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
}

/** Number of distinct (coarse) colours in the canvas, read from a real screenshot. */
async function canvasColourCount(page: Page): Promise<number> {
  const png = await page.getByTestId('game-canvas').screenshot();
  return page.evaluate(async (b64) => {
    const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('no 2d context');
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
    const colours = new Set<number>();
    for (let i = 0; i + 2 < data.length; i += 4 * 101) {
      const r = (data[i] ?? 0) >> 4;
      const g = (data[i + 1] ?? 0) >> 4;
      const b = (data[i + 2] ?? 0) >> 4;
      colours.add((r << 8) | (g << 4) | b);
    }
    return colours.size;
  }, png.toString('base64'));
}

type TouchPoint = { id: number; x: number; y: number };

/**
 * Real touch events through the DevTools protocol; Chromium turns them into pointer events.
 * touchStart/touchMove list every finger that is down; touchEnd lists the fingers that lift.
 */
async function touch(
  cdp: CDPSession,
  type: 'touchStart' | 'touchMove' | 'touchEnd',
  points: TouchPoint[],
): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ id: p.id, x: p.x, y: p.y, radiusX: 10, radiusY: 10, force: 1 })),
  });
}

async function centreOf(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(selector).boundingBox();
  if (box === null) throw new Error(`${selector} is not visible`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('home -> play, move with touch joystick and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?seed=7');

  // Home screen, Hebrew, right-to-left.
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  await expect(page.getByRole('heading', { name: STRINGS.gameTitle })).toBeVisible();
  expect(await screen(page)).toBe('home');
  const noScroll = await page.evaluate(
    () =>
      document.documentElement.scrollHeight <= window.innerHeight &&
      document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(noScroll).toBe(true);
  await page.screenshot({ path: `${SHOTS}/01-home.png` });

  // Start without a name: a friendly hint, still on home.
  await page.getByTestId('start-button').tap();
  await expect(page.getByTestId('name-hint')).toBeVisible();
  expect(await screen(page)).toBe('home');

  await page.getByTestId('name-input').fill('בודקת');
  await page.screenshot({ path: `${SHOTS}/02-home-name.png` });
  await page.getByTestId('start-button').tap();

  // Play: the 3D view renders something real (not one flat colour).
  await expect.poll(() => screen(page)).toBe('play');
  await expect(page.getByTestId('hud-name')).toHaveText('בודקת');
  await expect.poll(() => canvasColourCount(page), { timeout: 30_000 }).toBeGreaterThan(12);
  const start = await gameState(page);
  expect(start.characters.filter((c) => c.kind === 'npc').length).toBeGreaterThanOrEqual(2);
  await page.screenshot({ path: `${SHOTS}/03-play.png` });

  // Touch joystick: push up = walk away from the camera (forward).
  const cdp = await page.context().newCDPSession(page);
  const p0 = await player(page);
  const stick = await centreOf(page, '.joystick-base');
  await touch(cdp, 'touchStart', [{ id: 1, ...stick }]);
  for (let dy = 10; dy <= 70; dy += 10) {
    await touch(cdp, 'touchMove', [{ id: 1, x: stick.x, y: stick.y - dy }]);
  }
  await expect.poll(async () => distance(await player(page), p0), { timeout: 30_000 }).toBeGreaterThan(2);
  await page.screenshot({ path: `${SHOTS}/04-joystick.png` });
  const p1 = await player(page);
  const forward =
    (p1.position.x - p0.position.x) * Math.sin(p0.facing) +
    (p1.position.z - p0.position.z) * Math.cos(p0.facing);
  expect(forward).toBeGreaterThan(1.5);

  // Second finger on the attack button while the first keeps the stick pushed.
  const attack = await centreOf(page, '[data-testid="attack"]');
  const moved = { id: 1, x: stick.x, y: stick.y - 70 };
  await touch(cdp, 'touchStart', [moved, { id: 2, ...attack }]);
  await expect.poll(async () => (await player(page)).cooldownTicks, { timeout: 10_000 }).toBeGreaterThan(0);
  await page.screenshot({ path: `${SHOTS}/05-attack.png` });
  await touch(cdp, 'touchEnd', [{ id: 2, ...attack }]);
  // The stick still works after the second finger lifts.
  const p2 = await player(page);
  await expect.poll(async () => distance(await player(page), p2), { timeout: 30_000 }).toBeGreaterThan(0.5);
  await touch(cdp, 'touchEnd', [moved]);

  // Once released, the player stops.
  await page.waitForTimeout(300);
  const stopped = await player(page);
  await page.waitForTimeout(500);
  expect(distance(await player(page), stopped)).toBeLessThan(0.01);

  // Keyboard (matched by physical key code, so it also works on a Hebrew layout).
  // S walks back along the path the stick just cleared, ArrowUp walks it forward again, so
  // no obstacle can get in the way whatever the seed.
  const k0 = await player(page);
  await page.keyboard.down('KeyS');
  await expect.poll(async () => distance(await player(page), k0), { timeout: 30_000 }).toBeGreaterThan(1.5);
  await page.keyboard.up('KeyS');
  const k1 = await player(page);
  const back =
    (k1.position.x - k0.position.x) * Math.sin(p0.facing) +
    (k1.position.z - k0.position.z) * Math.cos(p0.facing);
  expect(back).toBeLessThan(-1);
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => distance(await player(page), k1), { timeout: 30_000 }).toBeGreaterThan(1);
  await page.keyboard.up('ArrowUp');
  await page.screenshot({ path: `${SHOTS}/06-keyboard.png` });

  // NPCs wander through the same Intent path.
  const end = await gameState(page);
  const npcMoved = end.characters.filter((c) => {
    const before = start.characters.find((s) => s.id === c.id);
    return c.kind === 'npc' && before !== undefined && distance(c, before) > 0.5;
  });
  expect(npcMoved.length).toBeGreaterThanOrEqual(1);
  expect(end.tick).toBeGreaterThan(start.tick);

  expect(errors).toEqual([]);
});

test('shows a Hebrew message instead of a blank page when WebGL is missing', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    type GetContext = (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => unknown;
    const proto = HTMLCanvasElement.prototype as unknown as { getContext: GetContext };
    const original = proto.getContext;
    proto.getContext = function (type, ...rest) {
      if (type.startsWith('webgl')) return null;
      return original.call(this, type, ...rest);
    };
  });
  await page.goto('/');
  await page.getByTestId('name-input').fill('בודקת');
  await page.getByTestId('start-button').tap();
  await expect.poll(() => screen(page)).toBe('error');
  await expect(page.getByRole('heading', { name: STRINGS.errors.noWebglTitle })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/07-no-webgl.png` });
  await page.getByTestId('home-button').tap();
  await expect.poll(() => screen(page)).toBe('home');
  expect(errors).toEqual([]);
});
