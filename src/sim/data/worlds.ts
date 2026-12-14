/**
 * World table: the three places a game can happen, and the numbers used to generate each
 * one from the seed (see src/sim/world.ts). How a world *looks* lives in src/render; the
 * `look` names here only say which kind of thing an obstacle is (tree, rock, coral...).
 */
import type { BoxLook, CircleLook } from '../types';

export type NumberRange = { min: number; max: number };

/**
 * A forest: open clearings (spawn points), clumps of trees between them, scattered bushes.
 * Generated on top of the world's lone trees (`circles`) and rocks (`boxes`).
 */
export type ForestDef = {
  /** Clearings besides the centre one, where nothing grows. Their centres are spawn points. */
  clearings: { count: number; radius: NumberRange };
  /** Least distance between the edges of two clearings, in metres. */
  clearingGap: number;
  /** Clumps of trees: each picks a centre and grows `trees` trunks within `radius` of it. */
  clumps: { count: number; radius: NumberRange; trees: NumberRange };
  /** Share of clumps (and lone trees) that are pines; the rest are broadleaf trees. */
  pineShare: number;
  /** Low round shrubs. They block movement like any obstacle. */
  bushes: { count: number; radius: NumberRange; height: NumberRange };
  /**
   * Least free space between any two obstacles, and between an obstacle and the edge, in
   * metres. Above a character's width (0.9), so every free spot can reach every other one.
   */
  obstacleGap: number;
};

export type WorldDef = {
  /** Display name, Hebrew. */
  nameHe: string;
  /** The playable area is a square from -halfSize to +halfSize on x and z, in metres. */
  halfSize: number;
  /** Nothing is generated within this many metres of the centre, where players spawn. */
  spawnClearRadius: number;
  /** Round obstacles (trees, coral, posts), scattered one by one. */
  circles: { count: number; radius: NumberRange; height: NumberRange; look: CircleLook };
  /** Axis-aligned box obstacles (rocks, wrecks, buildings). */
  boxes: { count: number; halfSize: NumberRange; height: NumberRange; look: BoxLook };
  /** Coins kept lying around the world; missing ones come back over time. */
  coinTarget: number;
  /** Forest layout on top of the scattered obstacles, or null for a plain scatter. */
  forest: ForestDef | null;
};

export const WORLDS = {
  // 120 x 120 m: big enough to explore with the map, small enough that a fight is never more
  // than ~15 s of walking away. ~250 obstacles in clumps, with open clearings to fight in.
  nature: {
    nameHe: 'טבע',
    halfSize: 60,
    spawnClearRadius: 8,
    circles: { count: 24, radius: { min: 0.4, max: 0.9 }, height: { min: 4, max: 8 }, look: 'tree' },
    boxes: { count: 14, halfSize: { min: 0.7, max: 2 }, height: { min: 0.6, max: 1.6 }, look: 'rock' },
    // One coin per ~360 square metres: walking in any direction finds one within seconds.
    coinTarget: 40,
    forest: {
      clearings: { count: 8, radius: { min: 6, max: 10 } },
      clearingGap: 8,
      clumps: { count: 24, radius: { min: 3.5, max: 7 }, trees: { min: 6, max: 12 } },
      pineShare: 0.4,
      bushes: { count: 36, radius: { min: 0.35, max: 0.6 }, height: { min: 0.6, max: 1.1 } },
      obstacleGap: 1.2,
    },
  },
  underwater: {
    nameHe: 'מתחת למים',
    halfSize: 40,
    spawnClearRadius: 7,
    circles: { count: 18, radius: { min: 0.6, max: 1.6 }, height: { min: 1, max: 3 }, look: 'coral' },
    boxes: { count: 10, halfSize: { min: 1, max: 2.5 }, height: { min: 1, max: 2.5 }, look: 'wreck' },
    coinTarget: 24,
    forest: null,
  },
  city: {
    nameHe: 'עיר נטושה',
    halfSize: 40,
    spawnClearRadius: 7,
    circles: { count: 6, radius: { min: 0.3, max: 0.5 }, height: { min: 2, max: 4 }, look: 'post' },
    boxes: { count: 20, halfSize: { min: 2, max: 4.5 }, height: { min: 3, max: 10 }, look: 'building' },
    coinTarget: 24,
    forest: null,
  },
} as const satisfies Record<string, WorldDef>;

export type WorldId = keyof typeof WORLDS;

/** All world ids, in table order. */
export const WORLD_IDS = Object.keys(WORLDS) as readonly WorldId[];

export function worldDef(id: WorldId): WorldDef {
  return WORLDS[id];
}
