/**
 * Outfit table. Outfits are purely cosmetic: no rule in src/sim may read an outfit's kind
 * or id to change what a character can do (an animal is just a different look).
 *
 * To add an outfit: add an entry here. The renderer keeps its own look-up keyed by
 * OutfitId, so typecheck tells you where the new outfit still needs a look.
 */

export type OutfitKind = 'human' | 'animal';

export type OutfitDef = {
  /** Display name, Hebrew. */
  nameHe: string;
  kind: OutfitKind;
  /** Shop price in coins. 0 means it is available from the start. */
  price: number;
};

export const OUTFITS = {
  // Free from the start.
  dress: { nameHe: 'שמלה', kind: 'human', price: 0 },
  pantsShirt: { nameHe: 'מכנסיים וחולצה', kind: 'human', price: 0 },
  knight: { nameHe: 'אביר', kind: 'human', price: 0 },
  wolf: { nameHe: 'זאב', kind: 'animal', price: 0 },
  cat: { nameHe: 'חתול', kind: 'animal', price: 0 },
  dragon: { nameHe: 'דרקון', kind: 'animal', price: 0 },
  unicorn: { nameHe: 'חד־קרן', kind: 'animal', price: 0 },
  // Sold in the shop: one to three minutes of coins each. Bought ones survive a game over, so
  // the ten are a collection that grows over several games (about 390 coins in all).
  princess: { nameHe: 'נסיכה', kind: 'human', price: 40 },
  pirate: { nameHe: 'פיראט', kind: 'human', price: 30 },
  ninja: { nameHe: "נינג'ה", kind: 'human', price: 40 },
  astronaut: { nameHe: 'אסטרונאוט', kind: 'human', price: 50 },
  superhero: { nameHe: 'גיבור־על', kind: 'human', price: 60 },
  bunny: { nameHe: 'ארנב', kind: 'animal', price: 20 },
  panda: { nameHe: 'פנדה', kind: 'animal', price: 30 },
  fox: { nameHe: 'שועל', kind: 'animal', price: 30 },
  penguin: { nameHe: 'פינגווין', kind: 'animal', price: 40 },
  lion: { nameHe: 'אריה', kind: 'animal', price: 50 },
} as const satisfies Record<string, OutfitDef>;

export type OutfitId = keyof typeof OUTFITS;

/** All outfit ids, in table order. */
export const OUTFIT_IDS = Object.keys(OUTFITS) as readonly OutfitId[];

/** Outfits with price 0, in table order: everyone owns these from the start. */
export const FREE_OUTFIT_IDS: readonly OutfitId[] = OUTFIT_IDS.filter((id) => OUTFITS[id].price === 0);

export function outfitDef(id: OutfitId): OutfitDef {
  return OUTFITS[id];
}
