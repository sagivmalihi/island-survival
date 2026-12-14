/**
 * Public API of the simulation. Other layers import from 'src/sim' (this file) rather than
 * reaching into individual sim files, so the sim can be reorganised freely.
 */
export * from './types';
export * from './constants';
export { createGame, newCharacter } from './create';
export { step } from './step';
export type { IntentMap } from './step';
export { idleIntent, sanitizeIntent } from './intent';
export { serialize, deserialize, cloneState } from './serialize';
export type { Json } from './serialize';
export { decideIntent } from './ai';
export type { Brain } from './ai';
export { WEAPONS, WEAPON_IDS, STARTING_WEAPON, weaponDef } from './data/weapons';
export type { WeaponDef, MeleeAttack, ProjectileAttack } from './data/weapons';
export { OUTFITS, OUTFIT_IDS, FREE_OUTFIT_IDS, outfitDef } from './data/outfits';
export type { OutfitDef, OutfitKind } from './data/outfits';
export { WORLDS, WORLD_IDS, worldDef } from './data/worlds';
export type { WorldDef, ForestDef, NumberRange } from './data/worlds';
