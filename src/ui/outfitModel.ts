/**
 * Which outfit cards the outfit screen shows as open and which as locked. Pure, unit-tested in
 * tests/ui/outfitModel.test.ts.
 *
 * Free outfits and bought ones can be picked. The others are shown, with their price, and are
 * bought in the shop during a game (with the coins of that game).
 */
import { OUTFIT_IDS, OUTFITS } from '../sim';
import type { OutfitId, OutfitKind } from '../sim';

export type OutfitCard = {
  id: OutfitId;
  kind: OutfitKind;
  name: string;
  /** Coins in the shop; 0 for a free outfit. */
  price: number;
  /** Not free and not bought yet: shown, previewed, but not picked. */
  locked: boolean;
};

/** True if the outfit can be worn: it is free, or the player bought it. */
export function canWearOutfit(
  id: OutfitId,
  owned: readonly OutfitId[],
  prices: Readonly<Record<OutfitId, number>>,
): boolean {
  return prices[id] <= 0 || owned.includes(id);
}

/** Every outfit, in table order (the free ones first), with its lock. */
export function outfitCards(
  owned: readonly OutfitId[],
  prices: Readonly<Record<OutfitId, number>>,
): OutfitCard[] {
  return OUTFIT_IDS.map((id) => ({
    id,
    kind: OUTFITS[id].kind,
    name: OUTFITS[id].nameHe,
    price: prices[id],
    locked: !canWearOutfit(id, owned, prices),
  }));
}
