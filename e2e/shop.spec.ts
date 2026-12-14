/**
 * The shop, weapons, shooting and the teleport, in a real browser, through the real player
 * path: the setup screens, the touch joystick, and taps on the real buttons of an emulated
 * iPad in landscape. Coins are earned by walking over them; nothing is written into the game
 * state. What happened is read from `window.__island.getState()`, from the HUD, and from
 * records kept inside the page (a round trip to the page can take seconds on software WebGL,
 * longer than a message or a shot lasts). Screenshots: e2e/screenshots/80-... to 99-...
 * (LOOK at them).
 *
 * Same guards as the smoke test: no console errors, no request other than a same-origin GET
 * of a static file.
 */
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { isFree } from '../src/sim/collision';
import { CHARACTER_RADIUS, LIFE_PRICE, START_LIVES } from '../src/sim/constants';
import { OUTFITS } from '../src/sim/data/outfits';
import { STARTING_WEAPON, WEAPONS } from '../src/sim/data/weapons';
import type { WeaponId } from '../src/sim/data/weapons';
import type { WorldId } from '../src/sim/data/worlds';
import type { Character, GameState, Pickup, Vec2 } from '../src/sim/types';
import { worldToMap } from '../src/ui/mapMath';
import { STRINGS } from '../src/ui/strings';
import type { Fingers, HudNote } from './helpers';
import {
  deviceFromEnv,
  dist,
  fingers,
  gameState,
  hudTimeline,
  me,
  nearestNpc,
  paused,
  play,
  recordHud,
  screen,
  startFrames,
  toastText,
  watchErrors,
  watchNetwork,
  where,
} from './helpers';

test.skip(deviceFromEnv() !== 'ipad', 'The shop tests play on the iPad layout with touch only.');

const SHOTS = 'e2e/screenshots';
// The folder is git-ignored, so on a fresh checkout (CI) this test may be the first to write to it.
mkdirSync(SHOTS, { recursive: true });
const NAME = 'קונה';
const OUTFIT = 'unicorn';

/**
 * Seeds, chosen with the sim so that what each test needs is near the start (measured with a
 * bot that walks straight to the nearest coin or item, the way the steering below does):
 * - 536, nature, no computer characters: the coins lie close together; the bot has 15 coins
 *   after 25 s and 20 after 34 s of game time.
 * - 1363, nature, 2 computer characters: a bazooka lies 4.1 m from the start on a clear
 *   path, an opponent about 20 m away; the bot hits it from 13 m.
 * - 92, nature, none: the teleport lies 4.3 m from the start on a clear path.
 * - 198, nature, 6: an idle player is knocked out the first time after 17 s.
 * - 389 underwater and 800 city, 2 each: a coin 3.1 m and 3.0 m from the start, clear path.
 */
const COIN_SEED = 536;
const RANGED_SEED = 1363;
const TELEPORT_SEED = 92;
const LIFE_SEED = 198;
const WORLD_SEEDS: Record<Exclude<WorldId, 'nature'>, number> = { underwater: 389, city: 800 };

/** The big map's padding around the island, in CSS pixels (src/ui/minimap.ts, `big`). */
const BIG_MAP_PADDING = 14;

// ---------- Page flow ----------

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Home -> selfie (name) -> outfit -> world: taps on the real buttons, into a game. */
async function startGame(page: Page, worldId: WorldId): Promise<void> {
  await page.getByTestId('start-button').tap();
  await expect.poll(() => screen(page)).toBe('selfie');
  await page.getByTestId('name-input').fill(NAME);
  await page.getByTestId('next-button').tap();
  await expect.poll(() => screen(page)).toBe('outfit');
  await page.getByTestId(`outfit-${OUTFIT}`).tap();
  await expect(page.getByTestId(`outfit-${OUTFIT}`)).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('next-button').tap();
  await expect.poll(() => screen(page)).toBe('world');
  await page.getByTestId(`world-${worldId}`).tap();
  await expect.poll(() => screen(page)).toBe('play');
  await expect(page.getByTestId('hud-player')).toBeVisible();
}

/** The game's clock does not move for `ms`: it is paused. */
async function expectFrozen(page: Page, ms = 600): Promise<void> {
  expect(await paused(page)).toBe(true);
  const tick = (await gameState(page)).tick;
  await page.waitForTimeout(ms);
  expect((await gameState(page)).tick).toBe(tick);
}

/** The game runs again. */
async function expectRunning(page: Page): Promise<void> {
  expect(await paused(page)).toBe(false);
  const tick = (await gameState(page)).tick;
  await expect
    .poll(async () => (await gameState(page)).tick, { message: 'the game did not run on' })
    .toBeGreaterThan(tick);
}

/** The non-empty toasts recorded at or after `since` (Date.now() ms). */
async function toastsSince(page: Page, since: number): Promise<HudNote[]> {
  return (await hudTimeline(page, 'toast')).filter((n) => n.at >= since && n.value !== '');
}

// ---------- Where to walk ----------

/** True if a character can walk straight from `a` to `b` without touching an obstacle. */
function clearLine(state: GameState, a: Vec2, b: Vec2): boolean {
  const steps = Math.ceil(dist(a, b) / 0.25);
  for (let i = 1; i < steps; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / steps, z: a.z + ((b.z - a.z) * i) / steps };
    if (!isFree(p, CHARACTER_RADIUS + 0.1, state.world)) return false;
  }
  return true;
}

/** The nearest pickup that passes `wanted`, preferring one on a clear straight line. */
function nearestPickup(state: GameState, from: Vec2, wanted: (p: Pickup) => boolean): Pickup | null {
  const sorted = state.pickups.filter(wanted).sort((a, b) => dist(a.position, from) - dist(b.position, from));
  return sorted.slice(0, 6).find((p) => clearLine(state, from, p.position)) ?? sorted[0] ?? null;
}

/** Walks over coins (nearest first) until the player has `goal` coins. */
async function collectCoins(
  page: Page,
  pad: Fingers,
  goal: number,
  budgetMs: number,
  seed: number,
): Promise<GameState> {
  const { done } = await play(
    page,
    pad,
    budgetMs,
    (state, self) => {
      if (self.coins >= goal) return { done: state };
      const coin = nearestPickup(state, self.position, (p) => p.kind === 'coin');
      return { toward: coin?.position ?? null, magnitude: 1, attack: false };
    },
    (state) =>
      `${String(me(state).coins)} of ${String(goal)} coins after ${String(budgetMs / 1000)} s (seed ${String(seed)}).`,
  );
  return done;
}

/** Walks to `pickup` until it is gone from the ground (picked up). */
async function walkTo(
  page: Page,
  pad: Fingers,
  pickup: Pickup,
  budgetMs: number,
  what: string,
): Promise<GameState> {
  const { done } = await play(
    page,
    pad,
    budgetMs,
    (state) => {
      if (!state.pickups.some((p) => p.id === pickup.id)) return { done: state };
      return { toward: pickup.position, magnitude: 1, attack: false };
    },
    () => `${what} at ${where(pickup.position)} was not reached within ${String(budgetMs / 1000)} s.`,
  );
  return done;
}

// ---------- Tests ----------

test('earn coins, buy the hammer in the paused shop, then switch weapons with the weapon bar', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordHud(page);
  await page.goto(`/?seed=${String(COIN_SEED)}&npcs=0`);
  await startGame(page, 'nature');
  const price = WEAPONS.hammer.price;
  expect(me(await gameState(page))).toMatchObject({ coins: 0, inventory: [STARTING_WEAPON] });
  await expect(page.getByTestId('shop-badge')).toBeHidden();

  // Earn the price by walking over coins.
  const pad = await fingers(page);
  const earned = await collectCoins(page, pad, price, 150_000, COIN_SEED);
  const coins = me(earned).coins;
  expect(coins).toBeGreaterThanOrEqual(price);
  // The shop button says there is something to buy.
  await expect(page.getByTestId('shop-badge')).toBeVisible();

  // The shop opens over a paused game.
  await page.getByTestId('shop-button').tap();
  await expect(page.getByTestId('shop')).toBeVisible();
  await expectFrozen(page);
  const before = me(await gameState(page));
  const hammer = page.getByTestId('shop-weapon-hammer');
  await expect(page.getByTestId('shop-coins')).toHaveText(String(before.coins));
  await expect(hammer).toHaveAttribute('data-state', 'buy');
  await expect(hammer).toBeEnabled();
  await expect(page.getByTestId('shop-weapon-bow')).toBeDisabled();
  await shot(page, '80-shop-can-buy');

  // A tap on the hammer's card buys it: one tick runs to carry the purchase.
  const frames = await startFrames(page, SHOTS);
  const tappedAt = Date.now();
  await hammer.tap();
  await expect
    .poll(async () => me(await gameState(page)).inventory, {
      message: 'the hammer never reached the inventory',
    })
    .toContain('hammer');
  const after = me(await gameState(page));
  expect(after.coins).toBe(before.coins - price);
  // A better weapon (higher tier) is in hand at once.
  expect(after.weaponId).toBe('hammer');
  expect(after.inventory).toEqual([STARTING_WEAPON, 'hammer']);
  await expect(hammer).toHaveAttribute('data-state', 'owned');
  await expect(hammer).toContainText(STRINGS.shop.owned);
  await expect(page.getByTestId('shop-coins')).toHaveText(String(after.coins));
  // Still paused, still in the shop.
  await expectFrozen(page, 300);

  // One message, the purchase (not also "you got a hammer"), below the shop's header.
  const bought = toastText(STRINGS.toasts.bought(WEAPONS.hammer.nameHe));
  await expect.poll(async () => (await toastsSince(page, tappedAt)).map((n) => n.value)).toEqual([bought]);
  await page.waitForTimeout(500);
  const toasts = await toastsSince(page, tappedAt);
  expect(toasts.map((n) => n.value)).toEqual([bought]);
  const header = await page.locator('.shop-header').boundingBox();
  const toastTop = Math.min(...(toasts[0]?.probe?.points.map((p) => p.y) ?? [0])) - 7;
  expect(header).not.toBeNull();
  expect(toastTop, 'the message sits below the shop header (title, coins, close)').toBeGreaterThan(
    (header?.y ?? 0) + (header?.height ?? 0),
  );
  await frames.save('81-shop-bought', toasts[0]?.at ?? Date.now(), toasts[0]?.probe ?? null);
  await frames.stop();

  await page.getByTestId('shop-close').tap();
  await expect(page.getByTestId('shop')).toBeHidden();
  await expectRunning(page);

  // The weapon bar: two weapons, the hammer marked; the attack button shows the hammer.
  const bar = page.getByTestId('weapon-bar');
  await expect(bar).toBeVisible();
  await expect(bar.locator('.weapon-slot:not([hidden])')).toHaveCount(2);
  await expect(page.getByTestId('weapon-hammer')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('weapon-sword')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('attack')).toHaveAttribute(
    'aria-label',
    STRINGS.controls.attackWith(WEAPONS.hammer.nameHe),
  );
  await shot(page, '82-hud-hammer');

  // Switch to the sword and back with the weapon bar.
  for (const id of ['sword', 'hammer'] as const) {
    await page.getByTestId(`weapon-${id}`).tap();
    await expect
      .poll(async () => me(await gameState(page)).weaponId, { message: `no switch to ${id}` })
      .toBe(id);
    await expect(page.getByTestId(`weapon-${id}`)).toHaveAttribute('aria-pressed', 'true');
    await expect(bar.locator('.weapon-slot[aria-pressed="true"]')).toHaveCount(1);
    await expect(page.getByTestId('attack')).toHaveAttribute(
      'aria-label',
      STRINGS.controls.attackWith(WEAPONS[id].nameHe),
    );
    if (id === 'sword') await shot(page, '83-weapon-bar-sword');
  }
  // Switching costs nothing.
  expect(me(await gameState(page)).coins).toBe(after.coins);

  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('a weapon that shoots works for a child: roughly toward an opponent is enough', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordHud(page);
  await page.goto(`/?seed=${String(RANGED_SEED)}&npcs=2`);
  await startGame(page, 'nature');
  const start = await gameState(page);
  const isShooter = (p: Pickup): boolean =>
    p.kind === 'weapon' && WEAPONS[p.weaponId].attack.kind === 'projectile';
  const pickup = nearestPickup(start, me(start).position, isShooter);
  if (pickup?.kind !== 'weapon')
    throw new Error(`no shooting weapon lying around (seed ${String(RANGED_SEED)})`);
  const weaponId: WeaponId = pickup.weaponId;
  const weapon = WEAPONS[weaponId];
  if (weapon.attack.kind !== 'projectile') throw new Error('not a shooting weapon');
  const range = weapon.attack.range;

  // Walk over it: picked up, and in hand at once (it is better than the sword).
  const pad = await fingers(page);
  const pickedAt = Date.now();
  const got = await walkTo(page, pad, pickup, 60_000, weapon.nameHe);
  expect(me(got).inventory).toContain(weaponId);
  expect(me(got).weaponId).toBe(weaponId);
  await expect(page.getByTestId('attack')).toHaveAttribute(
    'aria-label',
    STRINGS.controls.attackWith(weapon.nameHe),
  );
  await expect
    .poll(async () => (await toastsSince(page, pickedAt)).map((n) => n.value))
    .toContain(toastText(STRINGS.toasts.weapon(weapon.nameHe)));

  // From here the page records, frame by frame, every shot of the player (with where the
  // player faced just before it, and where the nearest opponent stood) and every opponent's hp.
  await page.evaluate((playerId) => {
    type P = { x: number; z: number };
    type Shot = {
      id: number;
      at: number;
      lastSeenAt: number;
      dir: number;
      facingBefore: number;
      foeYaw: number | null;
    };
    type Hit = {
      at: number;
      npcId: string;
      hp: [number, number];
      distance: number;
      shotId: number | null;
      shotToTarget: number;
    };
    const w = window as unknown as {
      __island: { getState(): GameState | null };
      __shots: { shots: Shot[]; hits: Hit[] };
    };
    const log = { shots: [] as Shot[], hits: [] as Hit[] };
    w.__shots = log;
    const yaw = (a: P, b: P): number => Math.atan2(b.x - a.x, b.z - a.z);
    const gap = (a: P, b: P): number => Math.hypot(a.x - b.x, a.z - b.z);
    const flying = new Map<number, P>();
    const hp = new Map<string, number>();
    let facing: number | null = null;
    const sample = (): void => {
      const state = w.__island.getState();
      if (state === null) return;
      const self = state.characters.find((c) => c.id === playerId);
      if (self === undefined) return;
      const foes = state.characters.filter((c) => c.kind === 'npc' && c.alive);
      const mine = state.projectiles.filter((p) => p.ownerId === playerId);
      for (const p of mine) {
        const shot = log.shots.find((s) => s.id === p.id);
        if (shot !== undefined) {
          shot.lastSeenAt = Date.now();
        } else {
          const foe = [...foes].sort((a, b) => gap(a.position, p.position) - gap(b.position, p.position))[0];
          log.shots.push({
            id: p.id,
            at: Date.now(),
            lastSeenAt: Date.now(),
            dir: Math.atan2(p.velocity.x, p.velocity.z),
            // The shot turns the shooter to face it, so the facing that counts is the one before.
            facingBefore: facing ?? self.facing,
            foeYaw: foe === undefined ? null : yaw(p.position, foe.position),
          });
        }
        flying.set(p.id, { ...p.position });
      }
      // Shots that were in flight last frame and are gone now, with where they were last seen.
      const gone = [...flying.entries()].filter(([id]) => !mine.some((p) => p.id === id));
      for (const c of state.characters) {
        if (c.kind !== 'npc') continue;
        const before = hp.get(c.id);
        if (before !== undefined && c.hp < before) {
          const near = [...gone].sort((a, b) => gap(a[1], c.position) - gap(b[1], c.position))[0];
          log.hits.push({
            at: Date.now(),
            npcId: c.id,
            hp: [before, c.hp],
            distance: gap(c.position, self.position),
            shotId: near?.[0] ?? null,
            shotToTarget: near === undefined ? Infinity : gap(near[1], c.position),
          });
        }
        hp.set(c.id, c.hp);
      }
      for (const [id] of gone) flying.delete(id);
      facing = self.facing;
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, me(got).id);
  type ShotLog = {
    shots: {
      id: number;
      at: number;
      lastSeenAt: number;
      dir: number;
      facingBefore: number;
      foeYaw: number | null;
    }[];
    hits: {
      at: number;
      npcId: string;
      hp: [number, number];
      distance: number;
      shotId: number | null;
      shotToTarget: number;
    }[];
  };
  const shotLog = async (): Promise<ShotLog> =>
    page.evaluate(() => (window as unknown as { __shots: ShotLog }).__shots);
  /**
   * Hits on an opponent by one of the player's shots, from well beyond the reach of any sword
   * or hammer (2.1 m): a shot of the player vanished next to it (within the blast, if any) as
   * its hp went down.
   */
  const FAR = 3.5;
  const reach = weapon.attack.splashRadius + 1;
  const shotHits = (log: ShotLog): ShotLog['hits'] =>
    log.hits.filter((h) => h.shotId !== null && h.shotToTarget < reach && h.distance > FAR);
  const turn = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

  // Face an opponent roughly, about 17 degrees off to one side (never straight at it), and
  // only then hold the attack button. Aim assist turns each shot toward it.
  const OFF = 0.3;
  const frames = await startFrames(page, SHOTS);
  let target: Character | null = null;
  const { done: end } = await play(
    page,
    pad,
    90_000,
    async (state, self) => {
      if (shotHits(await shotLog()).length > 0) return { done: state };
      const foe = nearestNpc(state, self.position);
      target = foe;
      if (foe === null) return { toward: null, magnitude: 0, attack: false };
      const d = dist(foe.position, self.position);
      if (d > range * 0.8) return { toward: foe.position, magnitude: 1, attack: false };
      const toFoe = Math.atan2(foe.position.x - self.position.x, foe.position.z - self.position.z);
      const aim = {
        x: self.position.x + Math.sin(toFoe + OFF) * 6,
        z: self.position.z + Math.cos(toFoe + OFF) * 6,
      };
      const off = turn(self.facing, toFoe);
      return { toward: aim, magnitude: 0.15, attack: off > 0.12 && off < 0.55 };
    },
    () =>
      `No opponent hit by a shot within 90 s (seed ${String(RANGED_SEED)}). Last target: ${
        target === null ? 'none' : `${target.id} at ${where(target.position)}`
      }.`,
  );
  const log = await shotLog();
  const story = JSON.stringify(log).slice(0, 3000);
  const hit = shotHits(log)[0];
  if (hit === undefined) throw new Error(`no hit by a shot: ${story}`);
  // The opponent's hp went down, from a distance.
  expect(hit.hp[0] - hit.hp[1], story).toBeGreaterThan(0);
  expect(hit.distance, story).toBeGreaterThan(FAR);
  expect(end.characters.find((c) => c.id === hit.npcId)?.hp ?? 0, story).toBeLessThan(100);
  // Aim assist: the shot that hit left about 17 degrees away from where the player faced, toward
  // the opponent (give or take the lead on a moving target).
  const fired = log.shots.find((s) => s.id === hit.shotId);
  if (fired === undefined) throw new Error(`the shot that hit was not recorded: ${story}`);
  expect(turn(fired.dir, fired.facingBefore), `turned by aim assist: ${story}`).toBeGreaterThan(0.1);
  expect(turn(fired.dir, fired.foeYaw ?? fired.facingBefore), `toward the opponent: ${story}`).toBeLessThan(
    turn(fired.facingBefore, fired.foeYaw ?? fired.dir),
  );
  test.info().annotations.push({
    type: 'shot',
    description: `${weapon.nameHe}: ${String(log.shots.length)} shots; hit ${hit.npcId} from ${hit.distance.toFixed(1)} m, hp ${String(hit.hp[0])} -> ${String(hit.hp[1])}; facing ${turn(fired.facingBefore, fired.foeYaw ?? 0).toFixed(2)} rad off, shot ${turn(fired.dir, fired.foeYaw ?? 0).toFixed(2)} rad off`,
  });

  // Pictures. A frame shows the screen as it was up to about a second before it was stamped,
  // so the first frame stamped once the shot was last seen in flight is the best chance to see
  // it; then the moment after it landed.
  await frames.save('85-shot-in-flight', fired.lastSeenAt, null);
  await frames.save('86-shot-hit', hit.at + 500, null);
  await frames.stop();

  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('the teleport: find it, tap the corner map, tap the big map, jump there; then it recharges', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordHud(page);
  await page.goto(`/?seed=${String(TELEPORT_SEED)}&npcs=0`);
  await startGame(page, 'nature');
  const start = await gameState(page);
  const item = start.pickups.find((p) => p.kind === 'teleport');
  if (item === undefined) throw new Error('no teleport lying around');
  expect(me(start).hasTeleport).toBe(false);
  await expect(page.getByTestId('map-button')).toHaveAttribute('data-teleport', 'none');

  // Walk over it.
  const pad = await fingers(page);
  const frames = await startFrames(page, SHOTS);
  const walkedAt = Date.now();
  const found = await walkTo(page, pad, item, 60_000, 'The teleport');
  expect(me(found).hasTeleport).toBe(true);
  // The corner map glows, and a hint says to tap it.
  await expect(page.getByTestId('map-button')).toHaveAttribute('data-teleport', 'ready');
  await expect(page.getByTestId('map-button')).toHaveAttribute('aria-label', STRINGS.hud.mapTeleport);
  const hint = toastText(STRINGS.toasts.teleport, STRINGS.toasts.teleportHint);
  await expect.poll(async () => (await toastsSince(page, walkedAt)).map((n) => n.value)).toContain(hint);
  const hintNote = (await toastsSince(page, walkedAt)).find((n) => n.value === hint);
  await frames.save('90-teleport-found', hintNote?.at ?? Date.now(), hintNote?.probe ?? null);

  // A tap on the corner map opens the big map, in teleport mode, over a paused game.
  await page.getByTestId('map-button').tap();
  await expect(page.getByTestId('big-map')).toBeVisible();
  await expect(page.getByTestId('big-map')).toHaveAttribute('data-mode', 'teleport');
  await expect(page.getByTestId('big-map-hint')).toHaveText(STRINGS.bigMap.teleportHint);
  // Opening it cleared the hint, so nothing sits over the dialog.
  await expect(page.getByTestId('toast')).toBeHidden();
  await expectFrozen(page);
  await shot(page, '91-big-map-teleport');

  // Tap a clearing far away on the big map (a spawn point: free ground).
  const state = await gameState(page);
  const from = me(state).position;
  const goal = [...state.world.spawnPoints].sort((a, b) => dist(b, from) - dist(a, from))[0];
  if (goal === undefined) throw new Error('no spawn points');
  const canvas = page.getByTestId('big-map-canvas');
  const box = await canvas.boundingBox();
  if (box === null) throw new Error('the big map is not on screen');
  const spot = worldToMap(
    { bounds: state.world.bounds, width: box.width, height: box.height, padding: BIG_MAP_PADDING },
    goal,
  );
  const tappedAt = Date.now();
  await canvas.tap({ position: { x: spot.x, y: spot.y } });
  await expect(page.getByTestId('big-map')).toBeHidden();
  await expect
    .poll(async () => dist(me(await gameState(page)).position, goal), {
      message: `the player did not arrive near ${where(goal)}`,
    })
    .toBeLessThan(1);
  const there = me(await gameState(page));
  expect(dist(there.position, from)).toBeGreaterThan(20);
  expect(there.teleportCooldownTicks).toBeGreaterThan(0);

  // At once, while it recharges (8 s), a second tap on the corner map does not open the big
  // map; a message says to wait. (Checked first: round trips to the page are slow.)
  const waitedAt = Date.now();
  await page.getByTestId('map-button').tap();
  const tappedWithTicksLeft = me(await gameState(page)).teleportCooldownTicks;
  expect(tappedWithTicksLeft, 'the second tap came while the teleport recharged').toBeGreaterThan(0);
  await page.waitForTimeout(400);
  await expect(page.getByTestId('big-map')).toBeHidden();
  expect(await paused(page)).toBe(false);
  await expect
    .poll(async () => (await toastsSince(page, waitedAt)).map((n) => n.value.split(' | ')[0]))
    .toContain(STRINGS.toasts.teleportWait);
  await expectRunning(page);

  // The arrival was announced, and the corner map shows the recharge: a ring, seconds left.
  const arrived = (await toastsSince(page, tappedAt)).find(
    (n) => n.value === toastText(STRINGS.toasts.teleported),
  );
  expect(arrived, JSON.stringify(await toastsSince(page, tappedAt))).toBeDefined();
  await expect(page.getByTestId('map-button')).toHaveAttribute('data-teleport', 'cooling');
  await expect(page.locator('.map-teleport-seconds')).toHaveText(/^[1-8]$/);
  const wait = (await toastsSince(page, waitedAt)).find((n) =>
    n.value.startsWith(STRINGS.toasts.teleportWait),
  );
  await frames.save('92-teleported', arrived?.at ?? Date.now(), arrived?.probe ?? null);
  await frames.save('93-teleport-wait', wait?.at ?? Date.now(), wait?.probe ?? null);
  // Once recharged, the corner map is ready again.
  await expect(page.getByTestId('map-button')).toHaveAttribute('data-teleport', 'ready', { timeout: 30_000 });
  await frames.stop();

  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('an outfit bought in a game is kept: worn at once, owned and chosen in the next game', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordHud(page);
  await page.goto(`/?seed=${String(COIN_SEED)}&npcs=0`);
  await startGame(page, 'nature');
  const outfit = 'bunny';
  const price = OUTFITS[outfit].price;
  expect(me(await gameState(page)).outfitId).toBe(OUTFIT);

  const pad = await fingers(page);
  await collectCoins(page, pad, price, 180_000, COIN_SEED);

  await page.getByTestId('shop-button').tap();
  await expect(page.getByTestId('shop')).toBeVisible();
  await expectFrozen(page, 300);
  const before = me(await gameState(page));
  const card = page.getByTestId(`shop-outfit-${outfit}`);
  await expect(card).toHaveAttribute('data-state', 'buy');
  await card.tap();
  await expect
    .poll(async () => me(await gameState(page)).outfitId, { message: 'the outfit was not bought' })
    .toBe(outfit);
  const after = me(await gameState(page));
  expect(after.coins).toBe(before.coins - price);
  expect(after.ownedOutfits).toContain(outfit);
  await expect(card).toHaveAttribute('data-state', 'owned');
  await shot(page, '95-outfit-bought-shop');
  await page.getByTestId('shop-close').tap();
  await expect(page.getByTestId('shop')).toBeHidden();
  await page.waitForTimeout(1500);
  await shot(page, '96-wearing-bunny');

  // Leave the game through the pause dialog.
  await page.getByTestId('pause-button').tap();
  await expect(page.getByTestId('pause-dialog')).toBeVisible();
  await page.getByTestId('pause-leave').tap();
  await expect.poll(() => screen(page)).toBe('home');
  expect(await page.evaluate(() => localStorage.getItem('island-survival:bought-outfits'))).toContain(outfit);

  // The next visit: the outfit screen shows it owned (no lock) and chosen.
  await page.getByTestId('start-button').tap();
  await expect.poll(() => screen(page)).toBe('selfie');
  await page.getByTestId('next-button').tap();
  await expect.poll(() => screen(page)).toBe('outfit');
  const outfitCard = page.getByTestId(`outfit-${outfit}`);
  await outfitCard.scrollIntoViewIfNeeded();
  await expect(outfitCard).toHaveAttribute('aria-pressed', 'true');
  await expect(outfitCard).not.toHaveClass(/locked/);
  await expect(page.getByTestId('outfit-preview')).toHaveAttribute('data-outfit', outfit);
  await page.waitForTimeout(1500);
  await shot(page, '97-outfit-screen-owned');
  await page.getByTestId('next-button').tap();
  await expect.poll(() => screen(page)).toBe('world');
  await page.getByTestId('world-nature').tap();
  await expect.poll(() => screen(page)).toBe('play');

  // A new game: wearing it, owning it, with nothing else carried over.
  const fresh = me(await gameState(page));
  expect(fresh).toMatchObject({
    outfitId: outfit,
    coins: 0,
    inventory: [STARTING_WEAPON],
    lives: START_LIVES,
  });
  expect(fresh.ownedOutfits).toContain(outfit);
  await expect(page.getByTestId('hud-coins')).toHaveText('0');
  // In the shop it is owned, not for sale again.
  await page.getByTestId('shop-button').tap();
  await expect(page.getByTestId(`shop-outfit-${outfit}`)).toHaveAttribute('data-state', 'owned');
  await page.getByTestId('shop-close').tap();

  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('a life in the shop: sold only after one is lost, at its price', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordHud(page);
  await page.goto(`/?seed=${String(LIFE_SEED)}`);
  await startGame(page, 'nature');
  const life = page.getByTestId('shop-life');

  // All hearts: the heart is not sold.
  await page.getByTestId('shop-button').tap();
  await expect(life).toHaveAttribute('data-state', 'full');
  await expect(life).toBeDisabled();
  await page.getByTestId('shop-close').tap();
  await expectRunning(page);

  // Buying a life for real needs 40 coins and a lost life in the same game: tried with seed 31
  // and 2 opponents, a bot had the coins after about 2 minutes but no knock-out after 4, which
  // is too long for this test. So here: lose a life by standing still among 6 opponents, then
  // check that the heart is for sale at its price, says what is missing and sells nothing
  // without the coins. Buying itself goes through the same card as the hammer and the bunny
  // (tested above), and the sim's buy of a life has unit tests.
  await expect
    .poll(async () => me(await gameState(page)).lives, {
      timeout: 90_000,
      intervals: [300],
      message: 'never knocked out',
    })
    .toBe(START_LIVES - 1);
  await expect
    .poll(async () => me(await gameState(page)).alive, { timeout: 30_000, intervals: [300] })
    .toBe(true);
  await expect(page.locator('[data-testid="hud-lives"] .heart:not(.lost)')).toHaveCount(START_LIVES - 1);

  // Now the heart is for sale at LIFE_PRICE; without the coins, it says how many are missing.
  await page.getByTestId('shop-button').tap();
  await expect(page.getByTestId('shop')).toBeVisible();
  const self = me(await gameState(page));
  expect(self.coins).toBeLessThan(LIFE_PRICE);
  await expect(life).toHaveAttribute('data-state', 'poor');
  await expect(life).toContainText(String(LIFE_PRICE));
  await expect(life).toContainText(STRINGS.shop.missing(LIFE_PRICE - self.coins));
  await expect(life).toBeDisabled();
  await shot(page, '98-shop-life-for-sale');
  // A tap on it buys nothing.
  await life.dispatchEvent('click');
  await page.waitForTimeout(300);
  expect(me(await gameState(page))).toMatchObject({ lives: START_LIVES - 1, coins: self.coins });
  await page.getByTestId('shop-close').tap();

  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('the reef and the city play: walk over a coin in each', async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordHud(page);
  for (const [worldId, seed] of Object.entries(WORLD_SEEDS) as [WorldId, number][]) {
    await page.goto(`/?seed=${String(seed)}&npcs=2`);
    await startGame(page, worldId);
    const start = await gameState(page);
    expect(start.world.id).toBe(worldId);
    const coin = nearestPickup(start, me(start).position, (p) => p.kind === 'coin');
    if (coin === null) throw new Error(`no coin in ${worldId}`);
    expect(dist(coin.position, me(start).position), 'a real walk').toBeGreaterThan(2.5);
    const pad = await fingers(page);
    const frames = await startFrames(page, SHOTS);
    const walkedAt = Date.now();
    const end = await walkTo(page, pad, coin, 60_000, `The coin in ${worldId}`);
    expect(me(end).coins).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('hud-coins')).toHaveText(String(me(await gameState(page)).coins));
    const toast = (await toastsSince(page, walkedAt)).find(
      (n) => n.value === toastText(STRINGS.toasts.coins(1)),
    );
    expect(
      toast,
      `toasts: ${JSON.stringify((await toastsSince(page, walkedAt)).map((n) => n.value))}`,
    ).toBeDefined();
    await frames.save(`99-${worldId}-coin`, toast?.at ?? Date.now(), toast?.probe ?? null);
    await frames.stop();
  }
  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});
