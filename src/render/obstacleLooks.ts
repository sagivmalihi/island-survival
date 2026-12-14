/**
 * Which model stands on each obstacle, and how that model is placed and scaled. The sim's
 * `look` says what the obstacle is ('tree', 'rock', 'coral'...); within a look the model is
 * picked from the obstacle's size, the world it is in and a hash of its position, so a forest
 * is not copy-pasted and the same world always looks the same. Pure, unit-tested.
 */
import type { BoxObstacle, CircleObstacle, Obstacle, ObstacleLook, WorldId } from '../sim';
import { hashPos } from './hash';

export type ObstacleLookId =
  | 'pine'
  | 'roundTree'
  | 'fruitTree'
  | 'bush'
  | 'boulder'
  | 'flatRock'
  | 'seaRock'
  | 'coral'
  | 'brainCoral'
  | 'fanCoral'
  | 'tubeCoral'
  | 'kelp'
  | 'shipwreck'
  | 'wreckPiece'
  | 'building'
  | 'ruin'
  | 'ruinWall'
  | 'car'
  | 'crate'
  | 'barrel'
  | 'lamp'
  | 'signPost'
  | 'post';

/** Share of broadleaf trees drawn as fruit trees. */
const FRUIT_TREE_SHARE = 0.2;
/** A box this much longer than wide is drawn with a long model (a ship, a car, a wall). */
const LONG_RATIO = 1.35;

type ModelRule<O> = (o: O, world: WorldId) => ObstacleLookId;

function longness(o: BoxObstacle): number {
  const a = Math.max(o.halfWidth, o.halfDepth);
  const b = Math.max(0.01, Math.min(o.halfWidth, o.halfDepth));
  return a / b;
}

/** One rule per sim look: typecheck fails until a new look gets a model. */
const CIRCLE_MODELS: Record<CircleObstacle['look'], ModelRule<CircleObstacle>> = {
  tree: (o) => (hashPos(o.x, o.z, 17) < FRUIT_TREE_SHARE ? 'fruitTree' : 'roundTree'),
  pine: () => 'pine',
  bush: () => 'bush',
  coral: (o) => {
    // Tall and thin: tube sponges; low and wide: a brain coral; others branch or fan.
    if (o.height >= 2.2 && o.radius < 1.1) return 'tubeCoral';
    if (o.height < 1.4) return 'brainCoral';
    return hashPos(o.x, o.z, 41) < 0.5 ? 'coral' : 'fanCoral';
  },
  seaweed: () => 'kelp',
  // In the city a post is a street sign; elsewhere a lamp post.
  post: (_o, world) => (world === 'city' ? 'signPost' : 'post'),
  barrel: () => 'barrel',
  lamp: () => 'lamp',
};

const BOX_MODELS: Record<BoxObstacle['look'], ModelRule<BoxObstacle>> = {
  // A low, wide rock lies flat; others are boulders. Under the sea, rocks wear coral.
  rock: (o, world) => {
    if (world === 'underwater') return 'seaRock';
    return o.height < 1 && Math.max(o.halfWidth, o.halfDepth) > 1.2 ? 'flatRock' : 'boulder';
  },
  // A long wreck is a ship lying on its side; a squat one a broken piece of hull.
  wreck: (o) => (longness(o) >= LONG_RATIO ? 'shipwreck' : 'wreckPiece'),
  // Low buildings are ruins.
  building: (o) => (o.height < 4.5 ? 'ruin' : 'building'),
  car: () => 'car',
  crate: () => 'crate',
  ruinWall: () => 'ruinWall',
};

/** Every look the sim can give an obstacle (for tests). */
export const SIM_LOOKS: readonly ObstacleLook[] = [
  ...(Object.keys(CIRCLE_MODELS) as CircleObstacle['look'][]),
  ...(Object.keys(BOX_MODELS) as BoxObstacle['look'][]),
];

export function obstacleLook(o: Obstacle, world: WorldId = 'nature'): ObstacleLookId {
  return o.kind === 'circle' ? CIRCLE_MODELS[o.look](o, world) : BOX_MODELS[o.look](o, world);
}

/**
 * The size a look's model is built at. Round looks are built with `radius` matching the
 * obstacle's collision circle (for trees and pines: the trunk; the crown is wider) and
 * `height`; box looks (rocks, buildings) are built filling a box of half-size 1 x 1 and
 * height 1. A `long` box model is built with its length along z: it is turned a quarter so
 * its length follows the obstacle's longer side.
 */
export type ModelFrame = { shape: 'round'; radius: number; height: number } | { shape: 'box'; long: boolean };

export const MODEL_FRAMES: Record<ObstacleLookId, ModelFrame> = {
  pine: { shape: 'round', radius: 0.6, height: 5.5 },
  roundTree: { shape: 'round', radius: 0.58, height: 5.5 },
  fruitTree: { shape: 'round', radius: 0.55, height: 5 },
  bush: { shape: 'round', radius: 1, height: 1.4 },
  coral: { shape: 'round', radius: 1, height: 2 },
  brainCoral: { shape: 'round', radius: 1, height: 1.2 },
  fanCoral: { shape: 'round', radius: 1, height: 2.2 },
  tubeCoral: { shape: 'round', radius: 0.8, height: 2.6 },
  kelp: { shape: 'round', radius: 0.8, height: 3.5 },
  post: { shape: 'round', radius: 0.4, height: 3 },
  signPost: { shape: 'round', radius: 0.4, height: 3 },
  barrel: { shape: 'round', radius: 0.5, height: 1.1 },
  lamp: { shape: 'round', radius: 0.4, height: 4 },
  boulder: { shape: 'box', long: false },
  flatRock: { shape: 'box', long: false },
  seaRock: { shape: 'box', long: false },
  shipwreck: { shape: 'box', long: true },
  wreckPiece: { shape: 'box', long: false },
  building: { shape: 'box', long: false },
  ruin: { shape: 'box', long: false },
  ruinWall: { shape: 'box', long: true },
  car: { shape: 'box', long: true },
  crate: { shape: 'box', long: false },
};

export type InstanceTransform = { x: number; z: number; yaw: number; sx: number; sy: number; sz: number };

/**
 * Where and how big the model of `look` is drawn for obstacle `o`. Round models keep their
 * proportions halfway between "as wide as the footprint" and "as tall as the obstacle", so a
 * thin tall obstacle is a slim pine, not a stretched blob. Box models fill the obstacle's box
 * (rotated only by half turns, which keeps them inside it; long models by a quarter turn when
 * the box is wider than deep, with their width and depth swapped to fill it).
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
    const half = spin < 0.5 ? 0 : Math.PI;
    const w = Math.max(0.1, o.halfWidth);
    const d = Math.max(0.1, o.halfDepth);
    const h = Math.max(0.1, o.height);
    if (frame.shape === 'box' && frame.long && w > d) {
      return { x: o.x, z: o.z, yaw: half + Math.PI / 2, sx: d, sy: h, sz: w };
    }
    return { x: o.x, z: o.z, yaw: half, sx: w, sy: h, sz: d };
  }
  // A round obstacle drawn with a box model (no rule does this): a box around the circle.
  return { x: o.x, z: o.z, yaw: 0, sx: o.radius, sy: Math.max(0.1, o.height), sz: o.radius };
}
