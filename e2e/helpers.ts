/**
 * Helpers shared by the browser tests: device layouts, the console-error and privacy
 * (network) guards, the `window.__island` debug handle, real touch input through the
 * DevTools protocol, and (for the tests that play: fight, shop) a HUD recorder, a frame
 * recorder, two fingers on the glass and a steering loop.
 */
import { writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import type { CDPSession, Page } from '@playwright/test';
import type { Character, GameState, Vec2 } from '../src/sim/types';

// ---------- Devices ----------

export type Device = 'ipad' | 'laptop' | 'phone';

export const DEVICES: Record<Device, { width: number; height: number; touch: boolean; shots: string }> = {
  ipad: { width: 1180, height: 820, touch: true, shots: 'e2e/screenshots' },
  laptop: { width: 1440, height: 900, touch: false, shots: 'e2e/screenshots/laptop' },
  phone: { width: 844, height: 390, touch: true, shots: 'e2e/screenshots/phone' },
};

export function deviceFromEnv(): Device {
  const name = process.env.E2E_DEVICE ?? 'ipad';
  if (name === 'ipad' || name === 'laptop' || name === 'phone') return name;
  throw new Error(`E2E_DEVICE must be ipad, laptop or phone, got ${name}`);
}

// ---------- Watchers ----------

/** Collects console errors and uncaught exceptions; the test fails if any appear. */
export function watchErrors(page: Page): string[] {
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
export function watchNetwork(page: Page, baseURL: string | undefined): string[] {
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

// ---------- The debug handle (window.__island) ----------

export type IslandHandle = { getState(): GameState | null; screen(): string; paused(): boolean };

export async function screen(page: Page): Promise<string> {
  return page.evaluate(() => (window as unknown as { __island: IslandHandle }).__island.screen());
}

export async function paused(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as unknown as { __island: IslandHandle }).__island.paused());
}

export async function gameState(page: Page): Promise<GameState> {
  const state = await page.evaluate(() =>
    (window as unknown as { __island: IslandHandle }).__island.getState(),
  );
  if (state === null) throw new Error('no game running');
  return state;
}

export async function player(page: Page): Promise<Character> {
  const p = (await gameState(page)).characters.find((c) => c.kind === 'player');
  if (p === undefined) throw new Error('no player character');
  return p;
}

export function distance(a: Character, b: Character): number {
  return Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
}

// ---------- Touch ----------

export type TouchPoint = { id: number; x: number; y: number };

/**
 * Real touch events through the DevTools protocol; Chromium turns them into pointer events.
 * touchStart/touchMove list every finger that is down; touchEnd lists the fingers that lift.
 */
export async function touch(
  cdp: CDPSession,
  type: 'touchStart' | 'touchMove' | 'touchEnd',
  points: TouchPoint[],
): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map((p) => ({ id: p.id, x: p.x, y: p.y, radiusX: 10, radiusY: 10, force: 1 })),
  });
}

export async function centreOf(page: Page, selector: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(selector).boundingBox();
  if (box === null) throw new Error(`${selector} is not visible`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Dead zone of the touch stick, as a share of its radius (src/input/joystick.ts). */
const STICK_DEADZONE = 0.12;

// ---------- Small geometry ----------

export function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Yaw from `from` toward `to`; same convention as Character.facing (0 faces +z). */
export function yawTo(from: Vec2, to: Vec2): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function me(state: GameState): Character {
  const p = state.characters.find((c) => c.kind === 'player');
  if (p === undefined) throw new Error('no player character');
  return p;
}

export function nearestNpc(state: GameState, from: Vec2): Character | null {
  let best: Character | null = null;
  for (const c of state.characters) {
    if (c.kind !== 'npc' || !c.alive) continue;
    if (best === null || dist(from, c.position) < dist(from, best.position)) best = c;
  }
  return best;
}

export function where(p: Vec2): string {
  return `(${p.x.toFixed(1)}, ${p.z.toFixed(1)})`;
}

export function describeCharacter(c: Character): string {
  return `${c.id} at ${where(c.position)} hp ${String(c.hp)} lives ${String(c.lives)} ${c.alive ? 'up' : 'out'}`;
}

// ---------- HUD recorder ----------

/**
 * How to recognise an element in a picture of the screen: a few points inside its padding,
 * and its background colour there.
 */
export type Probe = { points: { x: number; y: number }[]; rgb: [number, number, number] };

export type HudNote = {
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
export async function recordHud(page: Page): Promise<void> {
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
      note(
        'overlay',
        shown ? `${text('.knocked-out-title')} | ${text('.knocked-out-body')}` : '',
        document.querySelector('.knocked-out-card'),
      );
      note(
        'countdown',
        shown ? text('[data-testid="respawn-countdown"]') : '',
        document.querySelector('.knocked-out-card'),
      );
    }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
}

export async function hudLog(page: Page, kind: HudNote['kind']): Promise<HudNote[]> {
  const log = await page.evaluate(() => (window as unknown as { __hudLog: HudNote[] }).__hudLog);
  return log.filter((n) => n.kind === kind && n.value !== '');
}

/** Every change of `kind`, including the moments it went away (value ''), in order. */
export async function hudTimeline(page: Page, kind: HudNote['kind']): Promise<HudNote[]> {
  const log = await page.evaluate(() => (window as unknown as { __hudLog: HudNote[] }).__hudLog);
  return log.filter((n) => n.kind === kind);
}

export async function hudNotes(page: Page, kind: HudNote['kind']): Promise<string[]> {
  return (await hudLog(page, kind)).map((n) => n.value);
}

/** The text a toast shows: its line and, if any, its smaller second line. */
export function toastText(text: string, detail: string | null = null): string {
  return detail === null ? text : `${text} | ${detail}`;
}

/** Every hp a character went through, by id, sampled in the page once per frame. */
export type HpLog = Record<string, { name: string; hp: number[] }>;

/**
 * Samples the state in the page on every frame and keeps each character's hp as it changes,
 * so a fight is seen hit by hit however slowly the test polls. Stops when the game ends.
 */
export async function sampleHp(page: Page): Promise<void> {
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

export async function hpLog(page: Page): Promise<HpLog> {
  return page.evaluate(() => (window as unknown as { __hp: HpLog }).__hp);
}

// ---------- Pictures ----------

/**
 * Pictures of the game while it plays. On software WebGL a page.screenshot() takes 1 to 8 s:
 * longer than a 1.8 s message, and long enough to stall the steering. So the browser streams
 * the frames it paints (CDP screencast) and a picture is picked from them afterwards.
 */
export type Frames = {
  /**
   * Writes <dir>/<name>.png: the first frame painted at or after `since` (Date.now()
   * ms) that shows `probe` within `windowMs`, or simply the first frame after `since` if
   * `probe` is null. If no frame showed it, a plain screenshot instead (and a note in the
   * report). It never fails and never waits more than about 5 s for frames plus 15 s for the
   * screenshot: the assertions never depend on pictures.
   */
  save(name: string, since: number, probe: Probe | null, windowMs?: number): Promise<void>;
  stop(): Promise<void>;
};

export async function frameShows(page: Page, png: string, probe: Probe): Promise<boolean> {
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

/**
 * Checks `check` every `intervalMs` until it holds (true) or `timeoutMs` has passed (false).
 * Unlike `expect.poll`, running out of time is an answer, not a failure.
 */
export async function waitUntil(
  check: () => boolean | Promise<boolean>,
  timeoutMs: number,
  intervalMs = 100,
): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return true;
    if (Date.now() > end) return false;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

export async function startFrames(page: Page, dir: string): Promise<Frames> {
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
      const path = `${dir}/${name}.png`;
      // A frame can show what was on screen up to about a second before it was stamped, and
      // frames reach the test seconds after they were painted on a busy machine.
      const last = probe === null ? Infinity : since + windowMs + 1000;
      // Wait for the recording to pass the moment we want, but never fail on it: a still screen
      // (the game-over card) paints no new frames, and the frames already recorded may do.
      await waitUntil(() => (frames.at(-1)?.at ?? 0) > (probe === null ? since : last), 5_000);
      for (const frame of frames.filter((f) => f.at >= since && f.at <= last)) {
        const shows = probe === null || (await frameShows(page, frame.data, probe).catch(() => false));
        if (shows) {
          writeFileSync(path, Buffer.from(frame.data, 'base64'));
          return;
        }
      }
      // Pictures never fail a test: a screenshot of a busy page can time out.
      const plain = await page
        .screenshot({ path, timeout: 15_000 })
        .then(() => 'a plain screenshot')
        .catch((error: unknown) => `no picture (${String(error).split('\n')[0] ?? ''})`);
      test.info().annotations.push({ type: 'picture', description: `${name}: no frame showed it; ${plain}` });
    },
    async stop() {
      await cdp.send('Page.stopScreencast').catch(() => undefined);
      await cdp.detach().catch(() => undefined);
    },
  };
}

// ---------- Fingers on the glass ----------

export type Fingers = {
  /**
   * Holds the stick pushed `magnitude` (0..1) at `beta` radians from "up", counted the way
   * yaw is (so a positive beta pushes left); null lifts the finger.
   */
  stick(push: { beta: number; magnitude: number } | null): Promise<void>;
  /** Puts a second finger on the attack button, or lifts it. */
  attack(down: boolean): Promise<void>;
  liftAll(): Promise<void>;
};

export async function fingers(page: Page): Promise<Fingers> {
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
export type Plan = { toward: Vec2 | null; magnitude: number; attack: boolean };

/** Every ~100 ms `decide` sees the state and returns a Plan, or `done` to stop. */
export type Decide<T> = (
  state: GameState,
  self: Character,
) => Plan | { done: T } | Promise<Plan | { done: T }>;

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
export async function play<T>(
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
