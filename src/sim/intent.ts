import { OUTFITS } from './data/outfits';
import { WEAPONS } from './data/weapons';
import type { Intent, ShopItem, WeaponId } from './types';

/** An Intent that does nothing: stand still, no attack, no teleport, no switch, no purchase. */
export function idleIntent(): Intent {
  return { moveX: 0, moveZ: 0, attack: false, teleportTo: null, equip: null, buy: null };
}

function finiteOr0(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

/** A known weapon id, or null. */
function knownWeapon(id: WeaponId | null): WeaponId | null {
  return id !== null && Object.hasOwn(WEAPONS, id) ? id : null;
}

/** A copy of a well-formed shop item with a known id, or null. */
function knownShopItem(item: ShopItem | null): ShopItem | null {
  if (item === null) return null;
  switch (item.kind) {
    case 'life':
      return { kind: 'life' };
    case 'weapon':
      return Object.hasOwn(WEAPONS, item.weaponId) ? { kind: 'weapon', weaponId: item.weaponId } : null;
    case 'outfit':
      return Object.hasOwn(OUTFITS, item.outfitId) ? { kind: 'outfit', outfitId: item.outfitId } : null;
  }
}

/**
 * Makes any Intent safe to apply: non-finite numbers become 0, a move vector longer than 1
 * is scaled down to length 1, and an equip or buy naming an unknown weapon or outfit becomes
 * null. step() runs
 * every Intent through this, so callers (input, AI, network) cannot make a character faster
 * than MOVE_SPEED. Whether the character owns the weapon or can pay is step()'s business.
 */
export function sanitizeIntent(intent: Intent): Intent {
  let moveX = finiteOr0(intent.moveX);
  let moveZ = finiteOr0(intent.moveZ);
  const length = Math.hypot(moveX, moveZ);
  if (length > 1) {
    moveX /= length;
    moveZ /= length;
  }
  const t = intent.teleportTo;
  const teleportTo = t !== null && Number.isFinite(t.x) && Number.isFinite(t.z) ? { x: t.x, z: t.z } : null;
  return {
    moveX,
    moveZ,
    attack: intent.attack,
    teleportTo,
    equip: knownWeapon(intent.equip),
    buy: knownShopItem(intent.buy),
  };
}
