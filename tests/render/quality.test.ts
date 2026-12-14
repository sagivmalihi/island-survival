import { describe, expect, it } from 'vitest';
import {
  BUDGET_MS,
  LOWEST_LEVEL,
  MAX_FAILURES,
  QUALITY_LEVELS,
  SETTLE_MS,
  SLOW_LIMIT_MS,
  START_LEVEL,
  UP_AFTER_MS,
  WARMUP_MS,
  createGovernor,
  governFrame,
  qualitySettings,
  resetGovernor,
  upgradeWait,
} from '../../src/render/quality';
import type { Governor } from '../../src/render/quality';

/** Feeds `ms` of frames of `frameMs` each; returns the levels it went through. */
function run(g: Governor, frameMs: number, ms: number): number[] {
  const levels: number[] = [];
  for (let t = 0; t < ms; t += frameMs) {
    if (governFrame(g, frameMs)) levels.push(g.level);
  }
  return levels;
}

/** A governor past its warm-up. */
function warm(level = START_LEVEL): Governor {
  const g = createGovernor(level);
  run(g, 16.7, WARMUP_MS + 50);
  return g;
}

describe('quality levels', () => {
  it('get cheaper at every step', () => {
    for (let i = 1; i < QUALITY_LEVELS.length; i++) {
      const better = QUALITY_LEVELS[i - 1];
      const worse = QUALITY_LEVELS[i];
      if (better === undefined || worse === undefined) throw new Error('missing level');
      expect(worse.pixelRatio).toBeLessThanOrEqual(better.pixelRatio);
      expect(worse.shadowMap).toBeLessThanOrEqual(better.shadowMap);
      expect(worse.decorDensity).toBeLessThanOrEqual(better.decorDensity);
      expect(worse.drawDistance).toBeLessThanOrEqual(better.drawDistance);
      expect(worse.ambience).toBeLessThanOrEqual(better.ambience);
      const cheaper =
        worse.pixelRatio < better.pixelRatio ||
        worse.shadowMap < better.shadowMap ||
        worse.decorDensity < better.decorDensity ||
        worse.drawDistance < better.drawDistance;
      expect(cheaper).toBe(true);
    }
    expect(QUALITY_LEVELS[LOWEST_LEVEL]?.shadowMap).toBe(0);
  });

  it('clamps any level number to a real level', () => {
    expect(qualitySettings(-3)).toBe(QUALITY_LEVELS[0]);
    expect(qualitySettings(99)).toBe(QUALITY_LEVELS[LOWEST_LEVEL]);
    expect(qualitySettings(Number.NaN)).toBe(QUALITY_LEVELS[START_LEVEL]);
  });
});

describe('quality governor', () => {
  it('leaves a device that keeps up at 60 Hz where it is until there has been headroom a while', () => {
    const g = warm();
    expect(run(g, 16.7, UP_AFTER_MS - 500)).toEqual([]);
    expect(g.level).toBe(START_LEVEL);
    expect(run(g, 16.7, 1000)).toEqual([START_LEVEL - 1]);
  });

  it('judges nothing during the warm-up (shader compiles)', () => {
    const g = createGovernor();
    expect(run(g, 900, WARMUP_MS - 1)).toEqual([]);
    expect(g.level).toBe(START_LEVEL);
  });

  it('shrugs off a single hitch', () => {
    const g = warm();
    expect(governFrame(g, 350)).toBe(false);
    expect(run(g, 16.7, 3000)).toEqual([]);
    expect(g.level).toBe(START_LEVEL);
  });

  it('steps down one level at a time while frames stay slow', () => {
    const g = warm();
    // 30 frames a second: over budget, but not hopeless.
    const levels = run(g, 33, SLOW_LIMIT_MS + SETTLE_MS + SLOW_LIMIT_MS + 200);
    expect(levels).toEqual([START_LEVEL + 1, START_LEVEL + 2]);
  });

  it('never steps down past the lowest level', () => {
    const g = warm(LOWEST_LEVEL);
    expect(run(g, 50, 60_000)).toEqual([]);
    expect(g.level).toBe(LOWEST_LEVEL);
  });

  it('does not step down on frames that are slow only now and then', () => {
    const g = warm();
    for (let i = 0; i < 2000; i++) governFrame(g, i % 4 === 0 ? BUDGET_MS * 2 : 14);
    expect(g.level).toBeLessThanOrEqual(START_LEVEL);
  });

  it('goes straight to the lowest level and stays there when every frame takes seconds (software GL)', () => {
    const g = createGovernor();
    const levels: number[] = [];
    for (let i = 0; i < 40; i++) {
      if (governFrame(g, 3300)) levels.push(g.level);
    }
    expect(levels).toEqual([LOWEST_LEVEL]);
    expect(g.level).toBe(LOWEST_LEVEL);
  });

  it('treats a long gap as a pause, not a slow frame', () => {
    const g = warm();
    expect(governFrame(g, 60_000)).toBe(false);
    expect(governFrame(g, 60_000)).toBe(false);
    expect(g.level).toBe(START_LEVEL);
    expect(g.slow).toBe(0);
  });

  it('ignores broken frame times', () => {
    const g = warm();
    for (const bad of [Number.NaN, -5, 0, Infinity]) expect(governFrame(g, bad)).toBe(false);
    expect(g.level).toBe(START_LEVEL);
  });

  it('backs off after a failed upgrade and gives a level up for good after repeated failures', () => {
    const g = warm(2);
    const target = 1;
    let tries = 0;
    // A device that is fast at level 2 but slow at level 1: it tries level 1, fails, waits
    // longer each time, and finally stays at 2.
    for (let i = 0; i < 400_000; i++) {
      const frameMs = g.level <= target ? 30 : 16;
      const before = g.level;
      governFrame(g, frameMs);
      if (before === 2 && g.level === target) tries++;
    }
    expect(tries).toBe(MAX_FAILURES);
    expect(g.level).toBe(2);
    expect(g.ceiling).toBe(2);
    expect(upgradeWait(g, target)).toBeGreaterThan(UP_AFTER_MS);
  });

  it('warms up again after a reset', () => {
    const g = warm();
    resetGovernor(g);
    expect(run(g, 3300, 3300)).toEqual([]);
    expect(g.level).toBe(START_LEVEL);
  });
});
