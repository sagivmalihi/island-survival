import { describe, expect, it } from 'vitest';
import { followCameraYaw, lerpAngle, wrapAngle } from '../../src/render/angles';

describe('angles', () => {
  it('wraps into (-π, π]', () => {
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI, 9);
    expect(wrapAngle(-Math.PI / 2 - 2 * Math.PI)).toBeCloseTo(-Math.PI / 2, 9);
  });

  it('interpolates the short way round', () => {
    const mid = lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
    expect(Math.abs(wrapAngle(mid))).toBeCloseTo(Math.PI, 9);
  });
});

describe('follow camera', () => {
  it('stays put while the player stands still', () => {
    expect(followCameraYaw(0, 1, false, 0.1)).toBe(0);
  });

  it('swings toward the player when they walk away from the camera', () => {
    const next = followCameraYaw(0, 0.5, true, 0.1);
    expect(next).toBeGreaterThan(0);
    expect(next).toBeLessThanOrEqual(0.5);
  });

  it('does not swing when the player walks sideways or toward the camera', () => {
    expect(followCameraYaw(0, Math.PI / 2, true, 0.1)).toBeCloseTo(0, 9);
    expect(followCameraYaw(0, Math.PI, true, 0.1)).toBeCloseTo(0, 9);
  });

  it('never overshoots', () => {
    expect(followCameraYaw(0, 0.01, true, 1)).toBeCloseTo(0.01, 9);
  });
});
