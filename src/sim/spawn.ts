/**
 * Where a character appears: near a clearing's spawn point or at a random free spot, as far
 * from the others as the caller asks for. Used when someone comes back after a knock-out
 * (life.ts) and when a fresh computer character joins (population.ts).
 */
import { CHARACTER_RADIUS } from './constants';
import { isFree, resolveAgainstWorld } from './collision';
import { distance, yawTo } from './geometry';
import { random, randomPick, randomRange } from './rng';
import type { Character, GameState, Vec2 } from './types';

/** Candidate spots tried per spawn. Bounded, so a crowded map still spawns somewhere. */
const SPAWN_CANDIDATES = 32;
/** Share of candidates taken near a spawn point (a clearing) rather than anywhere. */
const SPAWN_POINT_SHARE = 0.5;
/** Candidates near a spawn point land within this many metres of it. */
const SPAWN_POINT_JITTER = 4;
/** Random candidates keep this far from the edge, in metres. */
const EDGE_MARGIN = 2;

/** Distance from `p` to the nearest living character that passes `include`, or Infinity. */
export function distanceToNearest(
  p: Vec2,
  characters: readonly Character[],
  include: (c: Character) => boolean,
): number {
  let best = Infinity;
  for (const c of characters) {
    if (!c.alive || !include(c)) continue;
    const d = distance(p, c.position);
    if (d < best) best = d;
  }
  return best;
}

function candidate(state: GameState): Vec2 {
  const points = state.world.spawnPoints;
  if (points.length > 0 && random(state) < SPAWN_POINT_SHARE) {
    const centre = randomPick(state, points);
    const angle = random(state) * Math.PI * 2;
    const dist = SPAWN_POINT_JITTER * Math.sqrt(random(state));
    return { x: centre.x + Math.sin(angle) * dist, z: centre.z + Math.cos(angle) * dist };
  }
  const b = state.world.bounds;
  return {
    x: randomRange(state, b.minX + EDGE_MARGIN, b.maxX - EDGE_MARGIN),
    z: randomRange(state, b.minZ + EDGE_MARGIN, b.maxZ - EDGE_MARGIN),
  };
}

/**
 * A free spot for a character to appear at. `score(spot)` says how good a spot is; 1 or more
 * means good enough. Returns the first good-enough candidate, else the best one tried.
 */
export function chooseSpawnSpot(state: GameState, score: (spot: Vec2) => number): Vec2 {
  let best: Vec2 | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < SPAWN_CANDIDATES; i++) {
    const spot = candidate(state);
    if (!isFree(spot, CHARACTER_RADIUS, state.world)) continue;
    const s = score(spot);
    if (s >= 1) return spot;
    if (s > bestScore) {
      best = spot;
      bestScore = s;
    }
  }
  if (best !== null) return best;
  // Nothing free was drawn (a map packed full): the first spawn point, nudged clear.
  const fallback = { ...(state.world.spawnPoints[0] ?? { x: 0, z: 0 }) };
  resolveAgainstWorld(fallback, CHARACTER_RADIUS, state.world);
  return fallback;
}

/** Yaw that turns a character standing at `from` toward the nearest other living character. */
export function facingTowardNearest(state: GameState, self: Character, from: Vec2): number | null {
  let nearest: Character | null = null;
  let best = Infinity;
  for (const other of state.characters) {
    if (other === self || !other.alive) continue;
    const d = distance(from, other.position);
    if (d < best) {
      best = d;
      nearest = other;
    }
  }
  return nearest === null ? null : yawTo(from, nearest.position);
}
