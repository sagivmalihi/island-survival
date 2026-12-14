/**
 * Weapon table. Plain data: rules in step() read these numbers, nothing else defines a weapon.
 *
 * To add a weapon: add an entry here (its id is the key). If it shoots, give it a
 * `projectile` attack; the combat rules handle both kinds. Renderer/UI tables keyed by
 * WeaponId then fail typecheck until they cover the new id.
 */

/** Hits everyone inside a cone in front of the attacker, right away. */
export type MeleeAttack = {
  kind: 'melee';
  damage: number;
  /**
   * Reach in metres, from the attacker's centre to the nearest edge of the target's body:
   * a target is hit if its centre is within range + CHARACTER_RADIUS.
   */
  range: number;
  /** Full width of the hit cone, in radians, centred on the attacker's facing. */
  arc: number;
};

/** Spawns a Projectile that flies straight until it hits something or runs out of range. */
export type ProjectileAttack = {
  kind: 'projectile';
  damage: number;
  /** Metres the projectile travels before it disappears. */
  range: number;
  /** Metres per second. */
  speed: number;
  /** 0 for a single target; above 0 damages everyone within this radius of the impact. */
  splashRadius: number;
};

export type WeaponDef = {
  /** Display name, Hebrew. */
  nameHe: string;
  /** Shop price in coins. 0 means it is never sold (everyone has it). */
  price: number;
  /**
   * How good the weapon is, for the "beat someone and you get their weapon" rule: a captured
   * weapon is equipped automatically only if its tier is higher than the equipped one's.
   */
  tier: number;
  /** Ticks between two attacks. */
  cooldownTicks: number;
  attack: MeleeAttack | ProjectileAttack;
};

/**
 * In ascending tier order (the table order is the shop order). Only the sword's numbers are
 * balanced; the others are Phase 2 placeholders for the sim agent to tune. Projectile attacks
 * do nothing yet beyond the 'attack' event (see findHits in src/sim/combat.ts).
 */
export const WEAPONS = {
  // Four hits knock out (MAX_HP 100). A swing every 0.5 s at most. The 120-degree arc is
  // wide so a child steering with a touch stick hits what she walks toward.
  sword: {
    nameHe: 'חרב',
    price: 0,
    tier: 1,
    cooldownTicks: 15,
    attack: { kind: 'melee', damage: 25, range: 1.8, arc: (2 * Math.PI) / 3 },
  },
  // Placeholder numbers. Slow and heavy: three hits knock out, a swing every 0.9 s.
  hammer: {
    nameHe: 'פטיש',
    price: 15,
    tier: 2,
    cooldownTicks: 27,
    attack: { kind: 'melee', damage: 40, range: 1.9, arc: Math.PI / 2 },
  },
  // Placeholder numbers. Arrows: medium speed and range.
  bow: {
    nameHe: 'קשת',
    price: 25,
    tier: 3,
    cooldownTicks: 21,
    attack: { kind: 'projectile', damage: 25, range: 18, speed: 22, splashRadius: 0 },
  },
  // Placeholder numbers. A magic wand: quick sparks that hit softly.
  wand: {
    nameHe: 'שרביט קסם',
    price: 35,
    tier: 4,
    cooldownTicks: 9,
    attack: { kind: 'projectile', damage: 15, range: 15, speed: 18, splashRadius: 0 },
  },
  // Placeholder numbers. Fast bullets, long range.
  rifle: {
    nameHe: 'רובה',
    price: 50,
    tier: 5,
    cooldownTicks: 18,
    attack: { kind: 'projectile', damage: 30, range: 28, speed: 45, splashRadius: 0 },
  },
  // Placeholder numbers. A slow rocket that hurts everyone near where it lands.
  bazooka: {
    nameHe: 'בזוקה',
    price: 80,
    tier: 6,
    cooldownTicks: 60,
    attack: { kind: 'projectile', damage: 50, range: 24, speed: 14, splashRadius: 2.5 },
  },
} as const satisfies Record<string, WeaponDef>;

export type WeaponId = keyof typeof WEAPONS;

/** All weapon ids, in table order. */
export const WEAPON_IDS = Object.keys(WEAPONS) as readonly WeaponId[];

/** Every character starts the game with this weapon (weapons are kept across lives). */
export const STARTING_WEAPON: WeaponId = 'sword';

export function weaponDef(id: WeaponId): WeaponDef {
  return WEAPONS[id];
}
