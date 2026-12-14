/**
 * The one place the app reads shop prices from the sim, so the shop and the outfit screen show
 * exactly what step() charges.
 */
import { OUTFIT_IDS, OUTFITS, WEAPON_IDS, WEAPONS } from '../sim';
import type { OutfitId, WeaponId } from '../sim';
import type { ShopPrices } from '../ui';

// PHASE2-INTEGRATION: use LIFE_PRICE from src/sim (the sim agent adds it; same number until then).
const LIFE_PRICE = 30;

export function shopPrices(): ShopPrices {
  const weapon = Object.fromEntries(WEAPON_IDS.map((id) => [id, WEAPONS[id].price])) as Record<
    WeaponId,
    number
  >;
  const outfit = Object.fromEntries(OUTFIT_IDS.map((id) => [id, OUTFITS[id].price])) as Record<
    OutfitId,
    number
  >;
  return { life: LIFE_PRICE, weapon, outfit };
}
