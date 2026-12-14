import { describe, expect, it } from 'vitest';
import { cameraRelativeToWorld, combineSticks, stickFromOffset } from '../../src/input/vector';

function expectVec(actual: { x: number; z: number }, x: number, z: number): void {
  expect(actual.x).toBeCloseTo(x, 9);
  expect(actual.z).toBeCloseTo(z, 9);
}

describe('cameraRelativeToWorld', () => {
  it('stick up moves along the camera forward', () => {
    expectVec(cameraRelativeToWorld({ x: 0, y: 1 }, 0), 0, 1);
    expectVec(cameraRelativeToWorld({ x: 0, y: 1 }, Math.PI / 2), 1, 0);
  });

  it('stick right moves to the right of the screen', () => {
    // Camera looking along +z: screen right is -x (three.js is right-handed, y up).
    expectVec(cameraRelativeToWorld({ x: 1, y: 0 }, 0), -1, 0);
    // Camera looking along +x: screen right is +z.
    expectVec(cameraRelativeToWorld({ x: 1, y: 0 }, Math.PI / 2), 0, 1);
  });

  it('keeps the stick length', () => {
    const v = cameraRelativeToWorld({ x: 0.3, y: 0.4 }, 1.234);
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(0.5, 9);
  });
});

describe('stickFromOffset', () => {
  it('reads zero inside the deadzone', () => {
    expect(stickFromOffset(5, 0, 60, 0.12)).toEqual({ x: 0, y: 0 });
  });

  it('reads full length at and beyond the rim, with screen y flipped', () => {
    const s = stickFromOffset(0, -100, 60, 0.12);
    expect(s.x).toBeCloseTo(0, 9);
    expect(s.y).toBeCloseTo(1, 9);
  });

  it('ramps smoothly between deadzone and rim', () => {
    const s = stickFromOffset(30, 0, 60, 0);
    expect(s.x).toBeCloseTo(0.5, 9);
  });
});

describe('combineSticks', () => {
  it('adds sources and clamps to length 1', () => {
    const s = combineSticks({ x: 1, y: 0 }, { x: 0, y: 1 });
    expect(Math.hypot(s.x, s.y)).toBeCloseTo(1, 9);
    expect(combineSticks({ x: 0.2, y: 0 }, { x: 0.3, y: 0 })).toEqual({ x: 0.5, y: 0 });
  });
});
