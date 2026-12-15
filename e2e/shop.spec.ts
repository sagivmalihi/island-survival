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
import { isFree, segmentWorldT } from '../src/sim/collision';
import { CHARACTER_RADIUS, LIFE_PRICE, START_LIVES, TICK_DT, TICK_RATE } from '../src/sim/constants';
import { OUTFITS } from '../src/sim/data/outfits';
import { STARTING_WEAPON, WEAPONS } from '../src/sim/data/weapons';
import type { WorldId } from '../src/sim/data/worlds';
import { flightTicks } from '../src/sim/projectiles';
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
  waitUntil,
  watchErrors,
  watchNetwork,
  where,
  wrap,
  yawTo,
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
 * - 967, nature, 1 computer character: a bazooka lies 8.5 m from the start on a clear
 *   path; the opponent is about 20 m away then and has no one else to fight.
 * - 92, nature, none: the teleport lies 4.3 m from the start on a clear path.
 * - 198, nature, 6: an idle player is knocked out the first time after 17 s.
 * - 389 underwater and 800 city, 2 each: a coin 3.1 m and 3.0 m from the start, clear path.
 */
const COIN_SEED = 536;
const RANGED_SEED = 967;
const RANGED_NPCS = 1;
/**
 * The shooting test's proof: a shot fired from more than FAR metres (about twice as far as
 * a sword or a hammer reaches, 1.8 and 2.1 m) while the player faced OFF_MIN to OFF_MAX radians away from the opponent it
 * hit (aiming for OFF); aim assist covers 35 degrees (0.61 rad) either side.
 */
const FAR = 4;
const OFF = 0.38;
const OFF_MIN = 0.25;
const OFF_MAX = 0.52;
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

/**
 * Walks to `pickup` until `taken(self)` says the player has it. Fails at once, saying so, if
 * it vanishes from the ground otherwise (someone else took it).
 */
async function walkTo(
  page: Page,
  pad: Fingers,
  pickup: Pickup,
  budgetMs: number,
  what: string,
  taken: (self: Character) => boolean,
): Promise<GameState> {
  const { done } = await play(
    page,
    pad,
    budgetMs,
    (state, self) => {
      if (taken(self)) return { done: state };
      if (!state.pickups.some((p) => p.id === pickup.id))
        throw new Error(`${what} at ${where(pickup.position)} was taken by someone else.`);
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
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordHud(page);
  await page.goto(`/?seed=${String(RANGED_SEED)}&npcs=${String(RANGED_NPCS)}`);
  await startGame(page, 'nature');
  const start = await gameState(page);
  const world = start.world;
  // The bazooka: its slow shot (14 m/s) is seen in flight even when frames are far apart, and
  // its blast (3 m) forgives a lead that misjudged a walking opponent.
  const weaponId = 'bazooka';
  const weapon = WEAPONS[weaponId];
  const attack = weapon.attack;
  const pickup = nearestPickup(
    start,
    me(start).position,
    (p) => p.kind === 'weapon' && p.weaponId === weaponId,
  );
  if (pickup === null) throw new Error(`no bazooka lying around (seed ${String(RANGED_SEED)})`);

  // Walk over it: picked up, and in hand at once (it is better than the sword).
  const pad = await fingers(page);
  const pickedAt = Date.now();
  const got = await walkTo(page, pad, pickup, 60_000, weapon.nameHe, (self) =>
    self.inventory.includes(weaponId),
  );
  expect(me(got).weaponId).toBe(weaponId);
  await expect(page.getByTestId('attack')).toHaveAttribute(
    'aria-label',
    STRINGS.controls.attackWith(weapon.nameHe),
  );
  await expect
    .poll(async () => (await toastsSince(page, pickedAt)).map((n) => n.value))
    .toContain(toastText(STRINGS.toasts.weapon(weapon.nameHe)));

  // From here the page looks at the game every frame and keeps, for each new shot of the
  // player, the state just before it and the state it first appears in (several ticks may run
  // between two frames), and each opponent's hp loss with the shot that vanished next to it.
  // Everything a check below uses about one shot comes from these two looks; nothing is mixed
  // with a state read later from the test.
  await page.evaluate(
    ({ playerId, dt }) => {
      type Look = {
        tick: number;
        self: { x: number; z: number; facing: number; alive: boolean; stunTicks: number };
        foes: { id: string; x: number; z: number; alive: boolean; protectedTicks: number }[];
      };
      const w = window as unknown as {
        __island: { getState(): GameState | null };
        __shots: { shots: unknown[]; hits: unknown[] };
      };
      const log = { shots: [] as unknown[], hits: [] as unknown[] };
      w.__shots = log;
      const known = new Set<number>();
      /** The player's shots in flight at the last look, with where they were. */
      type Flight = { x: number; z: number; vx: number; vz: number; tick: number };
      let flying = new Map<number, Flight>();
      const hp = new Map<string, number>();
      let before: Look | null = null;
      const sample = (): void => {
        requestAnimationFrame(sample);
        const state = w.__island.getState();
        if (state === null) return;
        const self = state.characters.find((c) => c.id === playerId);
        if (self === undefined) return;
        const look: Look = {
          tick: state.tick,
          self: {
            x: self.position.x,
            z: self.position.z,
            facing: self.facing,
            alive: self.alive,
            stunTicks: self.stunTicks,
          },
          foes: state.characters
            .filter((c) => c.id !== playerId)
            .map((c) => ({
              id: c.id,
              x: c.position.x,
              z: c.position.z,
              alive: c.alive,
              protectedTicks: c.protectedTicks,
            })),
        };
        const mine = state.projectiles.filter((p) => p.ownerId === playerId);
        const fresh = mine.filter((p) => !known.has(p.id));
        for (const p of fresh) {
          known.add(p.id);
          log.shots.push({
            id: p.id,
            at: Date.now(),
            seen: { x: p.position.x, z: p.position.z },
            velocity: { x: p.velocity.x, z: p.velocity.z },
            ticksLeft: p.ticksLeft,
            fresh: fresh.length,
            before,
            after: look,
          });
        }
        const now = new Map<number, Flight>(
          mine.map((p) => [
            p.id,
            { x: p.position.x, z: p.position.z, vx: p.velocity.x, vz: p.velocity.z, tick: state.tick },
          ]),
        );
        /**
         * How close a vanished shot came to `c`: it ended somewhere on its path from where it was
         * last seen, at most as far as it could fly in the ticks since (frames can be far apart).
         */
        const closest = (f: Flight, c: { x: number; z: number }): number => {
          const span = Math.max(0, state.tick - f.tick) * dt;
          const ex = f.vx * span;
          const ez = f.vz * span;
          const len2 = ex * ex + ez * ez;
          const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((c.x - f.x) * ex + (c.z - f.z) * ez) / len2));
          return Math.hypot(f.x + ex * t - c.x, f.z + ez * t - c.z);
        };
        const gone = [...flying.entries()].filter(([id]) => !now.has(id));
        for (const [id] of gone) {
          const record = log.shots.find((r) => (r as { id: number }).id === id) as
            { goneAt?: number } | undefined;
          if (record !== undefined) record.goneAt = Date.now();
        }
        for (const c of state.characters) {
          if (c.id === playerId) continue;
          const was = hp.get(c.id);
          if (was !== undefined && c.hp < was) {
            const near = gone
              .map(([id, f]) => ({ id, gap: closest(f, c.position) }))
              .sort((a, b) => a.gap - b.gap)[0];
            log.hits.push({
              at: Date.now(),
              tick: state.tick,
              npcId: c.id,
              hp: [was, c.hp],
              shotId: near?.id ?? null,
              shotToTarget: near?.gap ?? null,
            });
          }
          hp.set(c.id, c.hp);
        }
        flying = now;
        before = look;
      };
      requestAnimationFrame(sample);
    },
    { playerId: me(got).id, dt: TICK_DT },
  );

  type Look = {
    tick: number;
    self: { x: number; z: number; facing: number; alive: boolean; stunTicks: number };
    foes: { id: string; x: number; z: number; alive: boolean; protectedTicks: number }[];
  };
  type ShotRecord = {
    id: number;
    at: number;
    seen: Vec2;
    velocity: Vec2;
    ticksLeft: number;
    fresh: number;
    before: Look | null;
    after: Look;
    /** When the page first saw it gone (landed, or hit someone). */
    goneAt?: number;
  };
  type HitRecord = {
    at: number;
    tick: number;
    npcId: string;
    hp: [number, number];
    shotId: number | null;
    shotToTarget: number | null;
  };
  type ShotLog = { shots: ShotRecord[]; hits: HitRecord[] };
  const shotLog = async (): Promise<ShotLog> =>
    page.evaluate(() => (window as unknown as { __shots: ShotLog }).__shots);

  /**
   * One shot, worked out from the two looks around it: where it left from (its first sighting
   * moved back along its flight), the tick it was fired in, the direction it flew, where the
   * player faced just before (only if the player stood still from the look before to the
   * shot, so nothing but the shot could turn it), and where `foeId` stood when it was fired
   * (between the two looks, in proportion to the ticks).
   */
  const shotGeometry = (shot: ShotRecord, foeId: string) => {
    const flown = flightTicks(attack) - shot.ticksLeft;
    const from = {
      x: shot.seen.x - shot.velocity.x * TICK_DT * flown,
      z: shot.seen.z - shot.velocity.z * TICK_DT * flown,
    };
    const firedAfterTick = shot.after.tick - flown + 1;
    const dir = Math.atan2(shot.velocity.x, shot.velocity.z);
    const prior = shot.before;
    const a = prior?.foes.find((f) => f.id === foeId);
    const b = shot.after.foes.find((f) => f.id === foeId);
    if (prior === null || a === undefined || b === undefined) return null;
    const share =
      shot.after.tick === prior.tick ? 1 : (firedAfterTick - prior.tick) / (shot.after.tick - prior.tick);
    const foe = { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share };
    return {
      from,
      dir,
      facing: prior.self.facing,
      stoodStill: dist(from, prior.self) < 0.05 && prior.self.alive && prior.self.stunTicks === 0,
      foe,
      foeProtected: a.protectedTicks > 0 || !a.alive || !b.alive,
      distance: dist(from, foe),
      bearing: yawTo(from, foe),
      clearView: segmentWorldT(from, { x: foe.x - from.x, z: foe.z - from.z }, world) === null,
      others: shot.after.foes.filter(
        (f) =>
          f.id !== foeId &&
          f.alive &&
          dist(from, f) <= attack.range &&
          Math.abs(wrap(yawTo(from, f) - prior.self.facing)) < 0.8,
      ).length,
    };
  };
  /**
   * Why a hit does not count as proof (null if it does): its shot must have left while the
   * player stood still, facing OFF_MIN to OFF_MAX radians away from the opponent it hit (well
   * inside aim assist's 35 degrees), with that opponent unprotected, in clear view, alone in
   * the cone, from more than FAR metres; and the shot must have ended within its blast (plus 1 m)
   * of it, somewhere on its path since the page last saw it, as its hp went down.
   */
  const notProof = (log: ShotLog, hit: HitRecord): string | null => {
    const shot = log.shots.find((s) => s.id === hit.shotId);
    if (shot === undefined || hit.shotToTarget === null)
      return 'no shot of the player vanished as it was hit';
    if (hit.shotToTarget > attack.splashRadius + 1)
      return `the shot's path passed ${hit.shotToTarget.toFixed(1)} m away`;
    if (shot.fresh !== 1) return 'two shots between two looks';
    const g = shotGeometry(shot, hit.npcId);
    if (g === null) return 'no look before the shot';
    if (!g.stoodStill) return 'the player moved just before the shot';
    if (g.foeProtected) return 'the opponent was protected';
    if (!g.clearView) return 'something stood in between';
    if (g.others > 0) return 'another character was in the cone';
    if (g.distance <= FAR) return `fired from ${g.distance.toFixed(1)} m`;
    const off = Math.abs(wrap(g.bearing - g.facing));
    if (off < OFF_MIN || off > OFF_MAX) return `facing ${off.toFixed(2)} rad off`;
    return null;
  };
  const proof = (log: ShotLog): HitRecord | undefined => log.hits.find((h) => notProof(log, h) === null);

  // Each try: get 8 to 16 m from the opponent with nothing in between (closer if far, away to
  // 11 m if it comes within 6 m, sideways if a tree or a rock is in the way), turn slowly to
  // face about 22 degrees to one side of it (never straight at it), then let go of the stick
  // and press the attack button for one shot, and see where it lands. Until a shot that counts
  // as proof hits. Standing still facing to its side, an opponent that comes for the player
  // comes straight at it, so its direction barely changes before the shot.
  const frames = await startFrames(page, SHOTS);
  const deadline = Date.now() + 150_000;
  const tries: string[] = [];
  const budget = (ms: number): number => Math.max(1000, Math.min(ms, deadline - Date.now()));
  const story = async (): Promise<string> =>
    `seed ${String(RANGED_SEED)}; tries:\n${tries.join('\n')}\nlog: ${JSON.stringify(await shotLog()).slice(0, 4000)}`;
  const ahead = (from: Vec2, yaw: number, metres: number): Vec2 => ({
    x: from.x + Math.sin(yaw) * metres,
    z: from.z + Math.cos(yaw) * metres,
  });
  let evidence: HitRecord | undefined;
  for (let n = 0; evidence === undefined; n++) {
    if (Date.now() > deadline) throw new Error(`No shot counted as proof within 150 s.\n${await story()}`);
    const side = n % 2 === 0 ? 1 : -1;
    let backingOff = false;
    // 1. Into place (play lets go of the stick when done).
    await play(
      page,
      pad,
      budget(60_000),
      (state, self) => {
        const foe = nearestNpc(state, self.position);
        if (foe === null || !self.alive) return { toward: null, magnitude: 0, attack: false };
        const d = dist(foe.position, self.position);
        const toFoe = yawTo(self.position, foe.position);
        if (d < 6) backingOff = true;
        if (d > 11) backingOff = false;
        if (backingOff)
          return { toward: ahead(self.position, toFoe + Math.PI, 6), magnitude: 1, attack: false };
        if (d > 16) return { toward: foe.position, magnitude: 1, attack: false };
        const line = { x: foe.position.x - self.position.x, z: foe.position.z - self.position.z };
        if (segmentWorldT(self.position, line, world) !== null)
          return {
            toward: ahead(self.position, toFoe + side * (Math.PI / 2), 6),
            magnitude: 1,
            attack: false,
          };
        const off = side * wrap(self.facing - toFoe);
        const ready = d >= 8 && off >= OFF_MIN + 0.03 && off <= OFF_MAX - 0.05;
        if (ready && foe.protectedTicks === 0 && self.stunTicks === 0) return { done: true };
        return { toward: ahead(self.position, toFoe + side * OFF, 8), magnitude: 0.12, attack: false };
      },
      () =>
        `Never 8 to 16 m from an opponent in clear view, facing ${String(OFF)} rad to its side.\n${tries.join('\n')}`,
    );
    // 2. Press the attack button until a new shot flies (play has let go of the stick).
    const shotsBefore = (await shotLog()).shots.length;
    await pad.attack(true);
    await waitUntil(async () => (await shotLog()).shots.length > shotsBefore, 5000);
    await pad.attack(false);
    // 3. Wait until the page saw it land (a 20 m flight takes 1.4 s of game time); judge the try.
    const fired = (await shotLog()).shots[shotsBefore];
    if (fired === undefined) {
      tries.push(`try ${String(n)}: no shot`);
      continue;
    }
    await waitUntil(
      async () => (await shotLog()).shots.find((r) => r.id === fired.id)?.goneAt !== undefined,
      10_000,
    );
    const log = await shotLog();
    evidence = proof(log);
    const hit = log.hits.find((h) => h.shotId === fired.id);
    tries.push(
      `try ${String(n)}: shot ${String(fired.id)} ${hit === undefined ? 'missed' : `hit ${hit.npcId}: ${notProof(log, hit) ?? 'counts'}`}`,
    );
  }

  // What the proof shows. The shot hurt the opponent, from more than FAR metres away (no
  // sword or hammer reaches 2.1 m).
  const log = await shotLog();
  const told = await story();
  const shot = log.shots.find((s) => s.id === evidence.shotId);
  const g = shot === undefined ? null : shotGeometry(shot, evidence.npcId);
  if (shot === undefined || g === null) throw new Error(`the proof lost its shot: ${told}`);
  expect(evidence.hp[0] - evidence.hp[1], told).toBeGreaterThan(0);
  expect(g.distance, told).toBeGreaterThan(FAR);
  // Aim assist: without it a shot leaves exactly along the facing. This one left turned away
  // from where the player faced, to the opponent's side, and closer to it than the facing was.
  const turn = wrap(g.dir - g.facing);
  const toward = wrap(g.bearing - g.facing);
  expect(Math.abs(turn), `turned by aim assist: ${told}`).toBeGreaterThan(0.05);
  expect(Math.sign(turn), `turned to the opponent's side: ${told}`).toBe(Math.sign(toward));
  expect(Math.abs(wrap(g.dir - g.bearing)), `toward the opponent: ${told}`).toBeLessThan(Math.abs(toward));
  test.info().annotations.push({
    type: 'shot',
    description: `${weapon.nameHe}: ${String(tries.length)} tries (${tries.map((t) => t.replace(/^try \d+: /, '')).join('; ')}); proof: from ${g.distance.toFixed(1)} m, facing ${Math.abs(toward).toFixed(2)} rad off, shot ${Math.abs(wrap(g.dir - g.bearing)).toFixed(2)} rad off; hp ${String(evidence.hp[0])} -> ${String(evidence.hp[1])}`,
  });

  // Pictures: the shot in flight (the first frame stamped after it was first seen), and the
  // moment after it landed.
  await frames.save('85-shot-in-flight', shot.at, null);
  await frames.save('86-shot-hit', evidence.at + 500, null);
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
  const found = await walkTo(page, pad, item, 60_000, 'The teleport', (self) => self.hasTeleport);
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
  // The checks on the arrival use the state that showed it, not one read later.
  const seen: { self: Character | null } = { self: null };
  await expect
    .poll(
      async () => {
        seen.self = me(await gameState(page));
        return dist(seen.self.position, goal);
      },
      { message: `the player did not arrive near ${where(goal)}` },
    )
    .toBeLessThan(1);
  const there = seen.self;
  if (there === null) throw new Error('no state seen');
  expect(dist(there.position, from)).toBeGreaterThan(20);
  expect(there.teleportCooldownTicks).toBeGreaterThan(0);
  // The corner map shows the recharge, a ring and the seconds left, matching the game's own
  // count (read in the same moment, one frame of lag allowed).
  const recharge = await page.evaluate(() => {
    const state = (window as unknown as { __island: { getState(): GameState | null } }).__island.getState();
    const self = state?.characters.find((c) => c.kind === 'player');
    return {
      ticks: self?.teleportCooldownTicks ?? 0,
      mode: document.querySelector('[data-testid="map-button"]')?.getAttribute('data-teleport') ?? null,
      seconds: document.querySelector('.map-teleport-seconds')?.textContent ?? null,
    };
  });
  expect(recharge.ticks, JSON.stringify(recharge)).toBeGreaterThan(TICK_RATE);
  expect(recharge.mode, JSON.stringify(recharge)).toBe('cooling');
  expect(
    Math.abs(Number(recharge.seconds) - Math.ceil(recharge.ticks / TICK_RATE)),
    JSON.stringify(recharge),
  ).toBeLessThanOrEqual(1);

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

  // The arrival was announced.
  const arrived = (await toastsSince(page, tappedAt)).find(
    (n) => n.value === toastText(STRINGS.toasts.teleported),
  );
  expect(arrived, JSON.stringify(await toastsSince(page, tappedAt))).toBeDefined();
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
    // Walk over coins, nearest first, until one is in the pocket (an opponent may take the
    // nearest one first). The count and the message come from the same records.
    const end = await collectCoins(page, pad, 1, 60_000, seed);
    const got = me(end).coins;
    expect(got).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('hud-coins')).toHaveText(String(got));
    const toasts = await toastsSince(page, walkedAt);
    const toast = toasts.find((n) => n.value === toastText(STRINGS.toasts.coins(got)));
    expect(toast, `toasts: ${JSON.stringify(toasts.map((n) => n.value))}`).toBeDefined();
    await frames.save(`99-${worldId}-coin`, toast?.at ?? Date.now(), toast?.probe ?? null);
    await frames.stop();
  }
  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});
