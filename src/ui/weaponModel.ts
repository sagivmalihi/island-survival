/**
 * Which weapons the weapon bar shows and which one a key picks. Pure, unit-tested in
 * tests/ui/weaponModel.test.ts. Switching itself goes through `Intent.equip`; the bar always
 * shows what the state says is in hand, never what was asked for.
 */
import { WEAPON_IDS, WEAPONS } from '../sim';
import type { WeaponId } from '../sim';

export type WeaponSlot = { id: WeaponId; equipped: boolean };

/** The weapons a character owns, once each, weakest first (tier order, as in the shop). */
export function ownedInTierOrder(inventory: readonly WeaponId[]): WeaponId[] {
  return WEAPON_IDS.filter((id) => inventory.includes(id)).sort((a, b) => WEAPONS[a].tier - WEAPONS[b].tier);
}

/** The bar's buttons, weakest first, with the one in hand marked. */
export function weaponSlots(inventory: readonly WeaponId[], equipped: WeaponId): WeaponSlot[] {
  return ownedInTierOrder(inventory).map((id) => ({ id, equipped: id === equipped }));
}

/** The bar is hidden while there is nothing to switch to (only the sword). */
export function showWeaponBar(inventory: readonly WeaponId[]): boolean {
  return ownedInTierOrder(inventory).length > 1;
}

/**
 * Laptop keys 1-6: key N is always the weapon of tier N (1 the sword ... 6 the bazooka), the
 * order of the shop. Null if the key has no weapon or the player does not own it.
 */
export function weaponForKey(slot: number, inventory: readonly WeaponId[]): WeaponId | null {
  const id = [...WEAPON_IDS].sort((a, b) => WEAPONS[a].tier - WEAPONS[b].tier)[slot - 1];
  return id !== undefined && inventory.includes(id) ? id : null;
}

/**
 * Laptop Q / E: the owned weapon before (-1) or after (+1) the one in hand, in tier order,
 * wrapping around. Null if there is nothing else to switch to.
 */
export function cycleWeapon(
  inventory: readonly WeaponId[],
  equipped: WeaponId,
  step: -1 | 1,
): WeaponId | null {
  const owned = ownedInTierOrder(inventory);
  if (owned.length < 2) return null;
  const at = owned.indexOf(equipped);
  const from = at === -1 ? (step === 1 ? -1 : 0) : at;
  const next = owned[(from + step + owned.length) % owned.length];
  return next === undefined || next === equipped ? null : next;
}
