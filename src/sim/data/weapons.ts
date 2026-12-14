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
 * In ascending tier order (the table order is the shop order). Each one feels different, and
 * a higher tier is clearly better, without making its holder unbeatable (docs/DECISIONS.md
 * has the reasoning; "time to knock out" is the ideal time for a holder who lands every hit):
 *
 *   weapon   hits to knock out  time to knock out  reach
 *   sword    4                  1.5 s              1.8 m, 120-degree arc
 *   hammer   3                  1.5 s              2.1 m, pushes the target out of reach
 *   bow      4                  2.1 s              16 m, slow enough arrows to dodge
 *   wand     6                  1.5 s              12 m, rapid sparks
 *   rifle    3                  1.2 s              24 m, fast bullets
 *   bazooka  2 (direct)         1.2 s              20 m, slow rocket, hurts everyone within 3 m
 *
 * Ranged weapons shoot a Projectile (src/sim/projectiles.ts) with aim assist; the NPC brain
 * (src/sim/ai/fighter.ts) shoots far less often and less precisely than the weapon allows.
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
  // Slow and heavy: three hits knock out, a swing every 0.73 s, a little more reach than the
  // sword, and each blow pushes the target about 1.1 m back (knock-back grows with damage),
  // so a sword holder has to walk back in after every hit.
  hammer: {
    nameHe: 'פטיש',
    price: 15,
    tier: 2,
    cooldownTicks: 22,
    attack: { kind: 'melee', damage: 35, range: 2.1, arc: (5 * Math.PI) / 9 },
  },
  // Arrows: hits from afar, four to knock out. 20 m/s: a child running across the line of
  // fire can dodge one from far away.
  bow: {
    nameHe: 'קשת',
    price: 30,
    tier: 3,
    cooldownTicks: 21,
    attack: { kind: 'projectile', damage: 25, range: 16, speed: 20, splashRadius: 0 },
  },
  // A magic wand: soft, quick sparks (six to knock out, three a second), shorter reach.
  wand: {
    nameHe: 'שרביט קסם',
    price: 45,
    tier: 4,
    cooldownTicks: 9,
    attack: { kind: 'projectile', damage: 17, range: 12, speed: 16, splashRadius: 0 },
  },
  // Fast bullets, the longest reach: three hits knock out.
  rifle: {
    nameHe: 'רובה',
    price: 70,
    tier: 5,
    cooldownTicks: 18,
    attack: { kind: 'projectile', damage: 34, range: 24, speed: 40, splashRadius: 0 },
  },
  // A slow rocket that bursts where it lands (a character, an obstacle, the edge, or at the
  // end of its range): 50 to the one it hits, less further out (SPLASH_EDGE_SHARE at 3 m),
  // to everyone but the shooter.
  bazooka: {
    nameHe: 'בזוקה',
    price: 100,
    tier: 6,
    cooldownTicks: 36,
    attack: { kind: 'projectile', damage: 50, range: 20, speed: 14, splashRadius: 3 },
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
