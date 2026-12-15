/**
 * Fights, coins and game over, in a real browser, through the real player path: the setup
 * screens, then the touch joystick and the attack button of an emulated iPad in landscape,
 * with the normal number of computer characters. What happened is read from
 * `window.__island.getState()` and from the HUD. Screenshots: e2e/screenshots/60-... to 77-...
 * (LOOK at them).
 *
 * Steering: the stick is camera-relative and the camera's yaw lives in src/render, not in the
 * state. With the stick held at angle `beta` from "up", the player walks along world yaw
 * cameraYaw + beta and turns to face that way, so the test reads the camera off the state as
 * cameraYaw = facing - beta, and steers in short pulses (see `play`).
 *
 * Same guards as the smoke test: no console errors, no request other than a same-origin GET
 * of a static file.
 */
import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { KNOCKOUT_COINS, MAX_HP, START_LIVES } from '../src/sim/constants';
import { STARTING_WEAPON } from '../src/sim/data/weapons';
import { STRINGS } from '../src/ui/strings';
import {
  describeCharacter,
  deviceFromEnv,
  dist,
  fingers,
  gameState,
  hpLog,
  hudLog,
  hudNotes,
  hudTimeline,
  me,
  nearestNpc,
  play,
  recordHud,
  sampleHp,
  screen,
  startFrames,
  toastText,
  watchErrors,
  watchNetwork,
  where,
} from './helpers';

test.skip(deviceFromEnv() !== 'ipad', 'The fight tests play on the iPad layout with touch only.');

const SHOTS = 'e2e/screenshots';
// The folder is git-ignored, so on a fresh checkout (CI) this test may be the first to write to it.
mkdirSync(SHOTS, { recursive: true });
const NAME = 'לוחמת';
const OUTFIT = 'unicorn';

/**
 * Seeds, all in the nature world with the normal 6 computer characters. Measured with the
 * sim (same seed, same player): with 105 an idle player is first hit after 19 s; with 10 the
 * nearest coin lies 6.6 m from the start on a clear path, the next one 12 m away; with 198
 * an idle player is first hit after 13 s and knocked out at 17 s, 36 s and 50 s of game time,
 * never picking up a coin.
 */
const FIGHT_SEED = 105;
const COIN_SEED = 10;
const GAME_OVER_SEED = 198;

// ---------- Page flow ----------

/** A plain screenshot, for moments that last (it can take seconds on software WebGL). */
async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** From the home screen through the real setup screens into a game in the nature world. */
async function startGame(page: Page): Promise<void> {
  await page.getByTestId('start-button').tap();
  await expect.poll(() => screen(page)).toBe('selfie');
  await page.getByTestId('name-input').fill(NAME);
  await page.getByTestId('next-button').tap();
  await expect.poll(() => screen(page)).toBe('outfit');
  await page.getByTestId(`outfit-${OUTFIT}`).tap();
  await expect(page.getByTestId(`outfit-${OUTFIT}`)).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('next-button').tap();
  await expect.poll(() => screen(page)).toBe('world');
  await page.getByTestId('world-nature').tap();
  await expect.poll(() => screen(page)).toBe('play');
  await expect(page.getByTestId('hud-player')).toBeVisible();
  await expect(page.getByTestId('hud-name')).toHaveText(NAME);
}

function fullHearts(page: Page): Locator {
  return page.locator('[data-testid="hud-lives"] .heart:not(.lost)');
}

// ---------- Tests ----------

test('the player can win a fight: walk up to an opponent and swing until it is knocked out', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordHud(page);
  await page.goto(`/?seed=${String(FIGHT_SEED)}`);
  await startGame(page);
  const start = await gameState(page);
  expect(start.characters.filter((c) => c.kind === 'npc').length).toBeGreaterThan(0);
  expect(me(start)).toMatchObject({ coins: 0, knockouts: 0 });
  await expect(page.getByTestId('hud-coins')).toHaveText('0');
  await expect(page.getByTestId('hud-knockouts')).toHaveText('0');

  const pad = await fingers(page);
  const frames = await startFrames(page, SHOTS);
  const pictures: Promise<void>[] = [];
  await sampleHp(page);
  let attacking = false;
  let coinsBefore = 0;
  let approachShot = false;
  let hitShot = false;

  const { done: won } = await play(
    page,
    pad,
    150_000,
    (state, self) => {
      if (self.knockouts >= 1) return { done: { state, coinsBefore } };
      coinsBefore = self.coins;
      const foe = nearestNpc(state, self.position);
      if (foe === null) return { toward: null, magnitude: 0, attack: false };
      const d = dist(foe.position, self.position);
      if (!approachShot && d < 6 && self.alive) {
        approachShot = true;
        pictures.push(frames.save('60-fight-approach', Date.now(), null));
      }
      if (!hitShot && d < 3 && foe.hp < MAX_HP && self.alive) {
        hitShot = true;
        pictures.push(frames.save('61-fight-hit', Date.now(), null));
      }
      // Press when close, let go when it got away (a child taps when in reach).
      if (d < 4) attacking = true;
      else if (d > 6) attacking = false;
      // Full speed to close in, slower when near, and only turn to aim when in reach.
      const magnitude = d > 3.5 ? 1 : d > 1.8 ? 0.5 : 0.1;
      return { toward: foe.position, magnitude, attack: attacking };
    },
    (state) => {
      const foe = nearestNpc(state, me(state).position);
      return `No knock-out within 150 s (seed ${String(FIGHT_SEED)}). Nearest opponent: ${foe === null ? 'none' : describeCharacter(foe)}.`;
    },
  );

  // The knock-out was credited, with its coins.
  const after = me(won.state);
  expect(after.knockouts).toBe(1);
  expect(after.coins - won.coinsBefore).toBeGreaterThanOrEqual(KNOCKOUT_COINS);
  // The win message names the one who was knocked out, with the coins it earned.
  const toasts = await hudLog(page, 'toast');
  const hp = await hpLog(page);
  const winText = (name: string): string =>
    toastText(STRINGS.toasts.knockout(name), STRINGS.toasts.coins(KNOCKOUT_COINS));
  const victim = Object.entries(hp).find(
    ([id, c]) => id !== after.id && toasts.some((t) => t.value === winText(c.name)),
  )?.[1];
  const winToast = toasts.find((t) => victim !== undefined && t.value === winText(victim.name));
  const story = `toasts: ${JSON.stringify(toasts.map((t) => t.value))}\nhp: ${JSON.stringify(hp)}`;
  expect(victim, story).toBeDefined();
  if (victim === undefined || winToast === undefined) return;
  // Its hp went down hit by hit, to 0.
  expect(victim.hp.at(-1), story).toBe(0);
  expect(
    victim.hp.some((h) => h > 0 && h < MAX_HP),
    story,
  ).toBe(true);

  // The HUD counts it.
  await expect(page.getByTestId('hud-knockouts')).toHaveText('1');
  await expect
    .poll(
      async () =>
        (await page.getByTestId('hud-coins').textContent()) === String(me(await gameState(page)).coins),
    )
    .toBe(true);
  pictures.push(frames.save('62-fight-won', winToast.at, winToast.probe));
  await Promise.all(pictures);
  await frames.stop();

  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('a coin on the ground is collected by walking over it', async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordHud(page);
  await page.goto(`/?seed=${String(COIN_SEED)}`);
  await startGame(page);

  const start = await gameState(page);
  const before = me(start).coins;
  const coins = start.pickups.filter((p) => p.kind === 'coin');
  const coin = coins.reduce<(typeof coins)[number] | null>(
    (best, p) =>
      best === null || dist(p.position, me(start).position) < dist(best.position, me(start).position)
        ? p
        : best,
    null,
  );
  if (coin === null) throw new Error('no coin lying in the world');
  // A real walk, not a coin that happens to lie under the player.
  expect(dist(coin.position, me(start).position)).toBeGreaterThan(3);
  await expect(page.getByTestId('hud-coins')).toHaveText(String(before));
  await shot(page, '65-coin-ahead');

  const pad = await fingers(page);
  const frames = await startFrames(page, SHOTS);
  // Walks to the coin. If someone else takes it first, on to the nearest one left: what counts
  // is the coin the player was walking to when its count went up.
  let target = coin;
  const { done: end, moves } = await play(
    page,
    pad,
    60_000,
    (state, self) => {
      if (self.coins !== before) return { done: state };
      if (!state.pickups.some((p) => p.id === target.id)) {
        const next = state.pickups
          .filter((p) => p.kind === 'coin')
          .sort((a, b) => dist(a.position, self.position) - dist(b.position, self.position))[0];
        if (next === undefined) return { toward: null, magnitude: 0, attack: false };
        target = next;
      }
      return { toward: target.position, magnitude: 1, attack: false };
    },
    () => `The coin at ${where(target.position)} was not collected within 60 s (seed ${String(COIN_SEED)}).`,
  );

  const gone = coins
    .filter((c) => !end.pickups.some((p) => p.id === c.id))
    .map((c) => `coin ${String(c.id)} at ${where(c.position)}`);
  const story = `player at ${where(me(end).position)}, coins gone: ${gone.join(', ')}\n${moves.join('\n')}`;
  expect(me(end).coins, story).toBe(before + target.amount);
  expect(
    end.pickups.some((p) => p.id === target.id),
    story,
  ).toBe(false);
  await expect(page.getByTestId('hud-coins')).toHaveText(String(before + target.amount));
  const coinToast = (await hudLog(page, 'toast')).find(
    (t) => t.value === toastText(STRINGS.toasts.coins(target.amount)),
  );
  expect(coinToast).toBeDefined();
  await frames.save('66-coin-collected', coinToast?.at ?? Date.now(), coinToast?.probe ?? null);
  await frames.stop();

  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});

test('losing all three lives: knocked out, back, game over, home, and the next game starts fresh', async ({
  page,
  baseURL,
}) => {
  // The player stands still while the computer characters come for it: about 50 s of game
  // time with this seed, plus two trips through the setup screens on software WebGL.
  test.setTimeout(8 * 60_000);
  const errors = watchErrors(page);
  const network = watchNetwork(page, baseURL);
  await recordHud(page);
  await page.goto(`/?seed=${String(GAME_OVER_SEED)}`);
  await startGame(page);
  await expect(fullHearts(page)).toHaveCount(START_LIVES);
  const playerId = me(await gameState(page)).id;
  await sampleHp(page);
  await shot(page, '70-idle-start');
  const frames = await startFrames(page, SHOTS);

  // No finger on the screen from here on. The overlay lasts 3 s, about as long as one round
  // trip to the busy page can take, so what it showed is checked from the record afterwards;
  // here only what lasts (the hearts, the lives).
  // Waits on the lives, which last, not on being knocked out (3 s, which a slow round trip can
  // miss entirely, and then the next knock-out would be taken for this one).
  const alive = async (): Promise<boolean> => me(await gameState(page)).alive;
  const lives = async (): Promise<number> => me(await gameState(page)).lives;
  for (const lost of [1, 2]) {
    const left = START_LIVES - lost;
    await expect.poll(lives, { timeout: 150_000, intervals: [200] }).toBe(left);
    // Knocked out: one heart fewer.
    await expect(fullHearts(page)).toHaveCount(left);
    const overlay = (await hudLog(page, 'countdown')).filter((n) => n.value === '3').at(-1);
    await frames.save(
      `${String(69 + 2 * lost)}-knocked-out-${String(lost)}`,
      overlay?.at ?? Date.now(),
      overlay?.probe ?? null,
      3000,
    );

    // Back in the game: overlay gone, still one heart fewer.
    await expect.poll(alive, { timeout: 30_000, intervals: [200] }).toBe(true);
    await expect(page.getByTestId('knocked-out')).toBeHidden();
    await expect(fullHearts(page)).toHaveCount(left);
    expect(me(await gameState(page)).lives).toBe(left);
    await shot(page, `${String(70 + 2 * lost)}-back-${String(lost)}`);
  }
  // Each time the overlay said so and counted down 3, 2, 1, and each comeback said so.
  const overlayText = `${STRINGS.knockedOut.title} | ${STRINGS.knockedOut.body}`;
  expect(await hudNotes(page, 'overlay')).toEqual([overlayText, overlayText]);
  expect(await hudNotes(page, 'countdown')).toEqual(['3', '2', '1', '3', '2', '1']);
  expect((await hudNotes(page, 'toast')).filter((t) => t === toastText(STRINGS.toasts.respawn))).toHaveLength(
    2,
  );

  // The third knock-out ends the game, but the play screen stays up a moment (2.5 s of game
  // time) saying the lives are over, so the child sees the last poof and the empty hearts.
  await expect.poll(() => screen(page), { timeout: 150_000, intervals: [200] }).toBe('gameOver');
  const lastText = `${STRINGS.knockedOut.lastTitle} | ${STRINGS.knockedOut.lastBody}`;
  const overlays = await hudTimeline(page, 'overlay');
  const last = overlays.findIndex((n) => n.value === lastText);
  const shownFor = (overlays[last + 1]?.at ?? 0) - (overlays[last]?.at ?? 0);
  expect(
    overlays.map((n) => n.value),
    'the knocked-out overlay: twice "back soon", then "no lives left" until the game-over card',
  ).toEqual(['', overlayText, '', overlayText, '', lastText, '']);
  expect(shownFor, 'ms the last overlay stayed up before the game-over card').toBeGreaterThan(2000);
  await frames.save('74-last-life', overlays[last]?.at ?? Date.now(), overlays[last]?.probe ?? null, 2000);
  await frames.stop();
  expect(
    await page.evaluate(() =>
      (window as unknown as { __island: { getState(): unknown } }).__island.getState(),
    ),
  ).toBeNull();
  await expect(page.getByRole('heading', { name: STRINGS.gameOver.title })).toBeVisible();
  await expect(page.locator('.player-tag-name')).toHaveText(NAME);
  await expect(page.getByTestId('gameover-knockouts')).toHaveText('0');
  await expect(page.getByTestId('gameover-coins')).toHaveText('0');
  await expect(page.getByText(STRINGS.gameOver.body)).toBeVisible();
  // The hearts went 3, 2, 1, 0.
  expect(await hudNotes(page, 'hearts')).toEqual(['3', '2', '1', '0']);
  // Knocked out twice and back with full hp each time, and the third time out for good.
  const hp = (await hpLog(page))[playerId]?.hp ?? [];
  expect(
    hp.flatMap((h, i) => (h === 0 ? [hp[i + 1] ?? 'end'] : [])),
    `player hp: ${JSON.stringify(hp)}`,
  ).toEqual([MAX_HP, MAX_HP, 'end']);
  await shot(page, '75-game-over');

  // Home, with the name kept.
  await page.getByTestId('home-button').tap();
  await expect.poll(() => screen(page)).toBe('home');
  await expect(page.getByTestId('home-hello')).toContainText(NAME);
  await shot(page, '76-home-after-game-over');

  // A new game: name and outfit remembered, everything else from zero.
  await page.getByTestId('start-button').tap();
  await expect.poll(() => screen(page)).toBe('selfie');
  await expect(page.getByTestId('name-input')).toHaveValue(NAME);
  await page.getByTestId('next-button').tap();
  await expect.poll(() => screen(page)).toBe('outfit');
  await expect(page.getByTestId(`outfit-${OUTFIT}`)).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('next-button').tap();
  await expect.poll(() => screen(page)).toBe('world');
  await page.getByTestId('world-nature').tap();
  await expect.poll(() => screen(page)).toBe('play');
  const fresh = me(await gameState(page));
  expect(fresh).toMatchObject({
    name: NAME,
    outfitId: OUTFIT,
    lives: START_LIVES,
    hp: MAX_HP,
    coins: 0,
    knockouts: 0,
    weaponId: STARTING_WEAPON,
    inventory: [STARTING_WEAPON],
    alive: true,
  });
  await expect(page.getByTestId('hud-name')).toHaveText(NAME);
  await expect(fullHearts(page)).toHaveCount(START_LIVES);
  await expect(page.getByTestId('hud-coins')).toHaveText('0');
  await expect(page.getByTestId('hud-knockouts')).toHaveText('0');
  await shot(page, '77-new-game');

  expect(errors).toEqual([]);
  expect(network).toEqual([]);
});
