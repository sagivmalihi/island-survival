/**
 * What the shop shows, as plain data: for every item, its price and whether the player can
 * buy it, owns it, or is short of coins. No DOM here; unit-tested in tests/ui/shopModel.test.ts.
 *
 * The shop never decides a purchase: buying sends `Intent.buy` and step() checks the price.
 * This model only greys out what cannot work, so a child is never offered a dead button.
 */
import { OUTFIT_IDS, OUTFITS, START_LIVES, WEAPON_IDS, WEAPONS } from '../sim';
import type { Character, OutfitId, ShopItem, WeaponId } from '../sim';

/**
 * Prices of everything the shop sells, in coins. src/app builds it from the sim tables
 * (`src/app/shopPrices.ts`), so the UI shows exactly the prices step() charges.
 */
export type ShopPrices = {
  life: number;
  weapon: Readonly<Record<WeaponId, number>>;
  outfit: Readonly<Record<OutfitId, number>>;
};

/** The most lives a player can have; a life is sold only below this (the brief: 3 lives). */
export const MAX_LIVES = START_LIVES;

/**
 * - `buy`: can be bought now.
 * - `poor`: not enough coins (`missing` says how many more).
 * - `owned`: the player has it already.
 * - `full`: a life, and the player already has every heart.
 */
export type ShopItemState = 'buy' | 'poor' | 'owned' | 'full';

export type ShopEntry = {
  item: ShopItem;
  /** Stable id for the DOM and tests: 'life', 'weapon-bow', 'outfit-princess'. */
  key: string;
  name: string;
  price: number;
  state: ShopItemState;
  /** Coins still missing when `state` is 'poor', else 0. */
  missing: number;
};

export type ShopView = {
  coins: number;
  life: ShopEntry;
  /** All weapons, in tier order (the table order). */
  weapons: ShopEntry[];
  /** The outfits that cost coins, in table order. */
  outfits: ShopEntry[];
  /** True if at least one item can be bought now (the shop button shows a badge). */
  canBuyAny: boolean;
};

/** Stable key of a shop item, for test ids and for matching a purchase to a card. */
export function shopItemKey(item: ShopItem): string {
  switch (item.kind) {
    case 'life':
      return 'life';
    case 'weapon':
      return `weapon-${item.weaponId}`;
    case 'outfit':
      return `outfit-${item.outfitId}`;
  }
}

/** True if two shop items are the same thing. */
export function sameShopItem(a: ShopItem, b: ShopItem): boolean {
  return shopItemKey(a) === shopItemKey(b);
}

function entry(item: ShopItem, name: string, price: number, coins: number, owned: boolean): ShopEntry {
  const key = shopItemKey(item);
  if (owned) return { item, key, name, price, state: 'owned', missing: 0 };
  const missing = Math.max(0, price - coins);
  return { item, key, name, price, state: missing > 0 ? 'poor' : 'buy', missing };
}

/** The part of a Character the shop looks at. */
export type ShopBuyer = Pick<Character, 'coins' | 'lives' | 'inventory' | 'ownedOutfits'>;

/** Everything the shop shows for `player` at these prices. */
export function shopView(player: ShopBuyer, prices: ShopPrices): ShopView {
  const coins = Math.max(0, Math.floor(player.coins));
  const lifeItem: ShopItem = { kind: 'life' };
  const life: ShopEntry =
    player.lives >= MAX_LIVES
      ? { item: lifeItem, key: 'life', name: '', price: prices.life, state: 'full', missing: 0 }
      : entry(lifeItem, '', prices.life, coins, false);
  const weapons = WEAPON_IDS.map((weaponId) =>
    entry(
      { kind: 'weapon', weaponId },
      WEAPONS[weaponId].nameHe,
      prices.weapon[weaponId],
      coins,
      player.inventory.includes(weaponId),
    ),
  );
  const outfits = OUTFIT_IDS.filter((outfitId) => prices.outfit[outfitId] > 0).map((outfitId) =>
    entry(
      { kind: 'outfit', outfitId },
      OUTFITS[outfitId].nameHe,
      prices.outfit[outfitId],
      coins,
      player.ownedOutfits.includes(outfitId),
    ),
  );
  const canBuyAny = [life, ...weapons, ...outfits].some((e) => e.state === 'buy');
  return { coins, life, weapons, outfits, canBuyAny };
}
