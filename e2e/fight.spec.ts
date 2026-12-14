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
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { CDPSession, Locator, Page } from '@playwright/test';
import { KNOCKOUT_COINS, MAX_HP, START_LIVES } from '../src/sim/constants';
import { STARTING_WEAPON } from '../src/sim/data/weapons';
import type { Character, GameState, Vec2 } from '../src/sim/types';
import { STRINGS } from '../src/ui/strings';
import type { TouchPoint } from './helpers';
import { deviceFromEnv, gameState, screen, touch, watchErrors, watchNetwork } from './helpers';

test.skip(deviceFromEnv() !== 'ipad', 'The fight tests play on the iPad layout with touch only.');

const SHOTS = 'e2e/screenshots';
// The folder is git-ignored, so on a fresh checkout (CI) this test may be the first to write to it.
mkdirSync(SHOTS, { recursive: true });
const NAME = 'לוחמת';
const OUTFIT = 'unicorn';

/**
 * Seeds, all in the nature world with the normal 6 computer characters. Measured with the
 * sim (same seed, same player): with 105 an opponent reaches the centre within seconds (an
 * idle player is first hit after 6 s, and out after 76 s of game time: knocked out at 10 s,
 * 35 s and 76 s, never picking up a coin); with 10 the nearest coin lies 6.6 m from the start
 * on a clear path, the next one 12 m away.
 */
const FIGHT_SEED = 105;
const COIN_SEED = 10;
const GAME_OVER_SEED = 105;

/** Dead zone of the touch stick, as a share of its radius (src/input/joystick.ts). */
const STICK_DEADZONE = 0.12;

// ---------- Small geometry ----------

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Yaw from `from` toward `to`; same convention as Character.facing (0 faces +z). */
function yawTo(from: Vec2, to: Vec2): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function me(state: GameState): Character {
  const p = state.characters.find((c) => c.kind === 'player');
  if (p === undefined) throw new Error('no player character');
  return p;
}

function nearestNpc(state: GameState, from: Vec2): Character | null {
  let best: Character | null = null;
  for (const c of state.characters) {
    if (c.kind !== 'npc' || !c.alive) continue;
    if (best === null || dist(from, c.position) < dist(from, best.position)) best = c;
  }
  return best;
}

function where(p: Vec2): string {
  return `(${p.x.toFixed(1)}, ${p.z.toFixed(1)})`;
}

function describeCharacter(c: Character): string {
  return `${c.id} at ${where(c.position)} hp ${String(c.hp)} lives ${String(c.lives)} ${c.alive ? 'up' : 'out'}`;
}

// ---------- HUD recorder ----------

/**
 * How to recognise an element in a picture of the screen: a few points inside its padding,
 * and its background colour there.
 */
type Probe = { points: { x: number; y: number }[]; rgb: [number, number, number] };

type HudNote = {
  kind: 'toast' | 'hearts' | 'overlay' | 'countdown';
  value: string;
  at: number;
  probe: Probe | null;
};

/**
 * Records, in the page, every change of the toast text, of the full hearts in the HUD and of
 * the knocked-out overlay (its text, and its countdown), with the time and where the message
 * box is. On software WebGL one round trip to the page can take seconds, longer than a toast
 * or the 3 s overlay lasts, so short-lived things are checked from this record, not live.
 * Hearts are read from the mutation records, so the last update before a screen is removed
 * still counts.
 */
async function recordHud(page: Page): Promise<void> {
  await page.addInitScript(() => {
    type Note = { kind: string; value: string; at: number; probe: unknown };
    const log: Note[] = [];
    (window as unknown as { __hudLog: Note[] }).__hudLog = log;
    const last = new Map<string, string>();
    /** Two points in the top and bottom padding of `el`, and its background colour. */
    const probeOf = (el: Element | null): unknown => {
      if (el === null) return null;
      const box = el.getBoundingClientRect();
      const rgb = /rgba?\((\d+), (\d+), (\d+)/.exec(getComputedStyle(el).backgroundColor);
      if (rgb === null || box.width === 0) return null;
      const x = box.left + box.width / 2;
      return {
        points: [
          { x, y: box.top + 7 },
          { x, y: box.bottom - 6 },
        ],
        rgb: [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])],
      };
    };
    const note = (kind: string, value: string, box: Element | null = null): void => {
      if (last.get(kind) === value) return;
      last.set(kind, value);
      log.push({ kind, value, at: Date.now(), probe: value === '' ? null : probeOf(box) });
    };
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target instanceof Element ? r.target : r.target.parentElement;
        const hearts = el?.closest('[data-testid="hud-lives"]');
        if (hearts) note('hearts', String(hearts.querySelectorAll('.heart:not(.lost)').length));
      }
      const toast = document.querySelector<HTMLElement>('[data-testid="toast"]');
      const lines =
        toast === null || toast.hidden || !toast.checkVisibility()
          ? []
          : [...toast.children].filter((c) => !(c as HTMLElement).hidden).map((c) => c.textContent);
      note('toast', lines.join(' | '), toast);
      const knockedOut = document.querySelector<HTMLElement>('[data-testid="knocked-out"]');
      const shown = knockedOut !== null && !knockedOut.hidden && knockedOut.checkVisibility();
      const text = (selector: string): string => document.querySelector(selector)?.textContent ?? '';
      note('overlay', shown ? `${text('.knocked-out-title')} | ${text('.knocked-out-body')}` : '');
      note(
        'countdown',
        shown ? text('[data-testid="respawn-countdown"]') : '',
        document.querySelector('.knocked-out-card'),
      );
    }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
}

async function hudLog(page: Page, kind: HudNote['kind']): Promise<HudNote[]> {
  const log = await page.evaluate(() => (window as unknown as { __hudLog: HudNote[] }).__hudLog);
  return log.filter((n) => n.kind === kind && n.value !== '');
}

async function hudNotes(page: Page, kind: HudNote['kind']): Promise<string[]> {
  return (await hudLog(page, kind)).map((n) => n.value);
}

/** The text a toast shows: its line and, if any, its smaller second line. */
function toastText(text: string, detail: string | null = null): string {
  return detail === null ? text : `${text} | ${detail}`;
}

/** Every hp a character went through, by id, sampled in the page once per frame. */
type HpLog = Record<string, { name: string; hp: number[] }>;

/**
 * Samples the state in the page on every frame and keeps each character's hp as it changes,
 * so a fight is seen hit by hit however slowly the test polls. Stops when the game ends.
 */
async function sampleHp(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as {
      __island: { getState(): GameState | null };
      __hp: Record<string, { name: string; hp: number[] }>;
    };
    w.__hp = {};
    const sample = (): void => {
      const state = w.__island.getState();
      if (state === null) return;
      for (const c of state.characters) {
        const seen = (w.__hp[c.id] ??= { name: c.name, hp: [] });
        if (seen.hp.at(-1) !== c.hp) seen.hp.push(c.hp);
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
}

async function hpLog(page: Page): Promise<HpLog> {
  return page.evaluate(() => (window as unknown as { __hp: HpLog }).__hp);
}

// ---------- Pictures ----------

/**
 * Pictures of the game while it plays. On software WebGL a page.screenshot() takes 1 to 8 s:
 * longer than a 1.8 s message, and long enough to stall the steering. So the browser streams
 * the frames it paints (CDP screencast) and a picture is picked from them afterwards.
 */
type Frames = {
  /**
   * Writes e2e/screenshots/<name>.png: the first frame painted at or after `since` (Date.now()
   * ms) that shows `probe` within `windowMs`, or simply the first frame after `since` if
   * `probe` is null. If no frame showed it, a plain screenshot instead (and a note in the
   * report); the assertions never depend on pictures.
   */
  save(name: string, since: number, probe: Probe | null, windowMs?: number): Promise<void>;
  stop(): Promise<void>;
};

async function frameShows(page: Page, png: string, probe: Probe): Promise<boolean> {
  return page.evaluate(
    async ({ b64, p }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d');
      if (ctx === null) return false;
      ctx.drawImage(bitmap, 0, 0);
      return p.points.every(({ x, y }) => {
        const d = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
        // Boxes are nearly opaque; 24 covers what shows through them.
        return p.rgb.every((v, i) => Math.abs((d[i] ?? 0) - v) <= 24);
      });
    },
    { b64: png, p: probe },
  );
}

async function startFrames(page: Page): Promise<Frames> {
  const cdp = await page.context().newCDPSession(page);
  const frames: { at: number; data: string }[] = [];
  cdp.on('Page.screencastFrame', (frame) => {
    frames.push({ at: (frame.metadata.timestamp ?? Date.now() / 1000) * 1000, data: frame.data });
    // About a minute of frames, not the whole game.
    if (frames.length > 150) frames.shift();
    cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', { format: 'png' });
  return {
    async save(name, since, probe, windowMs = 2500) {
      const path = `${SHOTS}/${name}.png`;
      // A frame can show what was on screen up to about a second before it was stamped, and
      // frames reach the test seconds after they were painted on a busy machine.
      const last = probe === null ? Infinity : since + windowMs + 1000;
      await expect
        .poll(() => frames.at(-1)?.at ?? 0, { timeout: 30_000, message: `no frame painted after ${name}` })
        .toBeGreaterThan(probe === null ? since : last);
      for (const frame of frames.filter((f) => f.at >= since && f.at <= last)) {
        if (probe === null || (await frameShows(page, frame.data, probe))) {
          writeFileSync(path, Buffer.from(frame.data, 'base64'));
          return;
        }
      }
      test.info().annotations.push({
        type: 'picture',
        description: `${name}: no frame showed it; a plain screenshot`,
      });
      await page.screenshot({ path });
    },
    async stop() {
      await cdp.send('Page.stopScreencast');
      await cdp.detach();
    },
  };
}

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

// ---------- Fingers on the glass ----------

type Fingers = {
  /**
   * Holds the stick pushed `magnitude` (0..1) at `beta` radians from "up", counted the way
   * yaw is (so a positive beta pushes left); null lifts the finger.
   */
  stick(push: { beta: number; magnitude: number } | null): Promise<void>;
  /** Puts a second finger on the attack button, or lifts it. */
  attack(down: boolean): Promise<void>;
  liftAll(): Promise<void>;
};

async function fingers(page: Page): Promise<Fingers> {
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const baseBox = await page.locator('.joystick-base').boundingBox();
  const buttonBox = await page.getByTestId('attack').boundingBox();
  if (baseBox === null || buttonBox === null)
    throw new Error('the joystick or the attack button is not on screen');
  const radius = baseBox.width / 2;
  let centre = { x: baseBox.x + radius, y: baseBox.y + radius };
  const button = { x: buttonBox.x + buttonBox.width / 2, y: buttonBox.y + buttonBox.height / 2 };
  let stickAt: TouchPoint | null = null;
  let attackAt: TouchPoint | null = null;
  const down = (): TouchPoint[] => [stickAt, attackAt].filter((p): p is TouchPoint => p !== null);

  const self: Fingers = {
    async stick(push) {
      if (push === null) {
        const lifted = stickAt;
        if (lifted === null) return;
        stickAt = null;
        await touch(cdp, 'touchEnd', [lifted]);
        return;
      }
      if (stickAt === null) {
        stickAt = { id: 1, ...centre };
        await touch(cdp, 'touchStart', down());
        // The floating stick centres itself under the finger (kept on screen near an edge).
        const placed = await page.locator('.joystick-base').boundingBox();
        if (placed !== null) centre = { x: placed.x + placed.width / 2, y: placed.y + placed.height / 2 };
      }
      // A full push goes past the rim (the stick clamps there); a partial one lands on the
      // ramp that starts after the dead zone.
      const reach =
        push.magnitude >= 1
          ? radius * 1.25
          : radius * (STICK_DEADZONE + push.magnitude * (1 - STICK_DEADZONE));
      stickAt = {
        id: 1,
        x: centre.x - Math.sin(push.beta) * reach,
        y: centre.y - Math.cos(push.beta) * reach,
      };
      await touch(cdp, 'touchMove', down());
    },
    async attack(pressed) {
      if (pressed === (attackAt !== null)) return;
      if (pressed) {
        attackAt = { id: 2, ...button };
        await touch(cdp, 'touchStart', down());
        return;
      }
      const lifted = attackAt;
      attackAt = null;
      if (lifted !== null) await touch(cdp, 'touchEnd', [lifted]);
    },
    async liftAll() {
      await self.attack(false);
      await self.stick(null);
    },
  };
  return self;
}

// ---------- The steering loop ----------

/** Heading errors (radians) up to this are walked straight. */
const ON_COURSE = 0.12;
/**
 * A turn pulse pushes the stick this share of the error to the side, at most MAX_PULSE. The
 * camera turns by about the push each frame and a pulse lasts 1 to 3 frames, so a third.
 */
const PULSE_GAIN = 0.35;
const MAX_PULSE = 0.8;
/** With a heading error above this the player turns nearly on the spot, at TURN_PUSH. */
const TURN_ERROR = 0.35;
const TURN_PUSH = 0.15;
/** A target this far round from where the camera looks is walked to directly. */
const BEHIND = 1.75;

/** What to do next: walk toward a point (or stand), and hold the attack button or not. */
type Plan = { toward: Vec2 | null; magnitude: number; attack: boolean };

/** Every ~100 ms `decide` sees the state and returns a Plan, or `done` to stop. */
type Decide<T> = (state: GameState, self: Character) => Plan | { done: T } | Promise<Plan | { done: T }>;

/**
 * Plays with real touches until `decide` says it is done. Fails after `budgetMs` with
 * `describe(state)` and the last moves, instead of hanging.
 *
 * The camera turns to follow the player while the stick is pushed off to one side, so a
 * sideways push held for a while walks the player in circles, and on software WebGL a frame
 * runs up to 15 ticks with one push. So it steers in pulses: a short sideways push turns the
 * player, then the stick goes straight up, which stops the camera turning (the player walks
 * where it looks) and shows exactly where it looks (cameraYaw = facing). Each push is held
 * until the game has run a tick with it. A target behind the camera is walked to directly:
 * walking toward the camera does not turn it.
 */
async function play<T>(
  page: Page,
  pad: Fingers,
  budgetMs: number,
  decide: Decide<T>,
  describe: (state: GameState) => string,
): Promise<{ done: T; moves: string[] }> {
  const deadline = Date.now() + budgetMs;
  let cameraYaw: number | null = null;
  /**
   * The stick as last pushed; `sentAtTick`: the game's tick right after the push; `seen`: a
   * tick has run with it since.
   */
  let held: { beta: number; magnitude: number; sentAtTick: number; seen: boolean } | null = null;
  /** Recent positions (by tick) at full push, to notice being stuck on a rock or a tree. */
  const trail: { tick: number; position: Vec2 }[] = [];
  let detour: { untilTick: number; side: number } | null = null;
  let nextSide = 1;
  const moves: string[] = [];

  for (;;) {
    const state = await gameState(page);
    const self = me(state);
    const plan = await decide(state, self);
    if ('done' in plan) {
      await pad.liftAll();
      return { done: plan.done, moves };
    }
    if (Date.now() > deadline) {
      await pad.liftAll();
      throw new Error(
        `${describe(state)}\nplayer: ${describeCharacter(self)} facing ${self.facing.toFixed(2)}, tick ${String(state.tick)}\n` +
          `last moves:\n${moves.slice(-12).join('\n')}`,
      );
    }

    // The facing shows where the stick sent the player: cameraYaw = facing - beta. Not while
    // in hit-stun (the facing does not change then).
    const acting = self.alive && self.stunTicks === 0;
    if (held !== null && acting && state.tick >= held.sentAtTick + 2) held.seen = true;
    if (held?.seen === true && acting) cameraYaw = wrap(self.facing - held.beta);
    // Before any push, the camera is behind the player.
    cameraYaw ??= self.facing;

    await pad.attack(plan.attack && self.alive);
    if (plan.toward === null || !self.alive) {
      await pad.stick(null);
      held = null;
      trail.length = 0;
    } else {
      let yaw = yawTo(self.position, plan.toward);
      const tick = state.tick;
      if (held?.magnitude === 1 && acting) trail.push({ tick, position: self.position });
      else trail.length = 0;
      while (trail.length > 0 && (trail[0]?.tick ?? tick) < tick - 75) trail.shift();
      const oldest = trail[0];
      if (detour === null && oldest !== undefined && oldest.tick <= tick - 60) {
        // Two seconds at full push and not 1 m further: stuck against something. Side-step
        // for a second, the other way next time.
        if (dist(oldest.position, self.position) < 1) {
          detour = { untilTick: tick + 30, side: nextSide };
          nextSide = -nextSide;
          trail.length = 0;
        }
      }
      if (detour !== null && tick > detour.untilTick) detour = null;
      if (detour !== null) yaw += (detour.side * Math.PI) / 2;

      const error = wrap(yaw - cameraYaw);
      const turning = held !== null && held.beta !== 0 && Math.abs(held.beta) < BEHIND;
      let beta = 0;
      if (Math.abs(error) >= BEHIND) beta = error;
      else if (!turning && Math.abs(error) > ON_COURSE)
        beta = Math.max(-MAX_PULSE, Math.min(MAX_PULSE, error * PULSE_GAIN));
      const magnitude =
        Math.abs(error) > TURN_ERROR && Math.abs(error) < BEHIND
          ? Math.min(plan.magnitude, TURN_PUSH)
          : plan.magnitude;
      const changed =
        held === null || Math.abs(wrap(beta - held.beta)) > 0.05 || held.magnitude !== magnitude;
      if (changed && (held === null || held.seen)) {
        await pad.stick({ beta, magnitude });
        const sentAtTick = await page.evaluate(
          () =>
            (window as unknown as { __island: { getState(): GameState | null } }).__island.getState()?.tick ??
            0,
        );
        held = { beta, magnitude, sentAtTick, seen: false };
      }
      if (moves.at(-1)?.startsWith(`  tick ${String(state.tick)}:`) !== true)
        moves.push(
          `  tick ${String(state.tick)}: at ${where(self.position)} facing ${self.facing.toFixed(2)}, camera ~${cameraYaw.toFixed(2)}, ` +
            `to ${where(plan.toward)} yaw ${yaw.toFixed(2)} beta ${beta.toFixed(2)} push ${String(held?.magnitude ?? 0)}` +
            `${detour === null ? '' : ' (detour)'}${plan.attack ? ' attack' : ''}`,
        );
    }
    await page.waitForTimeout(80);
  }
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
  const frames = await startFrames(page);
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
  const frames = await startFrames(page);
  const { done: end, moves } = await play(
    page,
    pad,
    60_000,
    (state, self) => {
      if (self.coins !== before || !state.pickups.some((p) => p.id === coin.id)) return { done: state };
      return { toward: coin.position, magnitude: 1, attack: false };
    },
    () => `The coin at ${where(coin.position)} was not collected within 60 s (seed ${String(COIN_SEED)}).`,
  );

  const gone = coins
    .filter((c) => !end.pickups.some((p) => p.id === c.id))
    .map((c) => `coin ${String(c.id)} at ${where(c.position)}`);
  const story = `player at ${where(me(end).position)}, coins gone: ${gone.join(', ')}\n${moves.join('\n')}`;
  expect(me(end).coins, story).toBe(before + coin.amount);
  expect(
    end.pickups.some((p) => p.id === coin.id),
    story,
  ).toBe(false);
  await expect(page.getByTestId('hud-coins')).toHaveText(String(before + coin.amount));
  const coinToast = (await hudLog(page, 'toast')).find(
    (t) => t.value === toastText(STRINGS.toasts.coins(coin.amount)),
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
  // The player stands still while the computer characters come for it: about 80 s of game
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
  const frames = await startFrames(page);

  // No finger on the screen from here on. The overlay lasts 3 s, about as long as one round
  // trip to the busy page can take, so what it showed is checked from the record afterwards;
  // here only what lasts (the hearts, the lives).
  const alive = async (): Promise<boolean> => me(await gameState(page)).alive;
  for (const lost of [1, 2]) {
    const left = START_LIVES - lost;
    await expect.poll(alive, { timeout: 150_000, intervals: [200] }).toBe(false);
    // Knocked out: one heart fewer.
    await expect(fullHearts(page)).toHaveCount(left);
    expect(me(await gameState(page)).lives).toBe(left);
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

  // The third knock-out ends the game.
  await expect.poll(() => screen(page), { timeout: 150_000, intervals: [200] }).toBe('gameOver');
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
  // The hearts went 3, 2, 1, 0 (the last one in the same frame as the game over).
  expect(await hudNotes(page, 'hearts')).toEqual(['3', '2', '1', '0']);
  // Knocked out twice and back with full hp each time. (The sampler stops with the game, so it
  // does not see the third 0: that knock-out ends the game in the same frame.)
  const hp = (await hpLog(page))[playerId]?.hp ?? [];
  expect(
    hp.flatMap((h, i) => (h === 0 ? [hp[i + 1]] : [])).slice(0, 2),
    `player hp: ${JSON.stringify(hp)}`,
  ).toEqual([MAX_HP, MAX_HP]);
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
