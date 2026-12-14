/**
 * Generates a World (bounds + obstacles) from the seeded RNG and the world table.
 */
import { worldDef } from './data/worlds';
import type { NumberRange } from './data/worlds';
import { randomRange } from './rng';
import type { RngHolder } from './rng';
import type { Obstacle, World, WorldId } from './types';

/** Space kept between generated obstacles so characters can walk between them. */
const OBSTACLE_GAP = 1.5;

/** Attempts per obstacle before giving up on placing it (keeps generation bounded). */
const PLACE_ATTEMPTS = 30;

function inRange(rng: RngHolder, range: NumberRange): number {
  return randomRange(rng, range.min, range.max);
}

/** Radius of a circle that contains the obstacle (for spacing checks only). */
function outerRadius(o: Obstacle): number {
  return o.kind === 'circle' ? o.radius : Math.hypot(o.halfWidth, o.halfDepth);
}

function tooClose(a: Obstacle, b: Obstacle): boolean {
  const minDist = outerRadius(a) + outerRadius(b) + OBSTACLE_GAP;
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz < minDist * minDist;
}

export function generateWorld(rng: RngHolder, worldId: WorldId): World {
  const def = worldDef(worldId);
  const h = def.halfSize;
  const world: World = {
    id: worldId,
    bounds: { minX: -h, maxX: h, minZ: -h, maxZ: h },
    obstacles: [],
  };

  const tryPlace = (make: () => Obstacle): void => {
    for (let attempt = 0; attempt < PLACE_ATTEMPTS; attempt++) {
      const candidate = make();
      const r = outerRadius(candidate);
      const fromCentre = Math.hypot(candidate.x, candidate.z);
      const insideBounds = Math.abs(candidate.x) + r < h - 1 && Math.abs(candidate.z) + r < h - 1;
      if (
        insideBounds &&
        fromCentre - r > def.spawnClearRadius &&
        !world.obstacles.some((o) => tooClose(o, candidate))
      ) {
        world.obstacles.push(candidate);
        return;
      }
    }
  };

  for (let i = 0; i < def.boxes.count; i++) {
    tryPlace(() => ({
      kind: 'box',
      x: randomRange(rng, -h, h),
      z: randomRange(rng, -h, h),
      halfWidth: inRange(rng, def.boxes.halfSize),
      halfDepth: inRange(rng, def.boxes.halfSize),
      height: inRange(rng, def.boxes.height),
    }));
  }
  for (let i = 0; i < def.circles.count; i++) {
    tryPlace(() => ({
      kind: 'circle',
      x: randomRange(rng, -h, h),
      z: randomRange(rng, -h, h),
      radius: inRange(rng, def.circles.radius),
      height: inRange(rng, def.circles.height),
    }));
  }
  return world;
}
