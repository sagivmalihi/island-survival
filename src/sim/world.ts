/**
 * Generates a World (bounds, obstacles, spawn points) from the seeded RNG and the world table.
 *
 * Every world keeps the centre clear for the players' start. A world with a `forest` entry
 * also gets clearings (open circles whose centres are spawn points), clumps of trees between
 * them and scattered bushes. Obstacles always keep a gap wider than a character between each
 * other and the edge, so every free spot of the map can reach every other one.
 */
import { worldDef } from './data/worlds';
import type { ForestDef, NumberRange, WorldDef } from './data/worlds';
import { random, randomInt, randomRange } from './rng';
import type { RngHolder } from './rng';
import type { CircleLook, Obstacle, Vec2, World, WorldId } from './types';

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

function placeClearings(rng: RngHolder, h: number, forest: ForestDef, clearings: Clearing[]): void {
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

export function generateWorld(rng: RngHolder, worldId: WorldId): World {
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
