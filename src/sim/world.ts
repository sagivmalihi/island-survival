/**
 * Generates a World (bounds, obstacles, spawn points) from the seeded RNG and the world table.
 *
 * Each world has its own generator (GENERATORS below): the forest (clearings, clumps of trees,
 * bushes, lone trees and rocks), the reef (sandy clearings, wrecks, coral clumps, seaweed
 * forests, lone corals and rocks) and the city (a loose grid of blocks with ruined buildings
 * and broken walls, open plazas, cars, lamps, barrels and crates in the streets).
 *
 * Every world keeps the centre clear for the players' start, and its spawn points in open
 * ground. Obstacles always keep a gap wider than a character between each other and the edge,
 * so every free spot of the map can reach every other one (tests/sim/world.test.ts floods it).
 */
import { CITY, REEF, worldDef } from './data/worlds';
import type { CircleClumpsDef, ForestDef, NumberRange, WorldDef } from './data/worlds';
import { random, randomInt, randomPick, randomRange } from './rng';
import type { RngHolder } from './rng';
import type {
  BoxLook,
  BoxObstacle,
  CircleLook,
  CircleObstacle,
  Obstacle,
  Vec2,
  World,
  WorldId,
} from './types';

/** Space kept between scattered obstacles in worlds without a forest entry. */
const OBSTACLE_GAP = 1.5;
/** Space kept between a scattered obstacle and the edge in worlds without a forest entry. */
const EDGE_MARGIN = 1;

/** Attempts per obstacle before giving up on placing it (keeps generation bounded). */
const PLACE_ATTEMPTS = 30;
/** Attempts per tree inside a clump (a full clump simply ends up with fewer trees). */
const CLUMP_TREE_ATTEMPTS = 10;
/** Attempts per clearing before giving up on it. */
const CLEARING_ATTEMPTS = 40;
/** Clearings stay at least this far from the edge, in metres. */
const CLEARING_EDGE_MARGIN = 4;

type Clearing = { x: number; z: number; radius: number };

function inRange(rng: RngHolder, range: NumberRange): number {
  return randomRange(rng, range.min, range.max);
}

/** Radius of a circle that contains the obstacle (for spacing checks only). */
function outerRadius(o: Obstacle): number {
  return o.kind === 'circle' ? o.radius : Math.hypot(o.halfWidth, o.halfDepth);
}

function tooClose(a: Obstacle, b: Obstacle, gap: number): boolean {
  const minDist = outerRadius(a) + outerRadius(b) + gap;
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz < minDist * minDist;
}

/** Clearing numbers shared by the forest and the reef. */
type ClearingsDef = Pick<ForestDef, 'clearings' | 'clearingGap'>;

function placeClearings(rng: RngHolder, h: number, forest: ClearingsDef, clearings: Clearing[]): void {
  for (let i = 0; i < forest.clearings.count; i++) {
    for (let attempt = 0; attempt < CLEARING_ATTEMPTS; attempt++) {
      const radius = inRange(rng, forest.clearings.radius);
      const limit = h - radius - CLEARING_EDGE_MARGIN;
      const candidate = { x: randomRange(rng, -limit, limit), z: randomRange(rng, -limit, limit), radius };
      const apart = clearings.every(
        (c) => Math.hypot(c.x - candidate.x, c.z - candidate.z) >= c.radius + radius + forest.clearingGap,
      );
      if (apart) {
        clearings.push(candidate);
        break;
      }
    }
  }
}

function treeLook(rng: RngHolder, pineShare: number): CircleLook {
  return random(rng) < pineShare ? 'pine' : 'tree';
}

/** The forest (or, for a world without a forest entry, a plain scatter of its obstacles). */
function generateForest(rng: RngHolder, worldId: WorldId): World {
  const def: WorldDef = worldDef(worldId);
  const forest = def.forest;
  const h = def.halfSize;
  const gap = forest === null ? OBSTACLE_GAP : forest.obstacleGap;
  const edge = forest === null ? EDGE_MARGIN : forest.obstacleGap;

  const clearings: Clearing[] = [{ x: 0, z: 0, radius: def.spawnClearRadius }];
  if (forest !== null) placeClearings(rng, h, forest, clearings);

  const spawnPoints: Vec2[] = clearings.map((c) => ({ x: c.x, z: c.z }));
  const world: World = {
    id: worldId,
    bounds: { minX: -h, maxX: h, minZ: -h, maxZ: h },
    obstacles: [],
    spawnPoints,
  };

  /** Tries `attempts` candidates from `make`; keeps the first that fits. */
  const tryPlace = (attempts: number, make: () => Obstacle): void => {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const candidate = make();
      const r = outerRadius(candidate);
      const insideBounds = Math.abs(candidate.x) + r < h - edge && Math.abs(candidate.z) + r < h - edge;
      if (
        insideBounds &&
        clearings.every((c) => Math.hypot(candidate.x - c.x, candidate.z - c.z) - r > c.radius) &&
        !world.obstacles.some((o) => tooClose(o, candidate, gap))
      ) {
        world.obstacles.push(candidate);
        return;
      }
    }
  };

  for (let i = 0; i < def.boxes.count; i++) {
    tryPlace(PLACE_ATTEMPTS, () => ({
      kind: 'box',
      x: randomRange(rng, -h, h),
      z: randomRange(rng, -h, h),
      halfWidth: inRange(rng, def.boxes.halfSize),
      halfDepth: inRange(rng, def.boxes.halfSize),
      height: inRange(rng, def.boxes.height),
      look: def.boxes.look,
    }));
  }

  if (forest !== null) {
    for (let i = 0; i < forest.clumps.count; i++) {
      const centre = { x: randomRange(rng, -h, h), z: randomRange(rng, -h, h) };
      const clumpRadius = inRange(rng, forest.clumps.radius);
      const trees = randomInt(rng, forest.clumps.trees.min, forest.clumps.trees.max + 1);
      const look = treeLook(rng, forest.pineShare);
      for (let t = 0; t < trees; t++) {
        tryPlace(CLUMP_TREE_ATTEMPTS, () => {
          const angle = random(rng) * Math.PI * 2;
          const dist = clumpRadius * Math.sqrt(random(rng));
          return {
            kind: 'circle',
            x: centre.x + Math.sin(angle) * dist,
            z: centre.z + Math.cos(angle) * dist,
            radius: inRange(rng, def.circles.radius),
            height: inRange(rng, def.circles.height),
            look,
          };
        });
      }
    }
  }

  for (let i = 0; i < def.circles.count; i++) {
    tryPlace(PLACE_ATTEMPTS, () => ({
      kind: 'circle',
      x: randomRange(rng, -h, h),
      z: randomRange(rng, -h, h),
      radius: inRange(rng, def.circles.radius),
      height: inRange(rng, def.circles.height),
      look: forest === null ? def.circles.look : treeLook(rng, forest.pineShare),
    }));
  }

  if (forest !== null) {
    for (let i = 0; i < forest.bushes.count; i++) {
      tryPlace(PLACE_ATTEMPTS, () => ({
        kind: 'circle',
        x: randomRange(rng, -h, h),
        z: randomRange(rng, -h, h),
        radius: inRange(rng, forest.bushes.radius),
        height: inRange(rng, forest.bushes.height),
        look: 'bush',
      }));
    }
  }
  return world;
}

// ---- Exact spacing (reef and city) ----
// The forest spaces obstacles by the circle around each one, which wastes room around long
// boxes; the reef's wrecks and the city's buildings need the exact gap between shapes.

/** Distance from point `p` to the obstacle's shape (0 inside it). */
function distanceToShape(p: Vec2, o: Obstacle): number {
  if (o.kind === 'circle') return Math.max(0, Math.hypot(p.x - o.x, p.z - o.z) - o.radius);
  const dx = Math.max(0, Math.abs(p.x - o.x) - o.halfWidth);
  const dz = Math.max(0, Math.abs(p.z - o.z) - o.halfDepth);
  return Math.hypot(dx, dz);
}

/** Free space between two obstacles, in metres (0 or less if they touch or overlap). */
function gapBetween(a: Obstacle, b: Obstacle): number {
  if (a.kind === 'circle') return distanceToShape(a, b) - a.radius;
  if (b.kind === 'circle') return distanceToShape(b, a) - b.radius;
  const gx = Math.abs(a.x - b.x) - (a.halfWidth + b.halfWidth);
  const gz = Math.abs(a.z - b.z) - (a.halfDepth + b.halfDepth);
  if (gx <= 0 && gz <= 0) return Math.max(gx, gz);
  return Math.hypot(Math.max(0, gx), Math.max(0, gz));
}

/** Half extents of the obstacle along x and z. */
function extents(o: Obstacle): { x: number; z: number } {
  return o.kind === 'circle' ? { x: o.radius, z: o.radius } : { x: o.halfWidth, z: o.halfDepth };
}

/**
 * Tries `attempts` candidates from `make` and keeps the first that keeps `gap` from every
 * obstacle and from the edge and stays out of every clearing. Returns whether one fitted.
 */
type Placer = (attempts: number, make: () => Obstacle) => boolean;

function exactPlacer(world: World, clearings: readonly Clearing[], h: number, gap: number): Placer {
  return (attempts, make) => {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const candidate = make();
      const e = extents(candidate);
      if (Math.abs(candidate.x) + e.x > h - gap || Math.abs(candidate.z) + e.z > h - gap) continue;
      if (clearings.some((c) => distanceToShape(c, candidate) < c.radius)) continue;
      if (world.obstacles.some((o) => gapBetween(o, candidate) < gap)) continue;
      world.obstacles.push(candidate);
      return true;
    }
    return false;
  };
}

function circle(x: number, z: number, radius: number, height: number, look: CircleLook): CircleObstacle {
  return { kind: 'circle', x, z, radius, height, look };
}

function box(
  x: number,
  z: number,
  halfWidth: number,
  halfDepth: number,
  height: number,
  look: BoxLook,
): BoxObstacle {
  return { kind: 'box', x, z, halfWidth, halfDepth, height, look };
}

/** A long box along x or z (a coin flip), from its half length and half width. */
function longBox(
  rng: RngHolder,
  x: number,
  z: number,
  long: number,
  short: number,
  height: number,
  look: BoxLook,
): BoxObstacle {
  return random(rng) < 0.5 ? box(x, z, long, short, height, look) : box(x, z, short, long, height, look);
}

function emptyWorld(worldId: WorldId, h: number, clearings: readonly Clearing[]): World {
  return {
    id: worldId,
    bounds: { minX: -h, maxX: h, minZ: -h, maxZ: h },
    obstacles: [],
    spawnPoints: clearings.map((c) => ({ x: c.x, z: c.z })),
  };
}

/** Round obstacles grown around random centres (coral clumps, seaweed forests). */
function placeClumps(rng: RngHolder, h: number, clumps: CircleClumpsDef, place: Placer): void {
  for (let i = 0; i < clumps.count; i++) {
    const centre = { x: randomRange(rng, -h, h), z: randomRange(rng, -h, h) };
    const clumpRadius = inRange(rng, clumps.radius);
    const members = randomInt(rng, clumps.members.min, clumps.members.max + 1);
    for (let m = 0; m < members; m++) {
      place(CLUMP_TREE_ATTEMPTS, () => {
        const angle = random(rng) * Math.PI * 2;
        const dist = clumpRadius * Math.sqrt(random(rng));
        return circle(
          centre.x + Math.sin(angle) * dist,
          centre.z + Math.cos(angle) * dist,
          inRange(rng, clumps.size),
          inRange(rng, clumps.height),
          clumps.look,
        );
      });
    }
  }
}

/** The world's own scattered lone round and box obstacles (WorldDef.circles and .boxes). */
function scatterLoneObstacles(rng: RngHolder, def: WorldDef, place: Placer): void {
  const h = def.halfSize;
  for (let i = 0; i < def.boxes.count; i++) {
    place(PLACE_ATTEMPTS, () =>
      box(
        randomRange(rng, -h, h),
        randomRange(rng, -h, h),
        inRange(rng, def.boxes.halfSize),
        inRange(rng, def.boxes.halfSize),
        inRange(rng, def.boxes.height),
        def.boxes.look,
      ),
    );
  }
  for (let i = 0; i < def.circles.count; i++) {
    place(PLACE_ATTEMPTS, () =>
      circle(
        randomRange(rng, -h, h),
        randomRange(rng, -h, h),
        inRange(rng, def.circles.radius),
        inRange(rng, def.circles.height),
        def.circles.look,
      ),
    );
  }
}

// ---- The reef ----

/** Sandy clearings, then wrecks, coral clumps and seaweed forests, then lone corals and rocks. */
function generateReef(rng: RngHolder, worldId: WorldId): World {
  const def = worldDef(worldId);
  const h = def.halfSize;
  const clearings: Clearing[] = [{ x: 0, z: 0, radius: def.spawnClearRadius }];
  placeClearings(rng, h, REEF, clearings);
  const world = emptyWorld(worldId, h, clearings);
  const place = exactPlacer(world, clearings, h, REEF.obstacleGap);
  const w = REEF.wrecks;
  for (let i = 0; i < w.count; i++) {
    place(PLACE_ATTEMPTS, () =>
      longBox(
        rng,
        randomRange(rng, -h, h),
        randomRange(rng, -h, h),
        inRange(rng, w.long),
        inRange(rng, w.short),
        inRange(rng, w.height),
        'wreck',
      ),
    );
  }
  for (const clumps of REEF.clumps) placeClumps(rng, h, clumps, place);
  scatterLoneObstacles(rng, def, place);
  return world;
}

// ---- The city ----

/** A street between two rows of blocks: its centre line and width, along one axis. */
type Street = { centre: number; width: number };
type Span = { lo: number; hi: number };

/** Streets between the blocks along one axis, and the blocks' spans between them. */
function cityGrid(rng: RngHolder, h: number): { streets: Street[]; spans: Span[] } {
  const n = CITY.blocksPerSide;
  const pitch = (2 * h) / n;
  const streets: Street[] = [];
  for (let j = 1; j < n; j++) {
    streets.push({
      centre: -h + j * pitch + randomRange(rng, -CITY.jitter, CITY.jitter),
      width: inRange(rng, CITY.streetWidth),
    });
  }
  const spans: Span[] = [];
  for (let i = 0; i < n; i++) {
    const before = streets[i - 1];
    const after = streets[i];
    spans.push({
      lo: before === undefined ? -h + CITY.edgeStreet : before.centre + before.width / 2,
      hi: after === undefined ? h - CITY.edgeStreet : after.centre - after.width / 2,
    });
  }
  return { streets, spans };
}

/** A block's lots: the whole block, two halves (split across its longer side) or four quarters. */
function lotsOf(rng: RngHolder, xs: Span, zs: Span): { xs: Span; zs: Span }[] {
  const r = random(rng);
  const midX = (xs.lo + xs.hi) / 2;
  const midZ = (zs.lo + zs.hi) / 2;
  const halvesX = [
    { lo: xs.lo, hi: midX },
    { lo: midX, hi: xs.hi },
  ];
  const halvesZ = [
    { lo: zs.lo, hi: midZ },
    { lo: midZ, hi: zs.hi },
  ];
  if (r < CITY.oneLot) return [{ xs, zs }];
  if (r < CITY.oneLot + CITY.twoLots) {
    return xs.hi - xs.lo >= zs.hi - zs.lo
      ? halvesX.map((x) => ({ xs: x, zs }))
      : halvesZ.map((z) => ({ xs, zs: z }));
  }
  return halvesX.flatMap((x) => halvesZ.map((z) => ({ xs: x, zs: z })));
}

/** A ruined building filling part of the lot, or (CITY.ruinShare) a few broken walls. */
function buildLot(rng: RngHolder, lot: { xs: Span; zs: Span }, place: Placer): void {
  // Each lot gives up half the gap on every side, so neighbouring lots keep the full gap.
  const inset = CITY.obstacleGap / 2 + 0.01;
  const x0 = lot.xs.lo + inset;
  const x1 = lot.xs.hi - inset;
  const z0 = lot.zs.lo + inset;
  const z1 = lot.zs.hi - inset;
  if (x1 - x0 < 1 || z1 - z0 < 1) return;
  if (random(rng) < CITY.ruinShare) {
    const walls = CITY.ruinWalls;
    const count = randomInt(rng, walls.count.min, walls.count.max + 1);
    for (let i = 0; i < count; i++) {
      place(PLACE_ATTEMPTS, () => {
        // Kept inside its lot, so it never takes a neighbouring lot's room.
        const wall = longBox(
          rng,
          0,
          0,
          inRange(rng, walls.long),
          inRange(rng, walls.thickness),
          1,
          'ruinWall',
        );
        wall.x = randomRange(rng, x0 + wall.halfWidth, Math.max(x0 + wall.halfWidth, x1 - wall.halfWidth));
        wall.z = randomRange(rng, z0 + wall.halfDepth, Math.max(z0 + wall.halfDepth, z1 - wall.halfDepth));
        wall.height = inRange(rng, walls.height);
        return wall;
      });
    }
    return;
  }
  const halfW = ((x1 - x0) * inRange(rng, CITY.buildingFill)) / 2;
  const halfD = ((z1 - z0) * inRange(rng, CITY.buildingFill)) / 2;
  const x = randomRange(rng, x0 + halfW, x1 - halfW);
  const z = randomRange(rng, z0 + halfD, z1 - halfD);
  place(1, () => box(x, z, halfW, halfD, inRange(rng, CITY.buildingHeight), 'building'));
}

/** Lamps along both sides of every street, CITY.lamps.spacing apart; some are gone. */
function placeLamps(
  rng: RngHolder,
  h: number,
  streets: readonly Street[],
  alongX: boolean,
  place: Placer,
): void {
  const lamps = CITY.lamps;
  for (const street of streets) {
    for (const side of [-1, 1]) {
      // 0.9 m into the street from the block's edge: clear of a building flush with the lot.
      const across = street.centre + side * (street.width / 2 - 0.9);
      for (let along = -h + lamps.spacing / 2; along < h; along += lamps.spacing) {
        if (random(rng) < lamps.missing) continue;
        const height = inRange(rng, lamps.height);
        const x = alongX ? along : across;
        const z = alongX ? across : along;
        place(1, () => circle(x, z, lamps.radius, height, 'lamp'));
      }
    }
  }
}

/** A car standing in a street, along it, anywhere across its width. */
function placeCar(
  rng: RngHolder,
  h: number,
  xStreets: readonly Street[],
  zStreets: readonly Street[],
  place: Placer,
): void {
  const cars = CITY.cars;
  place(PLACE_ATTEMPTS, () => {
    // Streets with a constant x run along z, and the other way round.
    const alongZ = random(rng) < 0.5;
    const street = randomPick(rng, alongZ ? xStreets : zStreets);
    const long = inRange(rng, cars.long);
    const short = inRange(rng, cars.short);
    const across = street.centre + randomRange(rng, -1, 1) * Math.max(0, street.width / 2 - short);
    const along = randomRange(rng, -h + long, h - long);
    const height = inRange(rng, cars.height);
    return alongZ
      ? box(across, along, short, long, height, 'car')
      : box(along, across, long, short, height, 'car');
  });
}

/**
 * A loose grid of blocks: the centre block and CITY.plazas others are open plazas (their
 * centres are spawn points, the centre one at the origin); every other block is split into
 * lots, each with a ruined building or broken walls. Then cars and lamps in the streets, then
 * barrels and crates wherever they fit.
 */
function generateCity(rng: RngHolder, worldId: WorldId): World {
  const def = worldDef(worldId);
  const h = def.halfSize;
  const n = CITY.blocksPerSide;
  const gx = cityGrid(rng, h);
  const gz = cityGrid(rng, h);
  const centre = Math.floor(n / 2);
  const plazas = new Set<number>([centre * n + centre]);
  for (let attempt = 0; plazas.size < CITY.plazas + 1 && attempt < 50; attempt++) {
    plazas.add(randomInt(rng, 0, n * n));
  }
  const clearings: Clearing[] = [{ x: 0, z: 0, radius: def.spawnClearRadius }];
  for (const block of [...plazas].sort((a, b) => a - b)) {
    const xs = gx.spans[block % n];
    const zs = gz.spans[Math.floor(block / n)];
    if (block === centre * n + centre || xs === undefined || zs === undefined) continue;
    clearings.push({
      x: (xs.lo + xs.hi) / 2,
      z: (zs.lo + zs.hi) / 2,
      radius: Math.min(xs.hi - xs.lo, zs.hi - zs.lo) / 2 - 0.5,
    });
  }
  const world = emptyWorld(worldId, h, clearings);
  const place = exactPlacer(world, clearings, h, CITY.obstacleGap);
  for (let block = 0; block < n * n; block++) {
    const xs = gx.spans[block % n];
    const zs = gz.spans[Math.floor(block / n)];
    if (plazas.has(block) || xs === undefined || zs === undefined) continue;
    for (const lot of lotsOf(rng, xs, zs)) buildLot(rng, lot, place);
  }
  for (let i = 0; i < CITY.cars.count; i++) placeCar(rng, h, gx.streets, gz.streets, place);
  placeLamps(rng, h, gx.streets, false, place);
  placeLamps(rng, h, gz.streets, true, place);
  scatterLoneObstacles(rng, def, place);
  return world;
}

/** One generator per world: a new world fails typecheck here until it has one. */
const GENERATORS: Record<WorldId, (rng: RngHolder, worldId: WorldId) => World> = {
  nature: generateForest,
  underwater: generateReef,
  city: generateCity,
};

export function generateWorld(rng: RngHolder, worldId: WorldId): World {
  return GENERATORS[worldId](rng, worldId);
}
