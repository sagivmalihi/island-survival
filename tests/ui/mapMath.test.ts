import { describe, expect, it } from 'vitest';
import {
  clampToBounds,
  isInsideBounds,
  mapHeading,
  mapScale,
  mapToWorld,
  worldToMap,
} from '../../src/ui/mapMath';
import type { MapLayout } from '../../src/ui/mapMath';

const SQUARE: MapLayout = {
  bounds: { minX: -40, maxX: 40, minZ: -40, maxZ: 40 },
  width: 180,
  height: 180,
  padding: 10,
};

function close(actual: { x: number; y: number }, x: number, y: number): void {
  expect(actual.x).toBeCloseTo(x, 9);
  expect(actual.y).toBeCloseTo(y, 9);
}

describe('world -> map', () => {
  it('fills the box inside the padding with the whole playable area', () => {
    expect(mapScale(SQUARE)).toBeCloseTo(160 / 80, 9);
    close(worldToMap(SQUARE, { x: -40, z: -40 }), 10, 10);
    close(worldToMap(SQUARE, { x: 40, z: 40 }), 170, 170);
    close(worldToMap(SQUARE, { x: 0, z: 0 }), 90, 90);
  });

  it('is north-up: -z is at the top, +x to the right', () => {
    const north = worldToMap(SQUARE, { x: 0, z: -30 });
    const south = worldToMap(SQUARE, { x: 0, z: 30 });
    const east = worldToMap(SQUARE, { x: 30, z: 0 });
    expect(north.y).toBeLessThan(south.y);
    expect(east.x).toBeGreaterThan(90);
  });

  it('keeps the aspect ratio of a non-square area, centred in the box', () => {
    const wide: MapLayout = {
      bounds: { minX: 0, maxX: 100, minZ: 0, maxZ: 50 },
      width: 200,
      height: 200,
      padding: 0,
    };
    expect(mapScale(wide)).toBeCloseTo(2, 9);
    close(worldToMap(wide, { x: 0, z: 0 }), 0, 50);
    close(worldToMap(wide, { x: 100, z: 50 }), 200, 150);
  });
});

describe('map -> world (for tapping the map to teleport)', () => {
  it('is the exact inverse of world -> map', () => {
    for (const layout of [
      SQUARE,
      { bounds: { minX: -12, maxX: 30, minZ: 5, maxZ: 90 }, width: 240, height: 130, padding: 7 },
    ]) {
      for (const p of [
        { x: layout.bounds.minX, z: layout.bounds.minZ },
        { x: layout.bounds.maxX, z: layout.bounds.maxZ },
        { x: 3.25, z: 17.5 },
        { x: -0.5, z: 60 },
      ]) {
        const back = mapToWorld(layout, worldToMap(layout, p));
        expect(back.x).toBeCloseTo(p.x, 9);
        expect(back.z).toBeCloseTo(p.z, 9);
      }
    }
  });

  it('maps the centre of the map to the centre of the world', () => {
    const p = mapToWorld(SQUARE, { x: 90, y: 90 });
    expect(p.x).toBeCloseTo(0, 9);
    expect(p.z).toBeCloseTo(0, 9);
  });

  it('can tell a tap on the frame (outside the playable area) from one inside', () => {
    const frame = mapToWorld(SQUARE, { x: 2, y: 2 });
    expect(isInsideBounds(SQUARE.bounds, frame)).toBe(false);
    expect(clampToBounds(SQUARE.bounds, frame)).toEqual({ x: -40, z: -40 });
    expect(isInsideBounds(SQUARE.bounds, mapToWorld(SQUARE, { x: 100, y: 30 }))).toBe(true);
  });

  it('does not divide by zero on a zero-sized map', () => {
    const p = mapToWorld({ ...SQUARE, width: 0, height: 0 }, { x: 5, y: 5 });
    expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
  });
});

describe('player arrow heading', () => {
  /** Where an arrow drawn pointing up (0, -1) points after a canvas rotation by `angle`. */
  function arrowDirection(angle: number): { x: number; y: number } {
    return { x: Math.sin(angle), y: -Math.cos(angle) };
  }

  it('points the way the character faces, on the map', () => {
    for (const facing of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.7, 2.9]) {
      // Forward in the world is (sin f, cos f) in (x, z), which is (x, y) on the map.
      close(arrowDirection(mapHeading(facing)), Math.sin(facing), Math.cos(facing));
    }
  });

  it('points down for facing 0 (+z is south) and up for facing pi', () => {
    close(arrowDirection(mapHeading(0)), 0, 1);
    close(arrowDirection(mapHeading(Math.PI)), 0, -1);
  });
});
