/**
 * Helpers shared by the browser tests: device layouts, the console-error and privacy
 * (network) guards, the `window.__island` debug handle, and real touch input through the
 * DevTools protocol.
 */
import type { CDPSession, Page } from '@playwright/test';
import type { Character, GameState } from '../src/sim/types';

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
