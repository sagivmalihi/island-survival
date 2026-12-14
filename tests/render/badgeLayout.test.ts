import { describe, expect, it } from 'vitest';
import {
  BADGE_CANVAS,
  BADGE_FONT_PX,
  BADGE_MIN_FONT_PX,
  badgeDistanceScale,
  badgeLayout,
  badgeNearFade,
  badgeOpacity,
  hpColor,
  hpFraction,
} from '../../src/render/badgeLayout';

describe('badge layout', () => {
  it('keeps every part inside the canvas, for short and very long names', () => {
    for (const width of [0, 30, 120, 260, 900, 5000, Number.NaN, -5]) {
      const l = badgeLayout(width);
      const { avatar, plate, name, hp } = l;
      expect(plate.x).toBeGreaterThanOrEqual(0);
      expect(plate.x + plate.w).toBeLessThanOrEqual(BADGE_CANVAS.width);
      expect(avatar.cx - avatar.r).toBeGreaterThanOrEqual(0);
      expect(avatar.cx + avatar.r).toBeLessThanOrEqual(BADGE_CANVAS.width);
      expect(avatar.cy - avatar.r).toBeGreaterThanOrEqual(0);
      expect(avatar.cy + avatar.r).toBeLessThanOrEqual(BADGE_CANVAS.height);
      expect(name.cx - name.maxWidth / 2).toBeGreaterThanOrEqual(plate.x);
      expect(hp.x + hp.w).toBeLessThanOrEqual(avatar.cx - avatar.r + 1);
      expect(hp.y + hp.h).toBeLessThanOrEqual(plate.y + plate.h);
    }
  });

  it('puts the picture on the right, where Hebrew reading starts', () => {
    const l = badgeLayout(150);
    expect(l.avatar.cx).toBeGreaterThan(l.name.cx);
  });

  it('is centred on the canvas', () => {
    const l = badgeLayout(150);
    const left = l.plate.x;
    const right = l.avatar.cx + l.avatar.r;
    expect(left + right).toBeCloseTo(BADGE_CANVAS.width, 6);
  });

  it('shrinks the font for long names, never below the minimum', () => {
    expect(badgeLayout(100).fontPx).toBe(BADGE_FONT_PX);
    const long = badgeLayout(700);
    expect(long.fontPx).toBeLessThan(BADGE_FONT_PX);
    expect(long.fontPx).toBeGreaterThanOrEqual(BADGE_MIN_FONT_PX);
    expect(badgeLayout(10_000).fontPx).toBe(BADGE_MIN_FONT_PX);
  });
});

describe('health bar', () => {
  it('clamps the fraction and survives bad input', () => {
    expect(hpFraction(50, 100)).toBe(0.5);
    expect(hpFraction(150, 100)).toBe(1);
    expect(hpFraction(-5, 100)).toBe(0);
    expect(hpFraction(Number.NaN, 100)).toBe(0);
    expect(hpFraction(10, 0)).toBe(0);
  });

  it('goes green, yellow, red', () => {
    const green = hpColor(1);
    const yellow = hpColor(0.5);
    const red = hpColor(0.1);
    expect(new Set([green, yellow, red]).size).toBe(3);
    expect(hpColor(0.61)).toBe(green);
    expect(hpColor(0.6)).toBe(yellow);
    expect(hpColor(0.31)).toBe(yellow);
    expect(hpColor(0.3)).toBe(red);
  });
});

describe('badge size and fade with distance', () => {
  it('keeps nearby badges at normal size and grows far ones, up to a limit', () => {
    expect(badgeDistanceScale(3)).toBe(1);
    expect(badgeDistanceScale(16)).toBeGreaterThan(1);
    expect(badgeDistanceScale(1000)).toBeLessThan(2);
    expect(badgeDistanceScale(Number.NaN)).toBe(1);
  });

  it('fades far badges out smoothly', () => {
    expect(badgeOpacity(5)).toBe(1);
    expect(badgeOpacity(100)).toBe(0);
    let prev = 1;
    for (let d = 20; d <= 45; d += 0.5) {
      const o = badgeOpacity(d);
      expect(o).toBeLessThanOrEqual(prev);
      expect(prev - o).toBeLessThan(0.08);
      prev = o;
    }
  });
});

describe('badges right in front of the camera', () => {
  it('fade out, so they do not cover the player', () => {
    expect(badgeNearFade(7)).toBe(1);
    expect(badgeNearFade(4.5)).toBe(1);
    expect(badgeNearFade(3.8)).toBeGreaterThan(0);
    expect(badgeNearFade(3.8)).toBeLessThan(1);
    expect(badgeNearFade(2)).toBe(0);
    expect(badgeNearFade(Number.NaN)).toBe(1);
    let prev = 0;
    for (let d = 2; d <= 6; d += 0.1) {
      const f = badgeNearFade(d);
      expect(f).toBeGreaterThanOrEqual(prev);
      prev = f;
    }
  });
});
