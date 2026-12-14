import { describe, expect, it } from 'vitest';
import { cameraFailureKind, canUseCamera } from '../../src/ui/camera';
import { SELFIE_SIZE, centreSquareCrop, downscaleSteps } from '../../src/ui/photo';

describe('centre square crop', () => {
  it('takes the middle of a landscape image', () => {
    expect(centreSquareCrop(1280, 720)).toEqual({ sx: 280, sy: 0, size: 720 });
  });

  it('takes the middle of a portrait image', () => {
    expect(centreSquareCrop(3024, 4032)).toEqual({ sx: 0, sy: 504, size: 3024 });
  });

  it('keeps a square image whole', () => {
    expect(centreSquareCrop(256, 256)).toEqual({ sx: 0, sy: 0, size: 256 });
  });

  it('stays inside the image with odd sizes and fractions', () => {
    for (const [w, h] of [
      [641, 400],
      [400, 641],
      [99.7, 51.2],
      [1, 1],
    ] as const) {
      const c = centreSquareCrop(w, h);
      expect(c.sx).toBeGreaterThanOrEqual(0);
      expect(c.sy).toBeGreaterThanOrEqual(0);
      expect(c.sx + c.size).toBeLessThanOrEqual(Math.floor(w));
      expect(c.sy + c.size).toBeLessThanOrEqual(Math.floor(h));
      expect(Number.isInteger(c.sx) && Number.isInteger(c.sy) && Number.isInteger(c.size)).toBe(true);
    }
  });

  it('gives an empty crop for an empty image', () => {
    expect(centreSquareCrop(0, 480).size).toBe(0);
    expect(centreSquareCrop(-5, 480).size).toBe(0);
  });
});

describe('downscale steps', () => {
  it('halves big photos step by step and ends at the selfie size', () => {
    expect(downscaleSteps(4032, SELFIE_SIZE)).toEqual([2016, 1008, 504, 256]);
    expect(downscaleSteps(720, SELFIE_SIZE)).toEqual([360, 256]);
  });

  it('draws once when there is less than a halving to do', () => {
    expect(downscaleSteps(500, SELFIE_SIZE)).toEqual([256]);
    expect(downscaleSteps(512, SELFIE_SIZE)).toEqual([256]);
    expect(downscaleSteps(256, SELFIE_SIZE)).toEqual([256]);
  });

  it('scales a small picture up in one step', () => {
    expect(downscaleSteps(100, SELFIE_SIZE)).toEqual([256]);
  });

  it('never shrinks by more than half in one step', () => {
    for (const from of [257, 600, 1080, 1920, 4000, 8000]) {
      let prev = from;
      for (const size of downscaleSteps(from, SELFIE_SIZE)) {
        expect(size).toBeGreaterThanOrEqual(Math.floor(prev / 2));
        prev = size;
      }
      expect(prev).toBe(SELFIE_SIZE);
    }
  });
});

describe('camera errors', () => {
  it('tells "no permission" apart from "no camera" and other failures', () => {
    expect(cameraFailureKind('NotAllowedError')).toBe('denied');
    expect(cameraFailureKind('SecurityError')).toBe('denied');
    expect(cameraFailureKind('NotFoundError')).toBe('notFound');
    expect(cameraFailureKind('OverconstrainedError')).toBe('notFound');
    expect(cameraFailureKind('NotReadableError')).toBe('failed');
    expect(cameraFailureKind('')).toBe('failed');
  });

  it('knows when there is no camera API at all (insecure page, old browser)', () => {
    expect(canUseCamera(undefined)).toBe(false);
    expect(canUseCamera({} as MediaDevices)).toBe(false);
  });
});
