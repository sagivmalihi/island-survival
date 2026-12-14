/**
 * World table: the three places a game can happen, and the numbers used to generate each
 * one from the seed (see src/sim/world.ts). How a world *looks* lives in src/render.
 */

export type NumberRange = { min: number; max: number };

export type WorldDef = {
  /** Display name, Hebrew. */
  nameHe: string;
  /** The playable area is a square from -halfSize to +halfSize on x and z, in metres. */
  halfSize: number;
  /** Nothing is generated within this many metres of the centre, where players spawn. */
  spawnClearRadius: number;
  /** Round obstacles (trees, coral, posts). */
  circles: { count: number; radius: NumberRange; height: NumberRange };
  /** Axis-aligned box obstacles (rocks, wrecks, buildings). */
  boxes: { count: number; halfSize: NumberRange; height: NumberRange };
};

export const WORLDS = {
  nature: {
    nameHe: 'טבע',
    halfSize: 40,
    spawnClearRadius: 7,
    circles: { count: 26, radius: { min: 0.5, max: 1.1 }, height: { min: 4, max: 7 } },
    boxes: { count: 8, halfSize: { min: 0.8, max: 2 }, height: { min: 0.8, max: 1.8 } },
  },
  underwater: {
    nameHe: 'מתחת למים',
    halfSize: 40,
    spawnClearRadius: 7,
    circles: { count: 18, radius: { min: 0.6, max: 1.6 }, height: { min: 1, max: 3 } },
    boxes: { count: 10, halfSize: { min: 1, max: 2.5 }, height: { min: 1, max: 2.5 } },
  },
  city: {
    nameHe: 'עיר נטושה',
    halfSize: 40,
    spawnClearRadius: 7,
    circles: { count: 6, radius: { min: 0.3, max: 0.5 }, height: { min: 2, max: 4 } },
    boxes: { count: 20, halfSize: { min: 2, max: 4.5 }, height: { min: 3, max: 10 } },
  },
} as const satisfies Record<string, WorldDef>;

export type WorldId = keyof typeof WORLDS;

/** All world ids, in table order. */
export const WORLD_IDS = Object.keys(WORLDS) as readonly WorldId[];

export function worldDef(id: WorldId): WorldDef {
  return WORLDS[id];
}
