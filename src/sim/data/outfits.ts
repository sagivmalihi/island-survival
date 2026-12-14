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
  dress: { nameHe: 'שמלה', kind: 'human', price: 0 },
  pantsShirt: { nameHe: 'מכנסיים וחולצה', kind: 'human', price: 0 },
  knight: { nameHe: 'אביר', kind: 'human', price: 0 },
  wolf: { nameHe: 'זאב', kind: 'animal', price: 0 },
  cat: { nameHe: 'חתול', kind: 'animal', price: 0 },
  dragon: { nameHe: 'דרקון', kind: 'animal', price: 0 },
  unicorn: { nameHe: 'חד־קרן', kind: 'animal', price: 0 },
} as const satisfies Record<string, OutfitDef>;

export type OutfitId = keyof typeof OUTFITS;

/** All outfit ids, in table order. */
export const OUTFIT_IDS = Object.keys(OUTFITS) as readonly OutfitId[];

export function outfitDef(id: OutfitId): OutfitDef {
  return OUTFITS[id];
}
