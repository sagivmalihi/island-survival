/**
 * Ground-plane collision between round characters and the static world.
 * All functions are pure geometry; the ones named `push…` mutate the position passed in.
 */
import type { BoxObstacle, CircleObstacle, Obstacle, Vec2, World } from './types';

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Moves `pos` out of a circle obstacle so a circle of `radius` at `pos` just touches it. */
function pushOutOfCircle(pos: Vec2, radius: number, o: CircleObstacle): void {
  const dx = pos.x - o.x;
  const dz = pos.z - o.z;
  const minDist = radius + o.radius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return;
  const dist = Math.sqrt(distSq);
  if (dist === 0) {
    // Exactly on the centre: push along +x so the result stays deterministic.
    pos.x = o.x + minDist;
    return;
  }
  pos.x = o.x + (dx / dist) * minDist;
  pos.z = o.z + (dz / dist) * minDist;
}

/** Moves `pos` out of a box obstacle so a circle of `radius` at `pos` just touches it. */
function pushOutOfBox(pos: Vec2, radius: number, o: BoxObstacle): void {
  const minX = o.x - o.halfWidth;
  const maxX = o.x + o.halfWidth;
  const minZ = o.z - o.halfDepth;
  const maxZ = o.z + o.halfDepth;
  const nearestX = clamp(pos.x, minX, maxX);
  const nearestZ = clamp(pos.z, minZ, maxZ);
  const dx = pos.x - nearestX;
  const dz = pos.z - nearestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq > 0) {
    if (distSq >= radius * radius) return;
    const dist = Math.sqrt(distSq);
    pos.x = nearestX + (dx / dist) * radius;
    pos.z = nearestZ + (dz / dist) * radius;
    return;
  }

  // Centre is inside the box: leave through the closest side.
  const toLeft = pos.x - minX;
  const toRight = maxX - pos.x;
  const toBottom = pos.z - minZ;
  const toTop = maxZ - pos.z;
  const smallest = Math.min(toLeft, toRight, toBottom, toTop);
  if (smallest === toLeft) pos.x = minX - radius;
  else if (smallest === toRight) pos.x = maxX + radius;
  else if (smallest === toBottom) pos.z = minZ - radius;
  else pos.z = maxZ + radius;
}

export function pushOutOfObstacle(pos: Vec2, radius: number, obstacle: Obstacle): void {
  if (obstacle.kind === 'circle') pushOutOfCircle(pos, radius, obstacle);
  else pushOutOfBox(pos, radius, obstacle);
}

/** Keeps a circle of `radius` at `pos` inside the world bounds. */
export function clampToBounds(pos: Vec2, radius: number, world: World): void {
  const b = world.bounds;
  pos.x = clamp(pos.x, b.minX + radius, b.maxX - radius);
  pos.z = clamp(pos.z, b.minZ + radius, b.maxZ - radius);
}

/**
 * Moves `pos` to the nearest spot (roughly) where a circle of `radius` overlaps no obstacle
 * and stays in bounds. A few passes settle corners between neighbouring obstacles.
 */
export function resolveAgainstWorld(pos: Vec2, radius: number, world: World): void {
  for (let pass = 0; pass < 3; pass++) {
    for (const obstacle of world.obstacles) {
      pushOutOfObstacle(pos, radius, obstacle);
    }
    clampToBounds(pos, radius, world);
  }
}

/** True if a circle of `radius` at `pos` overlaps the obstacle. Touching does not count. */
export function overlapsObstacle(pos: Vec2, radius: number, o: Obstacle): boolean {
  if (o.kind === 'circle') {
    const dx = pos.x - o.x;
    const dz = pos.z - o.z;
    const minDist = radius + o.radius;
    return dx * dx + dz * dz < minDist * minDist - 1e-9;
  }
  const dx = pos.x - clamp(pos.x, o.x - o.halfWidth, o.x + o.halfWidth);
  const dz = pos.z - clamp(pos.z, o.z - o.halfDepth, o.z + o.halfDepth);
  return dx * dx + dz * dz < radius * radius - 1e-9;
}

/** True if a circle of `radius` at `pos` is inside bounds and touches no obstacle. */
export function isFree(pos: Vec2, radius: number, world: World): boolean {
  const b = world.bounds;
  if (pos.x - radius < b.minX || pos.x + radius > b.maxX) return false;
  if (pos.z - radius < b.minZ || pos.z + radius > b.maxZ) return false;
  return !world.obstacles.some((o) => overlapsObstacle(pos, radius, o));
}
