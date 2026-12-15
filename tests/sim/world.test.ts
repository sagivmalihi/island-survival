import { describe, expect, it } from 'vitest';
import { CHARACTER_RADIUS, WORLDS, WORLD_IDS, serialize } from '../../src/sim';
import type { CircleObstacle, Obstacle, Vec2, World } from '../../src/sim';
import { isFree, overlapsObstacle } from '../../src/sim/collision';
import { newGame } from './helpers';

const SEEDS = [1, 2, 3, 42, 1234];

/** Grid cell size for the reachability check, in metres (well under the 0.3 m narrowest passage). */
const CELL = 0.1;

/**
 * Flood fill over the spots a character's centre can occupy, from the first spawn point.
 * Returns a function telling whether a spot was reached, and the share of free cells reached.
 */
function reachable(world: World): { reached: (p: Vec2) => boolean; share: number } {
  const b = world.bounds;
  const cols = Math.round((b.maxX - b.minX) / CELL);
  const rows = Math.round((b.maxZ - b.minZ) / CELL);
  const xs = Array.from({ length: cols }, (_, i) => b.minX + (i + 0.5) * CELL);
  const zs = Array.from({ length: rows }, (_, j) => b.minZ + (j + 0.5) * CELL);
  const outsideX = xs.map((x) => x - CHARACTER_RADIUS < b.minX || x + CHARACTER_RADIUS > b.maxX);
  const blocked = new Uint8Array(cols * rows);
  for (let j = 0; j < rows; j++) {
    const z = zs[j] ?? 0;
    const outsideZ = z - CHARACTER_RADIUS < b.minZ || z + CHARACTER_RADIUS > b.maxZ;
    for (let i = 0; i < cols; i++) if (outsideZ || outsideX[i] === true) blocked[j * cols + i] = 1;
  }
  const extent = (o: Obstacle): number =>
    o.kind === 'circle' ? o.radius : Math.max(o.halfWidth, o.halfDepth);
  for (const o of world.obstacles) {
    const r = extent(o) + CHARACTER_RADIUS;
    const i0 = Math.max(0, Math.floor((o.x - r - b.minX) / CELL));
    const i1 = Math.min(cols - 1, Math.ceil((o.x + r - b.minX) / CELL));
    const j0 = Math.max(0, Math.floor((o.z - r - b.minZ) / CELL));
    const j1 = Math.min(rows - 1, Math.ceil((o.z + r - b.minZ) / CELL));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        if (overlapsObstacle({ x: xs[i] ?? 0, z: zs[j] ?? 0 }, CHARACTER_RADIUS, o))
          blocked[j * cols + i] = 1;
      }
    }
  }
  const cellOf = (p: Vec2): number =>
    Math.floor((p.z - b.minZ) / CELL) * cols + Math.floor((p.x - b.minX) / CELL);
  const seen = new Uint8Array(cols * rows);
  const queue = new Int32Array(cols * rows);
  let tail = 0;
  const visit = (n: number): void => {
    if (seen[n] === 1 || blocked[n] === 1) return;
    seen[n] = 1;
    queue[tail++] = n;
  };
  visit(cellOf(world.spawnPoints[0] ?? { x: 0, z: 0 }));
  for (let head = 0; head < tail; head++) {
    const cell = queue[head] ?? 0;
    const i = cell % cols;
    if (i > 0) visit(cell - 1);
    if (i < cols - 1) visit(cell + 1);
    if (cell >= cols) visit(cell - cols);
    if (cell < cols * (rows - 1)) visit(cell + cols);
  }
  let free = 0;
  for (const cell of blocked) if (cell === 0) free++;
  return { reached: (p) => seen[cellOf(p)] === 1, share: tail / free };
}

function trees(world: World): CircleObstacle[] {
  return world.obstacles.filter(
    (o): o is CircleObstacle => o.kind === 'circle' && (o.look === 'tree' || o.look === 'pine'),
  );
}

describe('nature world: a forest', () => {
  it('is 120 x 120 m, enough to explore with a map', () => {
    const { bounds } = newGame().world;
    expect(bounds).toEqual({ minX: -60, maxX: 60, minZ: -60, maxZ: 60 });
  });

  it.each(SEEDS)('seed %i: many trees, pines among them, some rocks and bushes', (seed) => {
    const { world } = newGame({ seed });
    const looks = world.obstacles.map((o) => o.look);
    expect(trees(world).length).toBeGreaterThanOrEqual(130);
    expect(looks.filter((l) => l === 'pine').length).toBeGreaterThanOrEqual(15);
    expect(looks.filter((l) => l === 'tree').length).toBeGreaterThanOrEqual(15);
    expect(looks.filter((l) => l === 'rock').length).toBeGreaterThanOrEqual(8);
    expect(looks.filter((l) => l === 'bush').length).toBeGreaterThanOrEqual(15);
    for (const o of world.obstacles) expect(o.kind === 'box').toBe(o.look === 'rock');
  });

  it.each(SEEDS)('seed %i: trees grow in clumps with open ground between them', (seed) => {
    const { world } = newGame({ seed });
    const b = world.bounds;
    const size = 10;
    const cols = Math.ceil((b.maxX - b.minX) / size);
    const counts = new Array<number>(cols * cols).fill(0);
    for (const t of trees(world)) {
      const i = Math.min(cols - 1, Math.floor((t.x - b.minX) / size));
      const j = Math.min(cols - 1, Math.floor((t.z - b.minZ) / size));
      counts[j * cols + i] = (counts[j * cols + i] ?? 0) + 1;
    }
    const mean = counts.reduce((a, c) => a + c, 0) / counts.length;
    const variance = counts.reduce((a, c) => a + (c - mean) ** 2, 0) / (counts.length - 1);
    // Trees per 10 m square: variance/mean is about 1 for trees spread at random, well above
    // 1 when they grow in clumps; and many squares are open ground.
    expect(variance / mean).toBeGreaterThan(1.8);
    expect(counts.filter((c) => c === 0).length).toBeGreaterThan(counts.length / 3);
  });

  it.each(SEEDS)('seed %i: spawn points sit in open clearings, the first at the centre', (seed) => {
    const { world } = newGame({ seed });
    expect(world.spawnPoints[0]).toEqual({ x: 0, z: 0 });
    expect(world.spawnPoints.length).toBeGreaterThanOrEqual(6);
    for (const p of world.spawnPoints) {
      for (const o of world.obstacles) expect(overlapsObstacle(p, 5, o)).toBe(false);
    }
  });

  it.each(SEEDS)(
    'seed %i: every free spot, spawn point and coin can be walked to from the centre',
    (seed) => {
      const state = newGame({ seed });
      const { reached, share } = reachable(state.world);
      expect(share).toBeGreaterThan(0.9999);
      for (const p of state.world.spawnPoints) expect(reached(p)).toBe(true);
      for (const c of state.pickups) expect(reached(c.position)).toBe(true);
    },
  );

  it('is the same for the same seed and different for another', () => {
    const world = (seed: number) => serialize({ ...newGame({ seed }), characters: [], pickups: [] });
    expect(world(8)).toBe(world(8));
    expect(world(8)).not.toBe(world(9));
  });
});

/** Free space between two obstacles' shapes (0 or less if they touch or overlap). */
function gap(a: Obstacle, b: Obstacle): number {
  const toShape = (p: Vec2, o: Obstacle): number =>
    o.kind === 'circle'
      ? Math.hypot(p.x - o.x, p.z - o.z) - o.radius
      : Math.hypot(
          Math.max(0, Math.abs(p.x - o.x) - o.halfWidth),
          Math.max(0, Math.abs(p.z - o.z) - o.halfDepth),
        );
  if (a.kind === 'circle') return toShape(a, b) - a.radius;
  if (b.kind === 'circle') return toShape(b, a) - b.radius;
  const gx = Math.abs(a.x - b.x) - a.halfWidth - b.halfWidth;
  const gz = Math.abs(a.z - b.z) - a.halfDepth - b.halfDepth;
  return gx <= 0 && gz <= 0 ? Math.max(gx, gz) : Math.hypot(Math.max(0, gx), Math.max(0, gz));
}

/** Least free space between two obstacles, and between an obstacle and the edge. */
function narrowestGap(world: World): number {
  let least = Infinity;
  const b = world.bounds;
  world.obstacles.forEach((o, i) => {
    const ex = o.kind === 'circle' ? o.radius : o.halfWidth;
    const ez = o.kind === 'circle' ? o.radius : o.halfDepth;
    least = Math.min(least, o.x - ex - b.minX, b.maxX - o.x - ex, o.z - ez - b.minZ, b.maxZ - o.z - ez);
    for (const other of world.obstacles.slice(i + 1)) least = Math.min(least, gap(o, other));
  });
  return least;
}

function countLooks(world: World): Partial<Record<string, number>> {
  const counts: Partial<Record<string, number>> = {};
  for (const o of world.obstacles) counts[o.look] = (counts[o.look] ?? 0) + 1;
  return counts;
}

const LAYOUT_SEEDS = [1, 2, 3];

describe('underwater world: a reef', () => {
  it.each(LAYOUT_SEEDS)(
    'seed %i: the size of the forest, with wrecks, rocks, coral clumps and seaweed',
    (seed) => {
      const { world } = newGame({ seed, worldId: 'underwater' });
      expect(world.bounds).toEqual(newGame().world.bounds);
      const looks = countLooks(world);
      expect(Object.keys(looks).sort()).toEqual(['coral', 'rock', 'seaweed', 'wreck']);
      expect(looks.wreck).toBeGreaterThanOrEqual(2);
      expect(looks.rock).toBeGreaterThanOrEqual(8);
      expect(looks.coral).toBeGreaterThanOrEqual(60);
      expect(looks.seaweed).toBeGreaterThanOrEqual(60);
      for (const o of world.obstacles) expect(o.kind === 'box').toBe(o.look === 'rock' || o.look === 'wreck');
    },
  );

  it.each(LAYOUT_SEEDS)('seed %i: sandy clearings for spawn points, the first at the centre', (seed) => {
    const { world } = newGame({ seed, worldId: 'underwater' });
    expect(world.spawnPoints[0]).toEqual({ x: 0, z: 0 });
    expect(world.spawnPoints.length).toBeGreaterThanOrEqual(6);
    for (const p of world.spawnPoints) {
      for (const o of world.obstacles) expect(overlapsObstacle(p, 5, o)).toBe(false);
    }
  });
});

describe('city world: an abandoned city', () => {
  it.each(LAYOUT_SEEDS)(
    'seed %i: the size of the forest, ruined buildings, walls, cars, lamps, barrels, crates',
    (seed) => {
      const { world } = newGame({ seed, worldId: 'city' });
      expect(world.bounds).toEqual(newGame().world.bounds);
      const looks = countLooks(world);
      expect(Object.keys(looks).sort()).toEqual(['barrel', 'building', 'car', 'crate', 'lamp', 'ruinWall']);
      expect(looks.building).toBeGreaterThanOrEqual(15);
      expect(looks.ruinWall).toBeGreaterThanOrEqual(10);
      expect(looks.car).toBeGreaterThanOrEqual(10);
      expect(looks.lamp).toBeGreaterThanOrEqual(30);
      expect(looks.barrel).toBeGreaterThanOrEqual(10);
      expect(looks.crate).toBeGreaterThanOrEqual(8);
      const circles = new Set(['lamp', 'barrel']);
      for (const o of world.obstacles) expect(o.kind === 'circle').toBe(circles.has(o.look));
    },
  );

  it.each(LAYOUT_SEEDS)('seed %i: open plazas for spawn points, the first at the centre', (seed) => {
    const { world } = newGame({ seed, worldId: 'city' });
    expect(world.spawnPoints[0]).toEqual({ x: 0, z: 0 });
    expect(world.spawnPoints.length).toBeGreaterThanOrEqual(3);
    for (const p of world.spawnPoints) {
      for (const o of world.obstacles) expect(overlapsObstacle(p, 5, o)).toBe(false);
    }
  });

  it.each(LAYOUT_SEEDS)('seed %i: streets and plazas leave room to move and fight', (seed) => {
    const { world } = newGame({ seed, worldId: 'city' });
    const b = world.bounds;
    // Share of the city with 2 m of free ground all around (the forest has about two thirds).
    let spots = 0;
    let roomy = 0;
    for (let x = b.minX + 0.5; x < b.maxX; x += 1) {
      for (let z = b.minZ + 0.5; z < b.maxZ; z += 1) {
        spots += 1;
        if (isFree({ x, z }, 2, world)) roomy += 1;
      }
    }
    expect(roomy / spots).toBeGreaterThan(0.35);
    // Buildings and the rest cover well under half of it.
    let covered = 0;
    for (const o of world.obstacles) {
      covered += o.kind === 'circle' ? Math.PI * o.radius ** 2 : 4 * o.halfWidth * o.halfDepth;
    }
    expect(covered / ((b.maxX - b.minX) * (b.maxZ - b.minZ))).toBeLessThan(0.3);
  });
});

describe('every world', () => {
  it.each(
    WORLD_IDS.filter((id) => WORLDS[id].forest === null).flatMap((id) =>
      LAYOUT_SEEDS.map((seed) => [id, seed] as const),
    ),
  )(
    '%s, seed %i: obstacles keep a gap wider than a character from each other and the edge',
    (worldId, seed) => {
      const { world } = newGame({ seed, worldId });
      expect(narrowestGap(world)).toBeGreaterThan(2 * CHARACTER_RADIUS + 0.2);
    },
  );

  it.each(
    WORLD_IDS.filter((id) => WORLDS[id].forest === null).flatMap((id) =>
      LAYOUT_SEEDS.map((seed) => [id, seed] as const),
    ),
  )(
    '%s, seed %i: every free spot, spawn point, coin and item can be walked to from the centre',
    (worldId, seed) => {
      const state = newGame({ seed, worldId });
      const { reached, share } = reachable(state.world);
      expect(share).toBeGreaterThan(0.9999);
      for (const p of state.world.spawnPoints) expect(reached(p)).toBe(true);
      for (const c of state.pickups) expect(reached(c.position)).toBe(true);
    },
  );

  it.each(WORLD_IDS)('%s: the same for the same seed and different for another', (worldId) => {
    const world = (seed: number) => JSON.stringify(newGame({ seed, worldId }).world);
    expect(world(8)).toBe(world(8));
    expect(world(8)).not.toBe(world(9));
  });
});
