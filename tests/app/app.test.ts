import { describe, expect, it } from 'vitest';
import { createFixedStepper } from '../../src/app/fixedStep';
import { readLaunchOptions } from '../../src/app/launchOptions';
import { nextScreen } from '../../src/app/screens';
import { TICK_DT } from '../../src/sim';

describe('fixed-step loop', () => {
  const make = () => createFixedStepper({ tickSeconds: TICK_DT, maxTicksPerFrame: 5, maxFrameSeconds: 0.25 });

  it('runs no tick on the first frame, then one tick per 1/30 s', () => {
    const s = make();
    expect(s.advance(1000)).toBe(0);
    let ticks = 0;
    for (let f = 1; f <= 60; f++) ticks += s.advance(1000 + (f * 1000) / 60);
    expect(ticks).toBe(30);
  });

  it('runs about 30 ticks per second at 120 Hz too, with alpha in [0, 1)', () => {
    const s = make();
    s.advance(0);
    let ticks = 0;
    for (let f = 1; f <= 240; f++) {
      ticks += s.advance((f * 1000) / 120);
      expect(s.alpha()).toBeGreaterThanOrEqual(0);
      expect(s.alpha()).toBeLessThan(1);
    }
    expect(Math.abs(ticks - 60)).toBeLessThanOrEqual(1);
  });

  it('caps a long pause instead of fast-forwarding through it', () => {
    const s = make();
    s.advance(0);
    expect(s.advance(10_000)).toBe(5);
    expect(s.frameSeconds()).toBe(0.25);
    expect(s.alpha()).toBeLessThan(1);
  });
});

describe('screen state machine', () => {
  it('follows home -> play -> gameOver -> home', () => {
    expect(nextScreen('home', 'start')).toBe('play');
    expect(nextScreen('play', 'gameOver')).toBe('gameOver');
    expect(nextScreen('gameOver', 'home')).toBe('home');
  });

  it('refuses jumps that make no sense', () => {
    expect(nextScreen('home', 'gameOver')).toBeNull();
    expect(nextScreen('gameOver', 'start')).toBeNull();
    expect(nextScreen('error', 'start')).toBeNull();
  });

  it('can always get from an error back home', () => {
    expect(nextScreen('play', 'fatal')).toBe('error');
    expect(nextScreen('error', 'home')).toBe('home');
  });
});

describe('launch options', () => {
  it('reads seed and world from the URL', () => {
    expect(readLaunchOptions('?seed=42&world=city')).toEqual({ seed: 42, worldId: 'city' });
  });

  it('ignores junk', () => {
    expect(readLaunchOptions('?seed=abc&world=moon')).toEqual({ seed: null, worldId: null });
    expect(readLaunchOptions('')).toEqual({ seed: null, worldId: null });
  });
});
