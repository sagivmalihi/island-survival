import { describe, expect, it } from 'vitest';
import { createGame, WORLD_IDS } from '../../src/sim';
import type { Obstacle, World } from '../../src/sim/types';
import {
  createGroundField,
  makePaths,
  outsideDistance,
  type GroundStyle,
  type Rgb,
} from '../../src/render/ground';
import { insideObstacle, placeDecor, type DecorLayer } from '../../src/render/decor';
import { fbm, hash01, hashPos, valueNoise } from '../../src/render/hash';
import { MODEL_FRAMES, obstacleLook, obstacleTransform } from '../../src/render/obstacleLooks';

const STYLE: GroundStyle = {
  base: [0.4, 0.7, 0.3],
  baseDark: [0.3, 0.6, 0.2],
  baseLight: [0.5, 0.8, 0.3],
  path: [0.8, 0.6, 0.4],
  pathDark: [0.6, 0.5, 0.3],
  shore: [0.95, 0.85, 0.6],
  shoreWet: [0.8, 0.7, 0.5],
  pathCount: 4,
  patchAmount: 0.6,
  shade: 0.35,
  island: true,
};

const LAYERS: DecorLayer[] = [
  {
    kind: 'grass',
    cell: 1.5,
    chance: 0.6,
    scale: [0.8, 1.4],
    clearance: 0.2,
    cluster: 0.4,
    clusterSize: 6,
    onPaths: false,
    onShore: false,
  },
  {
    kind: 'flower',
    cell: 1.7,
    chance: 0.4,
    scale: [0.9, 1.4],
    clearance: 0.3,
    cluster: 0.9,
    clusterSize: 7,
    onPaths: false,
    onShore: false,
  },
  {
    kind: 'pebble',
    cell: 5,
    chance: 0.3,
    scale: [0.8, 1.8],
    clearance: 0.3,
    cluster: 0,
    clusterSize: 1,
    onPaths: true,
    onShore: true,
  },
];

function gameWorld(seed: number, worldId: World['id'] = 'nature'): World {
  return createGame({ seed, worldId, players: [{ name: 'א', outfitId: 'dress' }], npcCount: 2 }).world;
}

function inRange01(c: Rgb): boolean {
  return c.every((v) => Number.isFinite(v) && v >= 0 && v <= 1);
}

describe('hash and noise', () => {
  it('is deterministic and stays in 0..1', () => {
    for (let i = 0; i < 200; i++) {
      const h = hash01(i, i * 7 - 3, 11);
      expect(h).toBe(hash01(i, i * 7 - 3, 11));
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
      const n = valueNoise(i * 0.37, i * -0.21, 5);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(1);
      expect(fbm(i * 0.37, i * 0.11, 5)).toBe(fbm(i * 0.37, i * 0.11, 5));
    }
  });

  it('changes with the salt and the position', () => {
    expect(hashPos(1.5, 2.5, 1)).not.toBe(hashPos(1.5, 2.5, 2));
    expect(hashPos(1.5, 2.5, 1)).not.toBe(hashPos(2.5, 1.5, 1));
  });

  it('noise is continuous: nearby points have nearby values', () => {
    for (let i = 0; i < 100; i++) {
      const x = i * 0.73;
      expect(Math.abs(valueNoise(x, 3.1, 9) - valueNoise(x + 0.001, 3.1, 9))).toBeLessThan(0.01);
    }
  });
});

describe('ground', () => {
  const world = gameWorld(3);
  const ground = createGroundField(world, STYLE);
  const b = world.bounds;

  it('is flat inside the play area and slopes down into the sea outside it', () => {
    for (let i = 0; i < 100; i++) {
      const x = b.minX + hash01(i, 1, 0) * (b.maxX - b.minX);
      const z = b.minZ + hash01(i, 2, 0) * (b.maxZ - b.minZ);
      expect(ground.heightAt(x, z)).toBe(0);
    }
    expect(ground.heightAt(b.maxX + 4, 0)).toBeLessThan(0);
    expect(ground.heightAt(b.maxX + 8, 0)).toBeLessThan(ground.heightAt(b.maxX + 4, 0));
  });

  it('never slopes when the world is not an island', () => {
    const flat = createGroundField(world, { ...STYLE, island: false });
    expect(flat.heightAt(b.maxX + 8, b.maxZ + 8)).toBe(0);
  });

  it('gives a valid colour everywhere, the same each time', () => {
    for (let i = 0; i < 300; i++) {
      const x = (hash01(i, 3, 0) - 0.5) * 140;
      const z = (hash01(i, 4, 0) - 0.5) * 140;
      const c = ground.colorAt(x, z);
      expect(inRange01(c)).toBe(true);
      expect(ground.colorAt(x, z)).toEqual(c);
      expect(ground.pathAmount(x, z)).toBeGreaterThanOrEqual(0);
      expect(ground.pathAmount(x, z)).toBeLessThanOrEqual(1);
    }
  });

  it('has a clearing in the middle and paths that reach the edge', () => {
    expect(ground.pathAmount(0, 0)).toBe(1);
    const paths = makePaths(b, 4, ground.salt);
    expect(paths).toHaveLength(4);
    for (const path of paths) {
      const end = path[path.length - 1];
      expect(end).toBeDefined();
      if (end === undefined) continue;
      const toEdge = Math.min(end.x - b.minX, b.maxX - end.x, end.z - b.minZ, b.maxZ - end.z);
      expect(toEdge).toBeLessThan(3);
    }
  });

  it('measures distance outside the bounds, zero inside', () => {
    expect(outsideDistance(b, 0, 0)).toBe(0);
    expect(outsideDistance(b, b.maxX + 5, 0)).toBeCloseTo(5, 6);
  });

  it('is the same for the same world, different for another seed', () => {
    const again = createGroundField(gameWorld(3), STYLE);
    const other = createGroundField(gameWorld(4), STYLE);
    expect(again.colorAt(7.3, -12.1)).toEqual(ground.colorAt(7.3, -12.1));
    expect(again.paths).toEqual(ground.paths);
    expect(other.paths).not.toEqual(ground.paths);
  });
});

describe('decoration', () => {
  const world = gameWorld(5);
  const ground = createGroundField(world, STYLE);
  const items = placeDecor(world, ground, LAYERS);

  it('places plenty, deterministically', () => {
    expect(items.length).toBeGreaterThan(500);
    expect(placeDecor(world, createGroundField(gameWorld(5), STYLE), LAYERS)).toEqual(items);
  });

  it('keeps everything inside the play area and out of obstacles', () => {
    const layer = new Map(LAYERS.map((l) => [l.kind, l]));
    for (const item of items) {
      expect(item.x).toBeGreaterThan(world.bounds.minX);
      expect(item.x).toBeLessThan(world.bounds.maxX);
      expect(item.z).toBeGreaterThan(world.bounds.minZ);
      expect(item.z).toBeLessThan(world.bounds.maxZ);
      const clearance = layer.get(item.kind)?.clearance ?? 0;
      expect(world.obstacles.some((o) => insideObstacle(o, item.x, item.z, clearance))).toBe(false);
      expect(item.scale).toBeGreaterThan(0);
      expect(item.tint).toBeGreaterThanOrEqual(0);
      expect(item.tint).toBeLessThan(1);
    }
  });

  it('keeps grass and flowers off the paths, but pebbles may lie there', () => {
    for (const item of items) {
      if (item.kind === 'pebble') continue;
      expect(ground.pathAmount(item.x, item.z)).toBeLessThanOrEqual(0.2);
    }
  });

  it('copes with an empty world', () => {
    const empty: World = { id: 'nature', bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 }, obstacles: [] };
    expect(() => placeDecor(empty, createGroundField(empty, STYLE), LAYERS)).not.toThrow();
  });
});

describe('obstacle looks', () => {
  const circle = (radius: number, height: number): Obstacle => ({
    kind: 'circle',
    x: 3,
    z: -4,
    radius,
    height,
  });

  it('picks a look for every obstacle in every world, the same each time', () => {
    for (const id of WORLD_IDS) {
      const world = gameWorld(9, id);
      expect(world.obstacles.length).toBeGreaterThan(0);
      for (const o of world.obstacles) {
        const look = obstacleLook(o, id);
        expect(Object.keys(MODEL_FRAMES)).toContain(look);
        expect(obstacleLook(o, id)).toBe(look);
        const t = obstacleTransform(o, look);
        for (const v of [t.x, t.z, t.yaw, t.sx, t.sy, t.sz]) expect(Number.isFinite(v)).toBe(true);
        expect(t.sx).toBeGreaterThan(0);
        expect(t.sy).toBeGreaterThan(0);
        expect(t.sz).toBeGreaterThan(0);
      }
    }
  });

  it('chooses from size: tall forest circles are trees, low ones bushes or rocks', () => {
    expect(['pine', 'roundTree', 'fruitTree']).toContain(obstacleLook(circle(0.6, 5), 'nature'));
    expect(['bush', 'boulder', 'flatRock']).toContain(obstacleLook(circle(0.8, 1), 'nature'));
    expect(obstacleLook({ kind: 'box', x: 0, z: 0, halfWidth: 4, halfDepth: 3, height: 8 }, 'city')).toBe(
      'building',
    );
  });

  it('scales a model so its footprint matches the collision size', () => {
    const o = circle(1.2, 4);
    const look = obstacleLook(o, 'nature');
    const frame = MODEL_FRAMES[look];
    const t = obstacleTransform(o, look);
    expect(t.x).toBe(3);
    expect(t.z).toBe(-4);
    if (frame.shape === 'round') expect(frame.height * t.sy).toBeCloseTo(4, 6);
    const box: Obstacle = { kind: 'box', x: 1, z: 2, halfWidth: 3, halfDepth: 5, height: 6 };
    const bt = obstacleTransform(box, obstacleLook(box, 'city'));
    expect(bt.sx).toBeCloseTo(3, 6);
    expect(bt.sz).toBeCloseTo(5, 6);
    expect(bt.sy).toBeCloseTo(6, 6);
  });
});
