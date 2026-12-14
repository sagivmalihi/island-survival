/**
 * Small pure rules the app applies around a game. Unit-tested in tests/app/.
 */
import type { CharacterId, GameEvent, OutfitId } from '../sim';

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
 * thrown away. The name, the selfie and the outfit choice are kept.
 */
export type Profile = {
  name: string;
  selfie: string | null;
  outfit: OutfitId;
};
