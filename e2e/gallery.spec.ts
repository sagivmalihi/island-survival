/**
 * The render gallery (gallery.html) on the emulated iPad in landscape: every scene renders
 * without a console error and lands in e2e/screenshots/gallery-*.png. LOOK at those
 * screenshots before calling render work done. Also measures each world's frame cost in the
 * follow camera (e2e/screenshots/gallery-stats.json) and survives a WebGL context loss.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { OUTFIT_IDS } from '../src/sim/data/outfits';
import { WORLD_IDS } from '../src/sim/data/worlds';

const SHOTS = 'e2e/screenshots';

type RenderStats = {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  obstacles: number;
  decor: number;
  particles: number;
  quality: number;
};

type GalleryHandle = {
  ready: boolean;
  stats(): RenderStats[];
  bench(frames: number): Promise<{ msPerFrame: number; frames: number }>;
  loseContext(): boolean;
  restoreContext(): boolean;
};

type GalleryWindow = { __gallery: GalleryHandle };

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

async function openScene(page: Page, query: string): Promise<void> {
  await page.goto(`/gallery.html?${query}&ui=0`);
  await expect
    .poll(
      () =>
        page.evaluate(() => (window as unknown as { __gallery?: GalleryHandle }).__gallery?.ready === true),
      {
        timeout: 60_000,
      },
    )
    .toBe(true);
}

/** Number of distinct coarse colours in the page, so a blank or one-colour canvas fails. */
async function colourCount(page: Page): Promise<number> {
  const png = await page.screenshot();
  return page.evaluate(async (b64) => {
    const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (ctx === null) throw new Error('no 2d context');
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
    const colours = new Set<number>();
    for (let i = 0; i + 2 < data.length; i += 4 * 97) {
      colours.add(
        (((data[i] ?? 0) >> 4) << 8) | (((data[i + 1] ?? 0) >> 4) << 4) | ((data[i + 2] ?? 0) >> 4),
      );
    }
    return colours.size;
  }, png.toString('base64'));
}

const SCENES: { name: string; query: string }[] = [
  { name: 'outfits', query: 'scene=outfits' },
  { name: 'badges', query: 'scene=badges' },
  { name: 'weapons', query: 'scene=weapons' },
  { name: 'attacks-0.1s', query: 'scene=attacks&t=0.1' },
  { name: 'attacks-0.25s', query: 'scene=attacks&t=0.25' },
  { name: 'attacks-0.4s', query: 'scene=attacks&t=0.4' },
  { name: 'projectiles', query: 'scene=projectiles&t=0.3' },
  { name: 'blasts-0.1s', query: 'scene=blasts&t=0.1' },
  { name: 'blasts-0.3s', query: 'scene=blasts&t=0.3' },
  { name: 'blasts-0.6s', query: 'scene=blasts&t=0.6' },
  { name: 'effects-0.08s', query: 'scene=effects&t=0.08' },
  { name: 'effects-0.2s', query: 'scene=effects&t=0.2' },
  { name: 'effects-0.45s', query: 'scene=effects&t=0.45' },
  ...WORLD_IDS.flatMap((w) => [
    { name: w === 'nature' ? 'world' : `world-${w}`, query: `scene=world&world=${w}` },
    { name: w === 'nature' ? 'island' : `island-${w}`, query: `scene=island&world=${w}` },
    { name: `showcase-${w}`, query: `scene=showcase&world=${w}` },
  ]),
  // The cheapest quality level, which a slow iPad may fall to: still readable.
  { name: 'world-city-lowest', query: 'scene=world&world=city&quality=4' },
];

for (const scene of SCENES) {
  test(`gallery: ${scene.name}`, async ({ page }) => {
    const errors = watchErrors(page);
    await openScene(page, scene.query);
    expect(await colourCount(page)).toBeGreaterThan(20);
    await page.screenshot({ path: `${SHOTS}/gallery-${scene.name}.png` });
    expect(errors).toEqual([]);
  });
}

// Every outfit close up, in a few tests so none runs into the time limit.
const CLOSEUP_BATCHES = [OUTFIT_IDS.slice(0, 6), OUTFIT_IDS.slice(6, 12), OUTFIT_IDS.slice(12)];
CLOSEUP_BATCHES.forEach((batch, i) => {
  test(`gallery: outfits close up, front and back (${String(i + 1)}/${String(CLOSEUP_BATCHES.length)})`, async ({
    page,
  }) => {
    const errors = watchErrors(page);
    for (const outfit of batch) {
      await openScene(page, `scene=closeup&outfit=${outfit}`);
      await page.screenshot({ path: `${SHOTS}/gallery-closeup-${outfit}.png` });
    }
    expect(errors).toEqual([]);
  });
});

test('gallery: frame cost of every world in the follow camera', async ({ page }) => {
  const errors = watchErrors(page);
  const report: Record<string, unknown> = {
    setup:
      'scene=world (createGame seed 7), follow camera, quality 0 (shadows on), 1180x820 at 1x, SwiftShader',
  };
  for (const worldId of WORLD_IDS) {
    await openScene(page, `scene=world&world=${worldId}`);
    const stats = await page.evaluate(() => (window as unknown as GalleryWindow).__gallery.stats());
    const bench = await page.evaluate(() => (window as unknown as GalleryWindow).__gallery.bench(4));
    const world = stats[0];
    expect(world).toBeDefined();
    if (world === undefined) return;
    // Instancing keeps every world cheap: draw calls must not grow with the number of things.
    expect(world.obstacles).toBeGreaterThan(worldId === 'nature' ? 150 : 10);
    expect(world.drawCalls).toBeLessThan(150);
    expect(world.quality).toBe(0);
    report[worldId] = { ...world, ...bench };
  }
  mkdirSync(SHOTS, { recursive: true });
  writeFileSync(`${SHOTS}/gallery-stats.json`, `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`gallery frame cost: ${JSON.stringify(report)}\n`);
  expect(errors).toEqual([]);
});

test('gallery: survives a lost WebGL context', async ({ page }) => {
  const errors = watchErrors(page);
  await openScene(page, 'scene=world');

  expect(await page.evaluate(() => (window as unknown as GalleryWindow).__gallery.loseContext())).toBe(true);
  await page.evaluate(() => (window as unknown as GalleryWindow).__gallery.bench(3));
  expect(await page.evaluate(() => (window as unknown as GalleryWindow).__gallery.restoreContext())).toBe(
    true,
  );
  await page.waitForTimeout(500);
  await page.evaluate(() => (window as unknown as GalleryWindow).__gallery.bench(3));
  expect(await colourCount(page)).toBeGreaterThan(20);
  await page.screenshot({ path: `${SHOTS}/gallery-world-after-context-loss.png` });
  expect(errors).toEqual([]);
});
