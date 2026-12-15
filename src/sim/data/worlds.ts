/**
 * World table: the three places a game can happen, and the numbers used to generate each
 * one from the seed (see src/sim/world.ts). How a world *looks* lives in src/render; the
 * `look` names here only say which kind of thing an obstacle is (tree, rock, coral...).
 *
 * Each world has its own layout: the forest (`WorldDef.forest`), the reef (`REEF`) and the
 * city (`CITY`). The rules are the same everywhere (no swimming under water); only the layout
 * differs. Every layout keeps a gap wider than a character between any two obstacles and
 * from the edge, so every free spot can be walked to (tests/sim/world.test.ts proves it).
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
  /**
   * Forest layout on top of the scattered obstacles, or null for another layout (the reef
   * and the city: REEF and CITY below).
   */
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
  // The same size as the forest. Lone corals (`circles`) and rocks (`boxes`) scattered
  // between the reef's clearings, wrecks, coral clumps and seaweed (REEF below).
  underwater: {
    nameHe: 'מתחת למים',
    halfSize: 60,
    spawnClearRadius: 8,
    circles: { count: 26, radius: { min: 0.5, max: 1.3 }, height: { min: 0.8, max: 2.4 }, look: 'coral' },
    boxes: { count: 18, halfSize: { min: 0.7, max: 1.8 }, height: { min: 0.6, max: 1.8 }, look: 'rock' },
    coinTarget: 40,
    forest: null,
  },
  // The same size as the forest. Barrels (`circles`) and crates (`boxes`) scattered in the
  // streets and plazas, between the city's ruined blocks, cars and lamps (CITY below).
  city: {
    nameHe: 'עיר נטושה',
    halfSize: 60,
    spawnClearRadius: 7,
    circles: { count: 26, radius: { min: 0.35, max: 0.45 }, height: { min: 0.9, max: 1.2 }, look: 'barrel' },
    boxes: { count: 18, halfSize: { min: 0.4, max: 0.75 }, height: { min: 0.7, max: 1.4 }, look: 'crate' },
    coinTarget: 40,
    forest: null,
  },
} as const satisfies Record<string, WorldDef>;

export type WorldId = keyof typeof WORLDS;

/** All world ids, in table order. */
export const WORLD_IDS = Object.keys(WORLDS) as readonly WorldId[];

export function worldDef(id: WorldId): WorldDef {
  return WORLDS[id];
}

/** Round obstacles grown around random centres: a coral clump, a patch of seaweed. */
export type CircleClumpsDef = {
  count: number;
  /** Members grow within this many metres of the clump's centre. */
  radius: NumberRange;
  /** Members tried per clump (a crowded clump ends up with fewer). */
  members: NumberRange;
  /** Collision radius of one member. */
  size: NumberRange;
  height: NumberRange;
  look: CircleLook;
};

/**
 * The underwater world: sandy clearings (spawn points), a few big wrecks, clumps of coral and
 * forests of tall seaweed between them, on top of the lone corals and rocks of its WorldDef.
 */
export type ReefDef = {
  /** Sandy clearings besides the centre one, where nothing grows. Centres are spawn points. */
  clearings: { count: number; radius: NumberRange };
  /** Least distance between the edges of two clearings, in metres. */
  clearingGap: number;
  /** Sunken ships: long boxes along x or z. `long`, `short`: half the length and width. */
  wrecks: { count: number; long: NumberRange; short: NumberRange; height: NumberRange };
  clumps: readonly CircleClumpsDef[];
  /** Least free space between two obstacles and from the edge, in metres (above 0.9). */
  obstacleGap: number;
};

export const REEF: ReefDef = {
  clearings: { count: 8, radius: { min: 6, max: 10 } },
  clearingGap: 8,
  wrecks: { count: 4, long: { min: 3.5, max: 6 }, short: { min: 1.2, max: 2 }, height: { min: 2, max: 4 } },
  clumps: [
    // Coral clumps: wide, low, colourful.
    {
      count: 20,
      radius: { min: 3, max: 6 },
      members: { min: 5, max: 10 },
      size: { min: 0.5, max: 1.3 },
      height: { min: 0.8, max: 2.4 },
      look: 'coral',
    },
    // Seaweed forests: thin, tall stalks close together.
    {
      count: 12,
      radius: { min: 4, max: 7 },
      members: { min: 12, max: 22 },
      size: { min: 0.2, max: 0.35 },
      height: { min: 2.5, max: 5 },
      look: 'seaweed',
    },
  ],
  obstacleGap: 1.2,
};

/**
 * The abandoned city: a loose grid of blocks with streets between them. Most blocks hold
 * ruined buildings (one, two or four lots each), some lots only broken walls; a few blocks
 * are open plazas (spawn points). Cars, lamps, barrels and crates stand in the streets.
 */
export type CityDef = {
  /** Blocks per side; the centre block is always a plaza (players start there). */
  blocksPerSide: number;
  /** Street width between two blocks, in metres: wide enough to move and fight. */
  streetWidth: NumberRange;
  /** Street along the edge of the world, in metres. */
  edgeStreet: number;
  /** Block corners move up to this many metres, so the grid is not ruler-straight. */
  jitter: number;
  /** Plazas besides the centre one. */
  plazas: number;
  /** Chance of a block holding 1, 2 or 4 lots (the rest of the chance: 4). */
  oneLot: number;
  twoLots: number;
  /** A building fills this share of its lot along each side. */
  buildingFill: NumberRange;
  buildingHeight: NumberRange;
  /** Share of lots that hold broken walls instead of a building. */
  ruinShare: number;
  /** Broken walls on a ruined lot: thin boxes along x or z (`long`, `thickness`: half sizes). */
  ruinWalls: { count: NumberRange; long: NumberRange; thickness: NumberRange; height: NumberRange };
  /** Cars standing in the streets, along them (`long`, `short`: half the length and width). */
  cars: { count: number; long: NumberRange; short: NumberRange; height: NumberRange };
  /** Street lamps along both sides of each street, this far apart; some are gone. */
  lamps: { spacing: number; missing: number; radius: number; height: NumberRange };
  /** Least free space between two obstacles and from the edge, in metres (above 0.9). */
  obstacleGap: number;
};

export const CITY: CityDef = {
  blocksPerSide: 5,
  streetWidth: { min: 7, max: 9.5 },
  edgeStreet: 4,
  jitter: 1.5,
  plazas: 3,
  oneLot: 0.3,
  twoLots: 0.4,
  buildingFill: { min: 0.65, max: 0.95 },
  buildingHeight: { min: 4, max: 14 },
  ruinShare: 0.3,
  ruinWalls: {
    count: { min: 2, max: 4 },
    long: { min: 1.2, max: 3.2 },
    thickness: { min: 0.25, max: 0.4 },
    height: { min: 1.2, max: 3.5 },
  },
  cars: {
    count: 18,
    long: { min: 1.9, max: 2.3 },
    short: { min: 0.85, max: 1 },
    height: { min: 1.3, max: 1.7 },
  },
  lamps: { spacing: 12, missing: 0.3, radius: 0.2, height: { min: 4, max: 5 } },
  obstacleGap: 1.2,
};
