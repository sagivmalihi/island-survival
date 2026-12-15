/**
 * Adaptive quality: how much the renderer draws, and the governor that picks the level from
 * real frame times. Nobody has measured the game on an iPad yet, so instead of guessing one
 * setting for every device the renderer starts at a sensible level, steps down while frames
 * stay slow, and steps back up, cautiously, when there is headroom.
 *
 * The governor is a pure function of the frame times it is fed (no clock, no DOM), so it is
 * unit-tested frame by frame. index.ts feeds it the wall time between two draw() calls.
 *
 * Rules, in order, for each frame:
 *  1. A gap longer than PAUSE_MS (tab in the background, debugger) is not a frame: forget the
 *     streaks and go on.
 *  2. The first WARMUP_MS of frames after a start or reset are not judged (shaders compile,
 *     textures upload). Nor are the SETTLE_MS after a level change (the change recompiles).
 *  3. Over-budget frames fill a "slow" bucket; frames within budget drain it. A full bucket
 *     (SLOW_LIMIT_MS of slow frames) steps down one level. A single hitch never does.
 *  4. Two hopeless frames in a row (HOPELESS_MS each: software GL, a very old device) go
 *     straight to the lowest level.
 *  5. A long unbroken run of fast frames (UP_AFTER_MS) steps up one level. If the new level
 *     turns out slow within PROBE_MS, that upgrade failed: the next try at that level waits
 *     twice as long, and after MAX_FAILURES it is never tried again this game. So the level
 *     settles instead of see-sawing.
 */

export type QualitySettings = {
  /** Most drawing-buffer pixels per CSS pixel (capped by the device's own ratio). */
  pixelRatio: number;
  /** Sun shadow map size in texels; 0 = no sun shadows (characters keep their blob). */
  shadowMap: number;
  /** 0..1: share of the small decoration (grass, shells, rubble...) drawn. */
  decorDensity: number;
  /** Metres from the camera's focus beyond which decoration and obstacles are not drawn. */
  drawDistance: number;
  /** 0..1: share of the moving ambience (bubbles, fish, light shafts) drawn. */
  ambience: number;
  /** Animated light patterns on the sea floor. */
  caustics: boolean;
};

/** The level a game starts at: everything drawn, a little less sharp than the best. */
const MIDDLE: QualitySettings = {
  pixelRatio: 1.5,
  shadowMap: 1024,
  decorDensity: 1,
  drawDistance: Infinity,
  ambience: 1,
  caustics: true,
};

/** Best first. Index = level. */
export const QUALITY_LEVELS: readonly QualitySettings[] = [
  { pixelRatio: 2, shadowMap: 2048, decorDensity: 1, drawDistance: Infinity, ambience: 1, caustics: true },
  MIDDLE,
  { pixelRatio: 1.25, shadowMap: 0, decorDensity: 0.7, drawDistance: 70, ambience: 0.7, caustics: true },
  { pixelRatio: 1, shadowMap: 0, decorDensity: 0.45, drawDistance: 52, ambience: 0.5, caustics: false },
  { pixelRatio: 0.85, shadowMap: 0, decorDensity: 0.25, drawDistance: 40, ambience: 0.3, caustics: false },
];

export const LOWEST_LEVEL = QUALITY_LEVELS.length - 1;
/** Where a game starts: sharp and shadowed, but not the heaviest. */
export const START_LEVEL = 1;

export function qualitySettings(level: number): QualitySettings {
  const i = Math.min(LOWEST_LEVEL, Math.max(0, Math.round(Number.isFinite(level) ? level : START_LEVEL)));
  return QUALITY_LEVELS[i] ?? MIDDLE;
}

/** A frame slower than this is over budget (below ~45 frames a second). */
export const BUDGET_MS = 22;
/** A frame at most this long shows headroom (a steady 60 Hz frame is 16.7 ms). */
export const FAST_MS = 18;
/** Milliseconds of over-budget frames, net of good ones, that step down one level. */
export const SLOW_LIMIT_MS = 2500;
/** Milliseconds of unbroken fast frames before the first try one level up. */
export const UP_AFTER_MS = 12_000;
/** Frames this slow (under 2.5 a second) are hopeless: two in a row go to the lowest level. */
export const HOPELESS_MS = 400;
/** A gap this long is a pause (background tab), not a frame. */
export const PAUSE_MS = 10_000;
/** Not judged at the start or after reset(). */
export const WARMUP_MS = 2000;
/** Not judged after a level change. */
export const SETTLE_MS = 1000;
/** A step down this soon after a step up means the step up failed. */
export const PROBE_MS = 8000;
/** Failed tries at one level before it is given up for good. */
export const MAX_FAILURES = 2;

export type Governor = {
  /** Current level (0 = best). */
  level: number;
  /** Best level still allowed (raised when an upgrade fails too often). */
  ceiling: number;
  /** Milliseconds of frames judged so far since the start or the last reset. */
  elapsed: number;
  /** Milliseconds left in which frames are not judged. */
  settle: number;
  slow: number;
  fast: number;
  /** Consecutive hopeless frames. */
  hopeless: number;
  /** Milliseconds since the last step up, or Infinity. */
  sinceUp: number;
  /** Failed upgrades per level. */
  failures: number[];
};

export function createGovernor(level: number = START_LEVEL): Governor {
  return {
    level: Math.min(LOWEST_LEVEL, Math.max(0, Math.round(level))),
    ceiling: 0,
    elapsed: 0,
    settle: 0,
    slow: 0,
    fast: 0,
    hopeless: 0,
    sinceUp: Infinity,
    failures: QUALITY_LEVELS.map(() => 0),
  };
}

/** Forget timing (context restored, tab visible again): warm up again before judging. */
export function resetGovernor(g: Governor): void {
  g.elapsed = 0;
  g.settle = 0;
  g.slow = 0;
  g.fast = 0;
  g.hopeless = 0;
}

/** How long fast frames must last before trying `level` (one better than the current one). */
export function upgradeWait(g: Governor, level: number): number {
  return UP_AFTER_MS * 2 ** (g.failures[level] ?? 0);
}

function changeTo(g: Governor, level: number): void {
  g.level = level;
  g.slow = 0;
  g.fast = 0;
  g.hopeless = 0;
  g.settle = SETTLE_MS;
}

function stepDown(g: Governor, to: number): void {
  // Slow again soon after stepping up: that level is too much for this device.
  if (g.sinceUp < PROBE_MS) {
    const tried = g.level;
    g.failures[tried] = (g.failures[tried] ?? 0) + 1;
    if ((g.failures[tried] ?? 0) >= MAX_FAILURES) g.ceiling = Math.max(g.ceiling, tried + 1);
  }
  g.sinceUp = Infinity;
  changeTo(g, Math.min(LOWEST_LEVEL, to));
}

/**
 * Feeds one frame's duration (milliseconds of wall time since the previous frame). Returns
 * true if the level changed.
 */
export function governFrame(g: Governor, frameMs: number): boolean {
  if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > PAUSE_MS) {
    g.slow = 0;
    g.fast = 0;
    g.hopeless = 0;
    return false;
  }
  g.sinceUp += frameMs;
  if (g.elapsed < WARMUP_MS) {
    g.elapsed += frameMs;
    return false;
  }
  g.elapsed += frameMs;
  if (g.settle > 0) {
    g.settle -= frameMs;
    return false;
  }

  if (frameMs >= HOPELESS_MS) {
    // One is a hitch (a shader compiling): judged only if the next one is as bad.
    g.hopeless++;
    g.fast = 0;
    if (g.hopeless >= 2 && g.level < LOWEST_LEVEL) {
      stepDown(g, LOWEST_LEVEL);
      return true;
    }
    return false;
  }
  g.hopeless = 0;

  if (frameMs > BUDGET_MS) {
    g.slow += frameMs;
    g.fast = 0;
  } else {
    g.slow = Math.max(0, g.slow - frameMs);
    g.fast = frameMs <= FAST_MS ? g.fast + frameMs : 0;
  }

  if (g.slow >= SLOW_LIMIT_MS && g.level < LOWEST_LEVEL) {
    stepDown(g, g.level + 1);
    return true;
  }
  const better = g.level - 1;
  if (better >= g.ceiling && g.fast >= upgradeWait(g, better)) {
    changeTo(g, better);
    g.sinceUp = 0;
    return true;
  }
  return false;
}
