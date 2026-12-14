/**
 * Ground-plane collision between round characters and the static world.
 * All functions are pure geometry; the ones named `push…` mutate the position passed in.
 */
import type { Bounds, BoxObstacle, CircleObstacle, Obstacle, Vec2, World } from './types';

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

// ---- Segments (shots in flight, lines of sight) ----
// A segment is the points a + d * t for t in [0, 1]. Each function returns the smallest t at
// which the segment touches the shape (0 if it starts inside), or null if it never does.

/** Where the segment first comes within `radius` of point `c`. */
export function segmentCircleT(a: Vec2, d: Vec2, c: Vec2, radius: number): number | null {
  const fx = a.x - c.x;
  const fz = a.z - c.z;
  const startInside = fx * fx + fz * fz - radius * radius;
  if (startInside <= 0) return 0;
  const dd = d.x * d.x + d.z * d.z;
  const b = fx * d.x + fz * d.z;
  // Not moving, or moving away: it never gets closer than it starts.
  if (dd === 0 || b >= 0) return null;
  const disc = b * b - dd * startInside;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / dd;
  return t <= 1 ? t : null;
}

/** Where the segment first enters the box [minX, maxX] x [minZ, maxZ] (slab method). */
function segmentRectT(
  a: Vec2,
  d: Vec2,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): number | null {
  let enter = 0;
  let exit = 1;
  const axes: [number, number, number, number][] = [
    [a.x, d.x, minX, maxX],
    [a.z, d.z, minZ, maxZ],
  ];
  for (const [start, delta, lo, hi] of axes) {
    if (delta === 0) {
      if (start < lo || start > hi) return null;
      continue;
    }
    const t1 = (lo - start) / delta;
    const t2 = (hi - start) / delta;
    enter = Math.max(enter, Math.min(t1, t2));
    exit = Math.min(exit, Math.max(t1, t2));
    if (enter > exit) return null;
  }
  return enter;
}

/** Where the segment first touches the obstacle. */
export function segmentObstacleT(a: Vec2, d: Vec2, o: Obstacle): number | null {
  if (o.kind === 'circle') return segmentCircleT(a, d, o, o.radius);
  return segmentRectT(a, d, o.x - o.halfWidth, o.x + o.halfWidth, o.z - o.halfDepth, o.z + o.halfDepth);
}

/** Where the segment first touches any obstacle of the world. */
export function segmentWorldT(a: Vec2, d: Vec2, world: World): number | null {
  // Cheap reject first: obstacles whose extent misses the segment's own box.
  const minX = Math.min(a.x, a.x + d.x);
  const maxX = Math.max(a.x, a.x + d.x);
  const minZ = Math.min(a.z, a.z + d.z);
  const maxZ = Math.max(a.z, a.z + d.z);
  let best: number | null = null;
  for (const o of world.obstacles) {
    const ex = o.kind === 'circle' ? o.radius : o.halfWidth;
    const ez = o.kind === 'circle' ? o.radius : o.halfDepth;
    if (o.x + ex < minX || o.x - ex > maxX || o.z + ez < minZ || o.z - ez > maxZ) continue;
    const t = segmentObstacleT(a, d, o);
    if (t !== null && (best === null || t < best)) best = t;
  }
  return best;
}

/** Where a segment that starts inside the bounds first reaches their edge, or null if it stays inside. */
export function segmentLeavesBoundsT(a: Vec2, d: Vec2, bounds: Bounds): number | null {
  let best: number | null = null;
  const consider = (t: number): void => {
    if (t >= 0 && t <= 1 && (best === null || t < best)) best = t;
  };
  if (a.x + d.x > bounds.maxX) consider((bounds.maxX - a.x) / d.x);
  if (a.x + d.x < bounds.minX) consider((bounds.minX - a.x) / d.x);
  if (a.z + d.z > bounds.maxZ) consider((bounds.maxZ - a.z) / d.z);
  if (a.z + d.z < bounds.minZ) consider((bounds.minZ - a.z) / d.z);
  return best;
}

/** True if a circle of `radius` at `pos` is inside bounds and touches no obstacle. */
export function isFree(pos: Vec2, radius: number, world: World): boolean {
  const b = world.bounds;
  if (pos.x - radius < b.minX || pos.x + radius > b.maxX) return false;
  if (pos.z - radius < b.minZ || pos.z + radius > b.maxZ) return false;
  return !world.obstacles.some((o) => overlapsObstacle(pos, radius, o));
}

/** The ring search for a free spot: ring spacing and farthest ring, in metres; spots per ring. */
const FREE_SPOT_STEP = 0.25;
const FREE_SPOT_REACH = 20;
const FREE_SPOT_ANGLES = 24;

/**
 * The free spot for a circle of `radius` nearest to `p` (roughly): `p` kept inside the
 * bounds if that is free; else `p` pushed out of what it overlaps; else the first free spot on
 * rings of growing size around it. Null only if nothing within FREE_SPOT_REACH is free.
 */
export function nearestFreeSpot(p: Vec2, radius: number, world: World): Vec2 | null {
  const spot = { x: p.x, z: p.z };
  clampToBounds(spot, radius, world);
  if (isFree(spot, radius, world)) return spot;
  const pushed = { x: spot.x, z: spot.z };
  resolveAgainstWorld(pushed, radius, world);
  if (isFree(pushed, radius, world)) return pushed;
  for (let r = FREE_SPOT_STEP; r <= FREE_SPOT_REACH; r += FREE_SPOT_STEP) {
    for (let i = 0; i < FREE_SPOT_ANGLES; i++) {
      const angle = (i / FREE_SPOT_ANGLES) * Math.PI * 2;
      const candidate = { x: spot.x + Math.sin(angle) * r, z: spot.z + Math.cos(angle) * r };
      if (isFree(candidate, radius, world)) return candidate;
    }
  }
  return null;
}
