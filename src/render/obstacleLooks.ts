/**
 * Which model stands on each obstacle (pine, round tree, boulder, coral, building...), and
 * how that model is placed and scaled. Chosen from the obstacle's kind and size, plus a hash
 * of its position for variety, so the same world always looks the same. Pure, unit-tested.
 *
 * Adopting an explicit look later: if the sim adds `look` to obstacles, map it to an
 * ObstacleLookId at the top of `obstacleLook()` and keep these rules as the fallback.
 */
import type { Obstacle, WorldId } from '../sim';
import { hashPos } from './hash';

export type ObstacleLookId =
  | 'pine'
  | 'roundTree'
  | 'fruitTree'
  | 'bush'
  | 'boulder'
  | 'flatRock'
  | 'coral'
  | 'kelp'
  | 'seaRock'
  | 'building'
  | 'ruin'
  | 'post';

/** Circle obstacles lower than this (metres) are bushes, not trees. */
export const BUSH_MAX_HEIGHT = 2.2;

const LOOK_RULES: Record<WorldId, (o: Obstacle) => ObstacleLookId> = {
  nature(o) {
    if (o.kind === 'box')
      return o.height < 1 && Math.max(o.halfWidth, o.halfDepth) > 1.2 ? 'flatRock' : 'boulder';
    if (o.height < BUSH_MAX_HEIGHT) return 'bush';
    const pick = hashPos(o.x, o.z, 17);
    return pick < 0.45 ? 'pine' : pick < 0.85 ? 'roundTree' : 'fruitTree';
  },
  underwater(o) {
    if (o.kind === 'box') return 'seaRock';
    return o.height >= 2.4 ? 'kelp' : 'coral';
  },
  city(o) {
    if (o.kind === 'circle') return 'post';
    return o.height >= 3 ? 'building' : 'ruin';
  },
};

export function obstacleLook(o: Obstacle, worldId: WorldId): ObstacleLookId {
  return LOOK_RULES[worldId](o);
}

/**
 * The size a look's model is built at. Round looks (trees, bushes, coral, posts) are built
 * with footprint `radius` and `height`; box looks (rocks, buildings) are built filling a box
 * of half-size 1 x 1 and height 1.
 */
export type ModelFrame = { shape: 'round'; radius: number; height: number } | { shape: 'box' };

export const MODEL_FRAMES: Record<ObstacleLookId, ModelFrame> = {
  pine: { shape: 'round', radius: 0.8, height: 5.5 },
  roundTree: { shape: 'round', radius: 0.8, height: 5.5 },
  fruitTree: { shape: 'round', radius: 0.8, height: 5 },
  bush: { shape: 'round', radius: 1, height: 1.4 },
  coral: { shape: 'round', radius: 1, height: 2 },
  kelp: { shape: 'round', radius: 0.8, height: 3.5 },
  post: { shape: 'round', radius: 0.4, height: 3 },
  boulder: { shape: 'box' },
  flatRock: { shape: 'box' },
  seaRock: { shape: 'box' },
  building: { shape: 'box' },
  ruin: { shape: 'box' },
};

export type InstanceTransform = { x: number; z: number; yaw: number; sx: number; sy: number; sz: number };

/**
 * Where and how big the model of `look` is drawn for obstacle `o`. Round models keep their
 * proportions halfway between "as wide as the footprint" and "as tall as the obstacle", so a
 * thin tall obstacle is a slim pine, not a stretched blob. Box models fill the obstacle's box
 * (rotated only by half turns, which keeps them inside it).
 */
export function obstacleTransform(o: Obstacle, look: ObstacleLookId): InstanceTransform {
  const frame = MODEL_FRAMES[look];
  const spin = hashPos(o.x, o.z, 29);
  if (o.kind === 'circle' && frame.shape === 'round') {
    const sy = Math.max(0.1, o.height / frame.height);
    const sxz = Math.sqrt(Math.max(0.05, o.radius / frame.radius) * sy);
    return { x: o.x, z: o.z, yaw: spin * Math.PI * 2, sx: sxz, sy, sz: sxz };
  }
  if (o.kind === 'box') {
    return {
      x: o.x,
      z: o.z,
      yaw: spin < 0.5 ? 0 : Math.PI,
      sx: Math.max(0.1, o.halfWidth),
      sy: Math.max(0.1, o.height),
      sz: Math.max(0.1, o.halfDepth),
    };
  }
  // A round obstacle drawn with a box model (no rule does this today): a box around the circle.
  return { x: o.x, z: o.z, yaw: 0, sx: o.radius, sy: Math.max(0.1, o.height), sz: o.radius };
}
