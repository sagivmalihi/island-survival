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
  /** Reach in metres, measured from the attacker's centre. */
  range: number;
  /** Full width of the hit cone, in radians. */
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
  /** Ticks between two attacks. */
  cooldownTicks: number;
  attack: MeleeAttack | ProjectileAttack;
};

export const WEAPONS = {
  sword: {
    nameHe: 'חרב',
    price: 0,
    cooldownTicks: 15,
    attack: { kind: 'melee', damage: 25, range: 1.8, arc: Math.PI / 2 },
  },
} as const satisfies Record<string, WeaponDef>;

export type WeaponId = keyof typeof WEAPONS;

/** All weapon ids, in table order. */
export const WEAPON_IDS = Object.keys(WEAPONS) as readonly WeaponId[];

/** Every character starts a life with this weapon. */
export const STARTING_WEAPON: WeaponId = 'sword';

export function weaponDef(id: WeaponId): WeaponDef {
  return WEAPONS[id];
}
