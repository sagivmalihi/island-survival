/**
 * Small pure rules the app applies around a game. Unit-tested in tests/app/.
 */
import { FREE_OUTFIT_IDS } from '../sim';
import type { CharacterId, GameEvent, OutfitId } from '../sim';
import { canWearOutfit } from '../ui';
import type { ShopPrices } from '../ui';

/** Outfit of a first-time player, until they pick one. */
export const DEFAULT_OUTFIT: OutfitId = 'pantsShirt';

/** Computer characters in a game. */
export const NPC_COUNT = 6;

/** True if this tick's events end the game for the player on this device. */
export function isLocalGameOver(events: readonly GameEvent[], localId: CharacterId): boolean {
  return events.some((e) => e.type === 'gameOver' && e.characterId === localId);
}

/**
 * What the player keeps from one game to the next. Per the brief, a game over (or leaving a
 * game) resets coins, knock-outs and weapons: those live only in the GameState, which is
 * thrown away. The name, the selfie, the outfit choice and the outfits bought are kept
 * (docs/DECISIONS.md: bought outfits survive a game over).
 */
export type Profile = {
  name: string;
  selfie: string | null;
  outfit: OutfitId;
  /** Outfits bought in the shop, in the order they were bought. Never the free ones. */
  boughtOutfits: OutfitId[];
};

/** What a new game's PlayerSetup.ownedOutfits holds: every free outfit plus the bought ones, once each. */
export function ownedOutfitsForGame(bought: readonly OutfitId[]): OutfitId[] {
  return [...new Set([...FREE_OUTFIT_IDS, ...bought])];
}

/** The outfits the player on this device bought in this tick (an outfit bought is worn at once). */
export function outfitsBought(events: readonly GameEvent[], localId: CharacterId): OutfitId[] {
  const bought: OutfitId[] = [];
  for (const e of events) {
    if (e.type === 'purchase' && e.characterId === localId && e.item.kind === 'outfit')
      bought.push(e.item.outfitId);
  }
  return bought;
}

/** `bought` plus `outfitId`, if it costs coins and is not in the list yet. */
export function addBoughtOutfit(
  bought: readonly OutfitId[],
  outfitId: OutfitId,
  prices: ShopPrices,
): OutfitId[] {
  if (prices.outfit[outfitId] <= 0 || bought.includes(outfitId)) return [...bought];
  return [...bought, outfitId];
}

/** The outfit a game starts in: the saved choice if it can be worn, else the default. */
export function wearableOutfit(
  saved: OutfitId | null,
  bought: readonly OutfitId[],
  prices: ShopPrices,
): OutfitId {
  return saved !== null && canWearOutfit(saved, bought, prices.outfit) ? saved : DEFAULT_OUTFIT;
}
