import { describe, expect, it } from 'vitest';
import { createGame, WORLD_IDS } from '../../src/sim';
import type { BoxObstacle, CircleObstacle, Obstacle, World } from '../../src/sim/types';
import {
  createGroundField,
  makePaths,
  outsideDistance,
  type GroundStyle,
  type Rgb,
} from '../../src/render/ground';
import { insideObstacle, placeDecor, type DecorLayer } from '../../src/render/decor';
import { fbm, hash01, hashPos, valueNoise } from '../../src/render/hash';
import { MODEL_FRAMES, SIM_LOOKS, obstacleLook, obstacleTransform } from '../../src/render/obstacleLooks';
import { OBSTACLE_MODELS } from '../../src/render/worldModels';

const STYLE: GroundStyle = {
  base: [0.4, 0.7, 0.3],
  baseDark: [0.3, 0.6, 0.2],
  baseLight: [0.5, 0.8, 0.3],
  path: [0.8, 0.6, 0.4],
  pathDark: [0.6, 0.5, 0.3],
  shore: [0.95, 0.85, 0.6],
  shoreWet: [0.8, 0.7, 0.5],
  pathCount: 4,
  pathHalfWidth: 0.85,
  pathWiggle: 1,
  pavement: null,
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
  return createGame({
    seed,
    worldId,
    players: [{ name: 'א', outfitId: 'dress', ownedOutfits: ['dress'] }],
    npcCount: 2,
  }).world;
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

  it('paves the ground round buildings, with a kerb, when the style asks for it', () => {
    const building: Obstacle = {
      kind: 'box',
      x: 10,
      z: 10,
      halfWidth: 3,
      halfDepth: 2,
      height: 8,
      look: 'building',
    };
    const city: World = { ...world, obstacles: [building] };
    const pavement = {
      light: [0.9, 0.88, 0.8],
      dark: [0.85, 0.82, 0.75],
      kerb: [1, 1, 1],
      width: 1.8,
    } as const;
    const paved = createGroundField(city, { ...STYLE, shore: null, pathCount: 0, patchAmount: 0, pavement });
    const plain = createGroundField(city, { ...STYLE, shore: null, pathCount: 0, patchAmount: 0 });
    // Right next to the wall: pavement. Far from it: the same ground either way.
    expect(paved.colorAt(13.5, 10)).not.toEqual(plain.colorAt(13.5, 10));
    expect(paved.colorAt(13.5, 10)[0]).toBeGreaterThan(plain.colorAt(13.5, 10)[0]);
    expect(paved.colorAt(-20, -20)).toEqual(plain.colorAt(-20, -20));
  });

  it('lays straight paths when they should not wiggle', () => {
    const paths = makePaths(b, 4, ground.salt, 0);
    for (const path of paths) {
      const first = path[0];
      const last = path[path.length - 1];
      if (first === undefined || last === undefined) continue;
      for (const p of path) {
        // Every point on the line from the first point to the last.
        const cross = (last.x - first.x) * (p.z - first.z) - (last.z - first.z) * (p.x - first.x);
        expect(Math.abs(cross) / Math.hypot(last.x - first.x, last.z - first.z)).toBeLessThan(1e-6);
      }
    }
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
    const empty: World = {
      ...gameWorld(1),
      bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 },
      obstacles: [],
      spawnPoints: [{ x: 0, z: 0 }],
    };
    expect(() => placeDecor(empty, createGroundField(empty, STYLE), LAYERS)).not.toThrow();
  });
});

describe('obstacle looks', () => {
  const circle = (look: CircleObstacle['look'], radius: number, height: number, x = 3, z = -4): Obstacle => ({
    kind: 'circle',
    x,
    z,
    radius,
    height,
    look,
  });
  const box = (
    look: BoxObstacle['look'],
    halfWidth: number,
    halfDepth: number,
    height: number,
  ): Obstacle => ({
    kind: 'box',
    x: 1,
    z: 2,
    halfWidth,
    halfDepth,
    height,
    look,
  });

  it('picks a model for every obstacle in every world, the same each time', () => {
    for (const id of WORLD_IDS) {
      const world = gameWorld(9, id);
      expect(world.obstacles.length).toBeGreaterThan(0);
      for (const o of world.obstacles) {
        const look = obstacleLook(o, id);
        expect(Object.keys(MODEL_FRAMES)).toContain(look);
        expect(Object.keys(OBSTACLE_MODELS)).toContain(look);
        expect(obstacleLook(o, id)).toBe(look);
        const t = obstacleTransform(o, look);
        for (const v of [t.x, t.z, t.yaw, t.sx, t.sy, t.sz]) expect(Number.isFinite(v)).toBe(true);
        expect(t.sx).toBeGreaterThan(0);
        expect(t.sy).toBeGreaterThan(0);
        expect(t.sz).toBeGreaterThan(0);
      }
    }
  });

  it("follows the sim's look", () => {
    expect(obstacleLook(circle('pine', 0.6, 6))).toBe('pine');
    expect(['roundTree', 'fruitTree']).toContain(obstacleLook(circle('tree', 0.6, 6)));
    expect(obstacleLook(circle('bush', 0.5, 1))).toBe('bush');
    expect(['coral', 'fanCoral']).toContain(obstacleLook(circle('coral', 1, 2)));
    expect(obstacleLook(circle('seaweed', 0.6, 3))).toBe('kelp');
    expect(obstacleLook(circle('post', 0.4, 3))).toBe('post');
    expect(obstacleLook(circle('barrel', 0.5, 1.1))).toBe('barrel');
    expect(obstacleLook(circle('lamp', 0.3, 4))).toBe('lamp');
    expect(['boulder', 'flatRock']).toContain(obstacleLook(box('rock', 1, 1, 1.2)));
    expect(obstacleLook(box('wreck', 2, 1, 2))).toBe('shipwreck');
    expect(obstacleLook(box('wreck', 1.5, 1.4, 2))).toBe('wreckPiece');
    expect(['building', 'ruin']).toContain(obstacleLook(box('building', 4, 3, 8)));
    expect(obstacleLook(box('car', 1, 2, 1.4))).toBe('car');
    expect(obstacleLook(box('crate', 0.6, 0.6, 1))).toBe('crate');
    expect(obstacleLook(box('ruinWall', 0.4, 3, 2))).toBe('ruinWall');
    expect(SIM_LOOKS).toHaveLength(14);
  });

  it('dresses a look for the world it is in', () => {
    expect(obstacleLook(box('rock', 1, 1, 1.2), 'underwater')).toBe('seaRock');
    expect(obstacleLook(box('rock', 1, 1, 1.2), 'nature')).toBe('boulder');
    expect(obstacleLook(circle('post', 0.4, 3), 'city')).toBe('signPost');
    expect(obstacleLook(circle('post', 0.4, 3), 'nature')).toBe('post');
  });

  it('tells corals apart by their shape', () => {
    expect(obstacleLook(circle('coral', 0.8, 2.8))).toBe('tubeCoral');
    expect(obstacleLook(circle('coral', 1.5, 1.1))).toBe('brainCoral');
    const kinds = new Set<string>();
    for (let i = 0; i < 40; i++) kinds.add(obstacleLook(circle('coral', 1.2, 2, i * 2.3, i * -1.9)));
    expect(kinds).toEqual(new Set(['coral', 'fanCoral']));
  });

  it('varies the model within a look by size and place', () => {
    expect(obstacleLook(box('rock', 1.8, 1.5, 0.7))).toBe('flatRock');
    expect(obstacleLook(box('rock', 1, 1, 1.5))).toBe('boulder');
    expect(obstacleLook(box('building', 4, 3, 3))).toBe('ruin');
    expect(obstacleLook(box('building', 4, 3, 9))).toBe('building');
    const trees = new Set<string>();
    for (let i = 0; i < 60; i++) trees.add(obstacleLook(circle('tree', 0.6, 6, i * 3.1, -i * 1.7)));
    expect(trees).toEqual(new Set(['roundTree', 'fruitTree']));
  });

  it('gives a tree a trunk as thick as its collision circle and the right height', () => {
    const o = circle('tree', 0.5, 6);
    const look = obstacleLook(o);
    const frame = MODEL_FRAMES[look];
    const t = obstacleTransform(o, look);
    expect(t.x).toBe(3);
    expect(t.z).toBe(-4);
    expect(frame.shape).toBe('round');
    if (frame.shape !== 'round') return;
    expect(frame.height * t.sy).toBeCloseTo(6, 6);
    // Proportions are kept halfway, so the drawn trunk is within 40% of the collision radius.
    expect(frame.radius * t.sx).toBeGreaterThan(0.5 * 0.6);
    expect(frame.radius * t.sx).toBeLessThan(0.5 * 1.4);
  });

  it('turns a long model to lie along the longer side of its box, still filling it', () => {
    // A car in a box twice as wide (x) as deep: built along z, turned a quarter.
    const wide = box('car', 2, 1, 1.4);
    const t = obstacleTransform(wide, 'car');
    expect(Math.abs(Math.sin(t.yaw))).toBeCloseTo(1, 6);
    expect(t.sz).toBeCloseTo(2, 6);
    expect(t.sx).toBeCloseTo(1, 6);
    // Deeper than wide: no quarter turn.
    const deep = obstacleTransform(box('car', 1, 2, 1.4), 'car');
    expect(Math.abs(Math.sin(deep.yaw))).toBeCloseTo(0, 6);
    expect(deep.sz).toBeCloseTo(2, 6);
    // Short models never turn a quarter (a half turn keeps them in their box).
    const b = obstacleTransform(box('building', 4, 2, 6), 'building');
    expect(Math.abs(Math.sin(b.yaw))).toBeCloseTo(0, 6);
  });

  it('makes a box model fill its box', () => {
    const b = box('building', 3, 5, 6);
    const bt = obstacleTransform(b, obstacleLook(b));
    expect(bt.sx).toBeCloseTo(3, 6);
    expect(bt.sz).toBeCloseTo(5, 6);
    expect(bt.sy).toBeCloseTo(6, 6);
  });
});
