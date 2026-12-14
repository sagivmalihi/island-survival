/**
 * Browser smoke test of the whole flow, against the production build, through the real UI
 * (every step a player takes is a tap, a click or a key). Screenshots of every screen go to
 * e2e/screenshots/ (git-ignored): LOOK at them before calling UI work done.
 *
 * Default device: an emulated iPad in landscape with touch. Other layouts, for extra
 * screenshot runs (screenshots land in e2e/screenshots/<device>/):
 *   E2E_DEVICE=laptop npm run e2e:run     1440x900, mouse and keyboard, no touch
 *   E2E_DEVICE=phone npm run e2e:run      844x390 phone in landscape, touch
 *
 * Privacy check: every test fails on any request other than a same-origin GET of a static
 * file, and on any request that carries a body. That is the automatic proof that the selfie
 * never leaves the device.
 */
import { crc32, deflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import type { CDPSession, Locator, Page } from '@playwright/test';
import { FREE_OUTFIT_IDS, OUTFIT_IDS, OUTFITS } from '../src/sim/data/outfits';
import { WEAPON_IDS, WEAPONS } from '../src/sim/data/weapons';
import { WORLD_IDS } from '../src/sim/data/worlds';
import type { WorldId } from '../src/sim/data/worlds';
import type { Character, GameState } from '../src/sim/types';
import { STRINGS } from '../src/ui/strings';

type Device = 'ipad' | 'laptop' | 'phone';

const DEVICES: Record<Device, { width: number; height: number; touch: boolean; shots: string }> = {
  ipad: { width: 1180, height: 820, touch: true, shots: 'e2e/screenshots' },
  laptop: { width: 1440, height: 900, touch: false, shots: 'e2e/screenshots/laptop' },
  phone: { width: 844, height: 390, touch: true, shots: 'e2e/screenshots/phone' },
};

function deviceFromEnv(): Device {
  const name = process.env.E2E_DEVICE ?? 'ipad';
  if (name === 'ipad' || name === 'laptop' || name === 'phone') return name;
  throw new Error(`E2E_DEVICE must be ipad, laptop or phone, got ${name}`);
}

const DEVICE = DEVICES[deviceFromEnv()];
const SHOTS = DEVICE.shots;

test.use({
  viewport: { width: DEVICE.width, height: DEVICE.height },
  hasTouch: DEVICE.touch,
  isMobile: DEVICE.touch,
});

type IslandHandle = { getState(): GameState | null; screen(): string; paused(): boolean };

const SELFIE_KEY = 'island-survival:selfie';

// ---------- Watchers ----------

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

/** Request kinds that are never a static file. */
const NOT_STATIC = new Set(['ping', 'eventsource', 'websocket', 'beacon', 'cspviolationreport']);

/**
 * Records every request that is not a same-origin GET of a static file, or that carries a
 * body or image data. The selfie must never leave the device: the list must stay empty.
 */
function watchNetwork(page: Page, baseURL: string | undefined): string[] {
  if (baseURL === undefined) throw new Error('baseURL is not set in playwright.config.ts');
  const origin = new URL(baseURL).origin;
  const problems: string[] = [];
  page.context().on('request', (req) => {
    const url = req.url();
    // data: and blob: URLs are read inside the page; nothing goes over the network.
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    const short = url.slice(0, 160);
    let decoded = url;
    try {
      decoded = decodeURIComponent(url);
    } catch {
      problems.push(`undecodable URL: ${short}`);
    }
    if (new URL(url).origin !== origin) problems.push(`request to another origin: ${req.method()} ${short}`);
    if (req.method() !== 'GET') problems.push(`non-GET request: ${req.method()} ${short}`);
    if (NOT_STATIC.has(req.resourceType()))
      problems.push(`not a static file (${req.resourceType()}): ${short}`);
    const body = req.postDataBuffer();
    if (body !== null && body.length > 0)
      problems.push(`request with a body (${String(body.length)} bytes): ${short}`);
    if (url.length > 2000 || /base64|data:image|\/9j\/|iVBORw0K/i.test(decoded)) {
      problems.push(`image data in a URL: ${short}`);
    }
  });
  page.on('websocket', (ws) => {
    problems.push(`websocket: ${ws.url()}`);
  });
  return problems;
}

/** Records every camera stream the page opens, so the test can check that all were stopped. */
async function recordCameraStreams(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const md = navigator.mediaDevices;
    const original = md.getUserMedia.bind(md);
    const streams: MediaStream[] = [];
    (window as unknown as { __testStreams: MediaStream[] }).__testStreams = streams;
    md.getUserMedia = async (constraints) => {
      const stream = await original(constraints);
      streams.push(stream);
      return stream;
    };
  });
}

async function liveCameraTracks(page: Page): Promise<{ opened: number; live: number }> {
  return page.evaluate(() => {
    const streams = (window as unknown as { __testStreams: MediaStream[] }).__testStreams;
    const tracks = streams.flatMap((s) => s.getTracks());
    return { opened: streams.length, live: tracks.filter((t) => t.readyState === 'live').length };
  });
}

// ---------- Page helpers ----------

async function screen(page: Page): Promise<string> {
  return page.evaluate(() => (window as unknown as { __island: IslandHandle }).__island.screen());
}

async function paused(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as unknown as { __island: IslandHandle }).__island.paused());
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

/** A tap on touch devices, a click on the laptop. */
async function press(locator: Locator): Promise<void> {
  if (DEVICE.touch) await locator.tap();
  else await locator.click();
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Nothing scrolls and nothing sticks out: the page and the current screen fit the viewport. */
async function expectFits(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const current = document.querySelector<HTMLElement>('#app > .screen');
    return {
      page: doc.scrollHeight > window.innerHeight || doc.scrollWidth > window.innerWidth,
      screen: current !== null && current.scrollHeight > current.clientHeight + 1,
    };
  });
  expect(overflow).toEqual({ page: false, screen: false });
}

/** Number of distinct (coarse) colours in an element, read from a real screenshot. */
async function colourCount(page: Page, locator: Locator): Promise<number> {
  const png = await locator.screenshot();
  return page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('no 2d context');
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
    const colours = new Set<number>();
    for (let i = 0; i + 2 < data.length; i += 4 * 7) {
      const r = (data[i] ?? 0) >> 4;
      const g = (data[i + 1] ?? 0) >> 4;
      const b = (data[i + 2] ?? 0) >> 4;
      colours.add((r << 8) | (g << 4) | b);
    }
    return colours.size;
  }, png.toString('base64'));
}

/**
 * Number of near-white pixels (all channels >= 240) inside a box of `locator`, given as
 * fractions of its width and height. The player's badge has a white plate; in the follow
 * view nothing else just above the player's head is that white (sky and fog are blue).
 */
async function whitePixels(
  page: Page,
  locator: Locator,
  box: { x0: number; y0: number; x1: number; y1: number },
): Promise<number> {
  const png = await locator.screenshot();
  return page.evaluate(
    async ({ b64, b }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d');
      if (ctx === null) throw new Error('no 2d context');
      ctx.drawImage(bitmap, 0, 0);
      const x = Math.round(b.x0 * bitmap.width);
      const y = Math.round(b.y0 * bitmap.height);
      const w = Math.max(1, Math.round((b.x1 - b.x0) * bitmap.width));
      const h = Math.max(1, Math.round((b.y1 - b.y0) * bitmap.height));
      const data = ctx.getImageData(x, y, w, h).data;
      let count = 0;
      for (let i = 0; i + 2 < data.length; i += 4) {
        if ((data[i] ?? 0) >= 240 && (data[i + 1] ?? 0) >= 240 && (data[i + 2] ?? 0) >= 240) count++;
      }
      return count;
    },
    { b64: png.toString('base64'), b: box },
  );
}

/** Where the local player's badge is in the follow view: centred, just above the head. */
const BADGE_BOX = { x0: 0.38, y0: 0.38, x1: 0.62, y1: 0.5 };

type Rgb = [number, number, number];

/** Size of the stored selfie and the colour of a few of its pixels. Null if none is stored. */
async function storedSelfie(
  page: Page,
  points: [number, number][],
): Promise<{ w: number; h: number; px: Rgb[] } | null> {
  return page.evaluate(
    async ({ key, pts }) => {
      const url = localStorage.getItem(key);
      if (url === null) return null;
      if (!url.startsWith('data:image/jpeg;base64,'))
        throw new Error(`not a JPEG data URL: ${url.slice(0, 30)}`);
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = new OffscreenCanvas(img.naturalWidth, img.naturalHeight);
      const ctx = canvas.getContext('2d');
      if (ctx === null) throw new Error('no 2d context');
      ctx.drawImage(img, 0, 0);
      const px = pts.map(([x, y]) => {
        const d = ctx.getImageData(x, y, 1, 1).data;
        return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0] as [number, number, number];
      });
      return { w: img.naturalWidth, h: img.naturalHeight, px };
    },
    { key: SELFIE_KEY, pts: points },
  );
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

/**
 * A generated test picture (never a real face): 640x400, a red band on the left, a blue band
 * on the right, green in the middle with a yellow sun. A correct centre crop keeps only the
 * green square with the sun.
 */
function generatedPng(): Buffer {
  const width = 640;
  const height = 400;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let o = 0;
  for (let y = 0; y < height; y++) {
    raw[o++] = 0;
    for (let x = 0; x < width; x++) {
      let rgb: Rgb = [40, 190, 70];
      if (x < 120) rgb = [230, 30, 30];
      else if (x >= 520) rgb = [30, 60, 230];
      else if (Math.hypot(x - 320, y - 200) < 80) rgb = [255, 215, 40];
      raw[o++] = rgb[0];
      raw[o++] = rgb[1];
      raw[o++] = rgb[2];
    }
  }
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** From the world picker into a game in the nature world, checking the HUD came up. */
async function playNature(page: Page): Promise<void> {
  await press(page.getByTestId('world-nature'));
  await expect.poll(() => screen(page)).toBe('play');
  await expect(page.getByTestId('hud-player')).toBeVisible();
  await expect(page.getByTestId('minimap')).toBeVisible();
}

// ---------- Tests ----------

test('whole flow with the camera: home, selfie, outfit, world, play, pause, home', async ({
  page,
  baseURL,
}) => {
  // The longest walk; software WebGL on a busy machine needs more than the default budget.
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordCameraStreams(page);
  await page.goto('/?seed=7&npcs=0');

  // Home: Hebrew, right-to-left, one big start button.
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'he');
  await expect(page.getByRole('heading', { name: STRINGS.gameTitle })).toBeVisible();
  expect(await screen(page)).toBe('home');
  await expect(page.getByTestId('rotate-overlay')).toBeHidden();
  await expectFits(page);
  await shot(page, '01-home');

  // Selfie: nothing asked of the camera until the child taps.
  await press(page.getByTestId('start-button'));
  await expect.poll(() => screen(page)).toBe('selfie');
  expect((await liveCameraTracks(page)).opened).toBe(0);
  await expect(page.getByTestId('photo-circle')).toHaveAttribute('data-state', 'empty');
  await expect(page.getByTestId('take-photo')).toBeVisible();
  await expectFits(page);
  await shot(page, '02-selfie');

  // Live, mirrored preview from Chromium's fake camera (a test pattern, never a face).
  await press(page.getByTestId('take-photo'));
  await expect(page.getByTestId('photo-circle')).toHaveAttribute('data-state', 'live');
  await expect(page.getByTestId('shutter')).toBeEnabled();
  expect(await liveCameraTracks(page)).toEqual({ opened: 1, live: 1 });
  await expectFits(page);
  await shot(page, '03-selfie-camera');

  // The shot: a 256x256 JPEG, stored on this device, and the camera is off.
  await press(page.getByTestId('shutter'));
  await expect(page.getByTestId('photo-circle')).toHaveAttribute('data-state', 'photo');
  await expect(page.getByTestId('selfie-photo')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  expect((await liveCameraTracks(page)).live).toBe(0);
  const stored = await storedSelfie(page, []);
  expect(stored).toMatchObject({ w: 256, h: 256 });
  await expect(page.getByTestId('retake-photo')).toBeVisible();
  await expect(page.getByTestId('delete-photo')).toBeVisible();
  await shot(page, '04-selfie-shot');

  await page.getByTestId('name-input').fill('בודקת');
  await expectFits(page);
  await shot(page, '05-selfie-name');
  await press(page.getByTestId('next-button'));

  // Outfit: people and animals, and a live 3D preview of the chosen character (with the
  // player's badge) in place of the drawing.
  await expect.poll(() => screen(page)).toBe('outfit');
  const preview = page.getByTestId('outfit-preview');
  await expect(preview).toBeVisible();
  const previewCanvas = preview.locator('canvas');
  await expect(previewCanvas).toHaveCount(1);
  await expect(preview.locator('.outfit-preview-fallback')).toBeHidden();
  await expect(page.getByTestId('outfit-pantsShirt')).toHaveAttribute('aria-pressed', 'true');
  // Every outfit has a card: 7 free ones to pick, 10 locked ones with a price (sold in the shop).
  await expect(page.locator('.outfit-card')).toHaveCount(OUTFIT_IDS.length);
  await expect(page.locator('.outfit-card.locked')).toHaveCount(OUTFIT_IDS.length - FREE_OUTFIT_IDS.length);
  await expect(page.getByTestId('outfit-princess')).toContainText(String(OUTFITS.princess.price));
  // "Continue" stays on screen however many cards there are.
  await expect(page.getByTestId('next-button')).toBeInViewport();
  // Drawn, not blank: the character, its badge and the grass give many colours.
  await expect.poll(() => colourCount(page, previewCanvas), { timeout: 30_000 }).toBeGreaterThan(40);
  await expectFits(page);
  await shot(page, '06-outfit');
  await press(page.getByTestId('outfit-cat'));
  await expect(page.getByTestId('outfit-cat')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('outfit-pantsShirt')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('outfit-preview-name')).toHaveText('חתול');
  await expect(preview).toHaveAttribute('data-outfit', 'cat');
  await expect(previewCanvas).toHaveCount(1);
  await expect.poll(() => colourCount(page, previewCanvas), { timeout: 30_000 }).toBeGreaterThan(40);
  await page.waitForTimeout(1500);
  await shot(page, '07-outfit-cat');

  // A locked outfit: previewed, with its price and where to buy it, but not picked.
  await page.getByTestId('outfit-lion').scrollIntoViewIfNeeded();
  await press(page.getByTestId('outfit-lion'));
  await expect(preview).toHaveAttribute('data-outfit', 'lion');
  await expect(page.getByTestId('outfit-preview-name')).toContainText(OUTFITS.lion.nameHe);
  await expect(page.getByTestId('outfit-locked-note')).toHaveText(STRINGS.outfit.lockedNote);
  await expect(page.getByTestId('outfit-lion')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('outfit-cat')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => colourCount(page, previewCanvas), { timeout: 30_000 }).toBeGreaterThan(40);
  await page.waitForTimeout(1500);
  await expectFits(page);
  await shot(page, '07b-outfit-locked');
  await press(page.getByTestId('next-button'));
  // Leaving the screen gives the preview's WebGL context back.
  await expect.poll(() => screen(page)).toBe('world');
  await expect(page.getByTestId('outfit-preview-canvas')).toHaveCount(0);

  // World: all three are open.
  for (const id of WORLD_IDS) await expect(page.getByTestId(`world-${id}`)).toBeEnabled();
  await expect(page.locator('.world-card.locked')).toHaveCount(0);
  await expectFits(page);
  await shot(page, '08-world');
  await playNature(page);

  // Play: the 3D view renders something real, the HUD shows the player, the map is drawn.
  await expect(page.getByTestId('hud-name')).toHaveText('בודקת');
  await expect(page.locator('[data-testid="hud-lives"] .heart:not(.lost)')).toHaveCount(3);
  await expect(page.getByTestId('hud-coins')).toHaveText('0');
  await expect(page.getByTestId('hud-knockouts')).toHaveText('0');
  await expect(page.locator('.hud-face')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await expect
    .poll(() => colourCount(page, page.getByTestId('game-canvas')), { timeout: 30_000 })
    .toBeGreaterThan(12);
  await expect.poll(() => colourCount(page, page.getByTestId('minimap'))).toBeGreaterThan(4);
  const start = await gameState(page);
  expect(start.world.id).toBe('nature');
  expect(start.characters.find((c) => c.kind === 'player')?.outfitId).toBe('cat');
  // The player's badge (white plate, selfie, name, hp bar) floats above the character.
  await expect
    .poll(() => whitePixels(page, page.getByTestId('game-canvas'), BADGE_BOX), { timeout: 30_000 })
    .toBeGreaterThan(300);
  await expectFits(page);
  await shot(page, '10-play');

  // Only the sword: no weapon bar; the attack button shows the sword.
  await expect(page.getByTestId('weapon-bar')).toBeHidden();
  await expect(page.getByTestId('attack')).toHaveAttribute(
    'aria-label',
    STRINGS.controls.attackWith(WEAPONS.sword.nameHe),
  );

  // The shop: opens over a paused game. At 0 coins nothing can be bought, and every item
  // says why: owned, all hearts full, or how many coins are missing.
  await expect(page.getByTestId('shop-badge')).toBeHidden();
  await press(page.getByTestId('shop-button'));
  await expect(page.getByTestId('shop')).toBeVisible();
  expect(await paused(page)).toBe(true);
  const shopTick = (await gameState(page)).tick;
  await expect(page.getByTestId('shop-coins')).toHaveText('0');
  await expect(page.getByTestId('shop-life')).toBeDisabled();
  await expect(page.getByTestId('shop-life')).toContainText(STRINGS.shop.lifeFull);
  await expect(page.getByTestId('shop-weapon-sword')).toContainText(STRINGS.shop.owned);
  for (const id of WEAPON_IDS.filter((w) => w !== 'sword')) {
    const card = page.getByTestId(`shop-weapon-${id}`);
    await expect(card).toBeDisabled();
    await expect(card).toContainText(STRINGS.shop.missing(WEAPONS[id].price));
  }
  await expect(page.locator('.shop-card.outfit-card')).toHaveCount(
    OUTFIT_IDS.length - FREE_OUTFIT_IDS.length,
  );
  await expect(page.getByTestId('shop-outfit-princess')).toBeDisabled();
  await expect(page.locator('.shop-card[data-state="buy"]')).toHaveCount(0);
  await expectFits(page);
  await shot(page, '10a-shop');
  // A tap on a greyed-out item buys nothing.
  await page.getByTestId('shop-weapon-bow').dispatchEvent('click');
  await page.waitForTimeout(200);
  expect((await player(page)).inventory).toEqual(['sword']);
  expect((await gameState(page)).tick).toBe(shopTick);
  await press(page.getByTestId('shop-close'));
  await expect(page.getByTestId('shop')).toBeHidden();
  expect(await paused(page)).toBe(false);
  await expect.poll(async () => (await gameState(page)).tick).toBeGreaterThan(shopTick);

  // The big map: a tap on the corner map opens it over a paused game, with a legend. With no
  // teleport item it is just for looking: a tap on it changes nothing.
  await expect(page.getByTestId('map-button')).toHaveAttribute('data-teleport', 'none');
  await press(page.getByTestId('map-button'));
  await expect(page.getByTestId('big-map')).toBeVisible();
  await expect(page.getByTestId('big-map')).toHaveAttribute('data-mode', 'look');
  await expect(page.getByTestId('big-map-hint')).toHaveText(STRINGS.bigMap.lookHint);
  await expect(page.getByTestId('big-map-legend')).toContainText(STRINGS.bigMap.teleport);
  expect(await paused(page)).toBe(true);
  await expect.poll(() => colourCount(page, page.getByTestId('big-map-canvas'))).toBeGreaterThan(4);
  const mapPosition = (await player(page)).position;
  await press(page.getByTestId('big-map-canvas'));
  await expect(page.getByTestId('big-map')).toBeVisible();
  expect((await player(page)).position).toEqual(mapPosition);
  await expectFits(page);
  await shot(page, '10b-big-map');
  await press(page.getByTestId('big-map-close'));
  await expect(page.getByTestId('big-map')).toBeHidden();
  expect(await paused(page)).toBe(false);
  // Laptop keys: M opens the big map, Escape closes it.
  await page.keyboard.press('KeyM');
  await expect(page.getByTestId('big-map')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('big-map')).toBeHidden();
  expect(await paused(page)).toBe(false);

  const p0 = await player(page);
  if (DEVICE.touch) {
    // Touch joystick: push up = walk away from the camera (forward).
    const cdp = await page.context().newCDPSession(page);
    const stick = await centreOf(page, '.joystick-base');
    await touch(cdp, 'touchStart', [{ id: 1, ...stick }]);
    for (let dy = 10; dy <= 70; dy += 10) {
      await touch(cdp, 'touchMove', [{ id: 1, x: stick.x, y: stick.y - dy }]);
    }
    await expect.poll(async () => distance(await player(page), p0), { timeout: 30_000 }).toBeGreaterThan(2);
    await shot(page, '11-joystick');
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
    await shot(page, '12-attack');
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
  } else {
    // Laptop: walk forward first so the keyboard steps below have a clear path back.
    await page.keyboard.down('KeyW');
    await expect.poll(async () => distance(await player(page), p0), { timeout: 30_000 }).toBeGreaterThan(2);
    await page.keyboard.up('KeyW');
  }

  // Keyboard (matched by physical key code, so it also works on a Hebrew layout).
  // S walks back along the path just cleared, ArrowUp walks it forward again, so no obstacle
  // can get in the way whatever the seed.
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

  // Space attacks; so does the left mouse button anywhere on the game. Both are held until
  // the swing is seen: with software GL one slow frame can run a whole 15-tick cooldown, so a
  // quick press could swing and recover between two looks at the state. Holding swings again
  // every time the cooldown ends, so it stays above zero while held.
  await expect.poll(async () => (await player(page)).cooldownTicks, { intervals: [50] }).toBe(0);
  await page.keyboard.down('Space');
  await expect.poll(async () => (await player(page)).cooldownTicks, { intervals: [50] }).toBeGreaterThan(0);
  await page.keyboard.up('Space');
  await shot(page, '13-keyboard');
  await expect.poll(async () => (await player(page)).cooldownTicks, { intervals: [50] }).toBe(0);
  await page.mouse.move(DEVICE.width * 0.6, DEVICE.height * 0.5);
  await page.mouse.down();
  await expect.poll(async () => (await player(page)).cooldownTicks, { intervals: [50] }).toBeGreaterThan(0);
  await page.mouse.up();

  // This test plays alone (?npcs=0); the fight test covers the computer characters.
  const end = await gameState(page);
  expect(end.tick).toBeGreaterThan(start.tick);

  // Pause: the game stops; "keep playing" goes on; leaving asks first.
  await press(page.getByTestId('pause-button'));
  await expect(page.getByTestId('pause-dialog')).toBeVisible();
  expect(await paused(page)).toBe(true);
  const frozen = (await gameState(page)).tick;
  await page.waitForTimeout(400);
  expect((await gameState(page)).tick).toBe(frozen);
  await shot(page, '14-pause');
  await press(page.getByTestId('pause-stay'));
  await expect(page.getByTestId('pause-dialog')).toBeHidden();
  await expect.poll(async () => (await gameState(page)).tick).toBeGreaterThan(frozen);
  await press(page.getByTestId('pause-button'));
  await press(page.getByTestId('pause-leave'));
  await expect.poll(() => screen(page)).toBe('home');
  await expect(page.getByTestId('home-hello')).toContainText('בודקת');
  await shot(page, '15-home-again');

  // Next visit: the stored photo is offered again, with retake and delete.
  await press(page.getByTestId('start-button'));
  await expect.poll(() => screen(page)).toBe('selfie');
  await expect(page.getByTestId('photo-circle')).toHaveAttribute('data-state', 'photo');
  await expect(page.getByTestId('name-input')).toHaveValue('בודקת');
  await shot(page, '16-selfie-saved');
  await press(page.getByTestId('delete-photo'));
  await expect(page.getByTestId('photo-circle')).toHaveAttribute('data-state', 'empty');
  expect(await storedSelfie(page, [])).toBeNull();
  await press(page.getByTestId('back-button'));
  await expect.poll(() => screen(page)).toBe('home');

  expect((await liveCameraTracks(page)).live).toBe(0);
  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('camera denied: a friendly message, then a picked photo, centre-cropped', async ({ page, baseURL }) => {
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  // The browser says no, exactly as when a child (or a parent) refuses the camera.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  });
  await page.goto('/?seed=7&npcs=0');
  await press(page.getByTestId('start-button'));
  await press(page.getByTestId('take-photo'));
  await expect(page.getByTestId('photo-notice')).toContainText(STRINGS.selfie.cameraDenied);
  await expect(page.getByTestId('pick-photo')).toBeVisible();
  await expect(page.getByTestId('photo-circle')).toHaveAttribute('data-state', 'empty');
  await expectFits(page);
  await shot(page, '20-camera-denied');

  // The child taps "pick a photo"; the file picker opens and a (generated) picture is chosen.
  const chooser = page.waitForEvent('filechooser');
  await press(page.getByTestId('pick-photo'));
  await (await chooser).setFiles({ name: 'test-picture.png', mimeType: 'image/png', buffer: generatedPng() });
  await expect(page.getByTestId('photo-circle')).toHaveAttribute('data-state', 'photo');
  const stored = await storedSelfie(page, [
    [6, 128],
    [250, 128],
    [128, 128],
  ]);
  expect(stored).not.toBeNull();
  expect(stored?.w).toBe(256);
  expect(stored?.h).toBe(256);
  // Both edges are green (the red and blue bands were cropped away), the middle is the sun.
  for (const [r, g, b] of stored?.px.slice(0, 2) ?? []) {
    expect(g).toBeGreaterThan(140);
    expect(r).toBeLessThan(110);
    expect(b).toBeLessThan(120);
  }
  const [sr, sg, sb] = stored?.px[2] ?? [0, 0, 0];
  expect(sr).toBeGreaterThan(200);
  expect(sg).toBeGreaterThan(170);
  expect(sb).toBeLessThan(110);
  await expectFits(page);
  await shot(page, '21-photo-picked');

  await page.getByTestId('name-input').fill('ארי');
  await press(page.getByTestId('next-button'));
  await expect.poll(() => screen(page)).toBe('outfit');
  await expect(page.locator('.player-tag-face')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);

  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('no photo: cancel the camera, go back and forth, play with the default face and name', async ({
  page,
  baseURL,
}) => {
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordCameraStreams(page);
  await page.goto('/?seed=11');
  await press(page.getByTestId('start-button'));

  // Opening the camera and leaving the screen turns it off.
  await press(page.getByTestId('take-photo'));
  await expect(page.getByTestId('photo-circle')).toHaveAttribute('data-state', 'live');
  await press(page.getByTestId('back-button'));
  await expect.poll(() => screen(page)).toBe('home');
  expect(await liveCameraTracks(page)).toEqual({ opened: 1, live: 0 });

  // Cancel turns it off too.
  await press(page.getByTestId('start-button'));
  await press(page.getByTestId('take-photo'));
  await expect(page.getByTestId('camera-cancel')).toBeVisible();
  await press(page.getByTestId('camera-cancel'));
  await expect(page.getByTestId('photo-circle')).toHaveAttribute('data-state', 'empty');
  expect(await liveCameraTracks(page)).toEqual({ opened: 2, live: 0 });
  await shot(page, '30-selfie-skip');

  // No photo and no name: a default face and a default name.
  await press(page.getByTestId('next-button'));
  await expect.poll(() => screen(page)).toBe('outfit');
  await expect(page.locator('.player-tag-name')).toHaveText(STRINGS.selfie.defaultName);
  await expect(page.locator('.player-tag-face')).toHaveAttribute('src', /^data:image\/svg\+xml,/);
  await shot(page, '31-outfit-default');

  // Every setup screen goes back to the one before it. Each visit to the outfit screen has
  // exactly one live preview: the old one was disposed.
  await press(page.getByTestId('back-button'));
  await expect.poll(() => screen(page)).toBe('selfie');
  await expect(page.getByTestId('outfit-preview-canvas')).toHaveCount(0);
  await press(page.getByTestId('next-button'));
  await expect.poll(() => screen(page)).toBe('outfit');
  await expect(page.getByTestId('outfit-preview').locator('canvas')).toHaveCount(1);
  await press(page.getByTestId('outfit-unicorn'));
  await press(page.getByTestId('next-button'));
  await expect.poll(() => screen(page)).toBe('world');
  await press(page.getByTestId('back-button'));
  await expect.poll(() => screen(page)).toBe('outfit');
  // The choice was kept.
  await expect(page.getByTestId('outfit-unicorn')).toHaveAttribute('aria-pressed', 'true');
  await press(page.getByTestId('next-button'));
  await playNature(page);

  await expect(page.getByTestId('hud-name')).toHaveText(STRINGS.selfie.defaultName);
  await expect(page.locator('.hud-face')).toHaveAttribute('src', /^data:image\/svg\+xml,/);
  expect((await player(page)).outfitId).toBe('unicorn');
  await expect
    .poll(() => colourCount(page, page.getByTestId('game-canvas')), { timeout: 30_000 })
    .toBeGreaterThan(12);
  await shot(page, '32-play-default');
  expect(await storedSelfie(page, [])).toBeNull();

  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('every world opens and plays', async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await page.goto('/?seed=5&npcs=2');
  const worlds: WorldId[] = [...WORLD_IDS];
  for (const id of worlds) {
    await press(page.getByTestId('start-button'));
    await press(page.getByTestId('next-button'));
    await press(page.getByTestId('next-button'));
    await expect.poll(() => screen(page)).toBe('world');
    await press(page.getByTestId(`world-${id}`));
    await expect.poll(() => screen(page)).toBe('play');
    await expect(page.getByTestId('hud-player')).toBeVisible();
    expect((await gameState(page)).world.id).toBe(id);
    await expect
      .poll(() => colourCount(page, page.getByTestId('game-canvas')), { timeout: 30_000 })
      .toBeGreaterThan(12);
    await expect.poll(() => colourCount(page, page.getByTestId('minimap'))).toBeGreaterThan(4);
    const tick = (await gameState(page)).tick;
    await expect.poll(async () => (await gameState(page)).tick).toBeGreaterThan(tick);
    await expectFits(page);
    await shot(page, `60-play-${id}`);
    await press(page.getByTestId('pause-button'));
    await press(page.getByTestId('pause-leave'));
    await expect.poll(() => screen(page)).toBe('home');
  }
  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('a small phone held upright is asked to turn the screen', async ({ page, baseURL }) => {
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByTestId('rotate-overlay')).toBeVisible();
  await expect(page.getByText(STRINGS.rotate.title)).toBeVisible();
  await shot(page, '40-rotate');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByTestId('rotate-overlay')).toBeHidden();
  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('shows a Hebrew message instead of a blank page when WebGL is missing', async ({ page, baseURL }) => {
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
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
  await press(page.getByTestId('start-button'));
  await press(page.getByTestId('next-button'));
  await press(page.getByTestId('next-button'));
  await press(page.getByTestId('world-nature'));
  await expect.poll(() => screen(page)).toBe('error');
  await expect(page.getByRole('heading', { name: STRINGS.errors.noWebglTitle })).toBeVisible();
  await expectFits(page);
  await shot(page, '50-no-webgl');
  await press(page.getByTestId('home-button'));
  await expect.poll(() => screen(page)).toBe('home');
  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});
