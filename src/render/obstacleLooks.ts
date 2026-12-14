/**
 * Which model stands on each obstacle, and how that model is placed and scaled. The sim's
 * `look` says what the obstacle is ('tree', 'rock', 'coral'...); within a look the model is
 * picked from the obstacle's size and a hash of its position, so a forest is not copy-pasted
 * and the same world always looks the same. Pure, unit-tested.
 */
import type { CircleObstacle, BoxObstacle, Obstacle, ObstacleLook } from '../sim';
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

/** Share of broadleaf trees drawn as fruit trees. */
const FRUIT_TREE_SHARE = 0.2;

type ModelRule<O> = (o: O) => ObstacleLookId;

/** One rule per sim look: typecheck fails until a new look gets a model. */
const CIRCLE_MODELS: Record<CircleObstacle['look'], ModelRule<CircleObstacle>> = {
  tree: (o) => (hashPos(o.x, o.z, 17) < FRUIT_TREE_SHARE ? 'fruitTree' : 'roundTree'),
  pine: () => 'pine',
  bush: () => 'bush',
  // Tall thin corals are kelp.
  coral: (o) => (o.height >= 2.4 && o.radius < 1.2 ? 'kelp' : 'coral'),
  post: () => 'post',
  seaweed: () => 'kelp', // PHASE2-PLACEHOLDER
  barrel: () => 'post', // PHASE2-PLACEHOLDER
  lamp: () => 'post', // PHASE2-PLACEHOLDER
};

const BOX_MODELS: Record<BoxObstacle['look'], ModelRule<BoxObstacle>> = {
  // A low, wide rock lies flat; others are boulders.
  rock: (o) => (o.height < 1 && Math.max(o.halfWidth, o.halfDepth) > 1.2 ? 'flatRock' : 'boulder'),
  wreck: () => 'seaRock',
  // Low buildings are ruins.
  building: (o) => (o.height < 4.5 ? 'ruin' : 'building'),
  car: () => 'seaRock', // PHASE2-PLACEHOLDER
  crate: () => 'boulder', // PHASE2-PLACEHOLDER
  ruinWall: () => 'ruin', // PHASE2-PLACEHOLDER
};

/** Every look the sim can give an obstacle (for tests). */
export const SIM_LOOKS: readonly ObstacleLook[] = [
  ...(Object.keys(CIRCLE_MODELS) as CircleObstacle['look'][]),
  ...(Object.keys(BOX_MODELS) as BoxObstacle['look'][]),
];

export function obstacleLook(o: Obstacle): ObstacleLookId {
  return o.kind === 'circle' ? CIRCLE_MODELS[o.look](o) : BOX_MODELS[o.look](o);
}

/**
 * The size a look's model is built at. Round looks are built with `radius` matching the
 * obstacle's collision circle (for trees and pines: the trunk; the crown is wider) and
 * `height`; box looks (rocks, buildings) are built filling a box of half-size 1 x 1 and
 * height 1.
 */
export type ModelFrame = { shape: 'round'; radius: number; height: number } | { shape: 'box' };

export const MODEL_FRAMES: Record<ObstacleLookId, ModelFrame> = {
  pine: { shape: 'round', radius: 0.6, height: 5.5 },
  roundTree: { shape: 'round', radius: 0.58, height: 5.5 },
  fruitTree: { shape: 'round', radius: 0.55, height: 5 },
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
  // A round obstacle drawn with a box model (no rule does this): a box around the circle.
  return { x: o.x, z: o.z, yaw: 0, sx: o.radius, sy: Math.max(0.1, o.height), sz: o.radius };
}
