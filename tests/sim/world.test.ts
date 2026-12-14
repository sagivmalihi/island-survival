import { describe, expect, it } from 'vitest';
import { CHARACTER_RADIUS, WORLDS, WORLD_IDS, serialize } from '../../src/sim';
import type { CircleObstacle, Obstacle, Vec2, World } from '../../src/sim';
import { overlapsObstacle } from '../../src/sim/collision';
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

describe('the other worlds keep their plain scatter for now', () => {
  it.each(WORLD_IDS.filter((id) => WORLDS[id].forest === null))(
    '%s: one spawn point at the centre',
    (worldId) => {
      const { world } = newGame({ worldId });
      expect(world.spawnPoints).toEqual([{ x: 0, z: 0 }]);
      const def = WORLDS[worldId];
      for (const o of world.obstacles)
        expect(o.look).toBe(o.kind === 'circle' ? def.circles.look : def.boxes.look);
    },
  );

  it.each(WORLD_IDS.filter((id) => WORLDS[id].forest === null))('%s: everything is reachable', (worldId) => {
    const state = newGame({ worldId });
    expect(reachable(state.world).share).toBeGreaterThan(0.999);
  });
});
