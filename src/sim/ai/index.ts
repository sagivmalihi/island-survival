/**
 * NPC brains. A brain turns (state, characterId) into the same Intent a human would send.
 *
 * Contract for every brain:
 * - Pure simulation code: deterministic, no DOM, no clocks, randomness only via src/sim/rng.
 * - It may update its own character's `brain` memory and advance `state.rng`; it must not
 *   change anything else (step() applies the Intent).
 * - It must not look at Character.kind: a brain drives whoever has no Intent this tick.
 */
import type { CharacterId, GameState, Intent } from '../types';
import { idleIntent } from '../intent';
import { fighterIntent } from './fighter';

export type Brain = (state: GameState, characterId: CharacterId) => Intent;

/** The brain step() uses for every character that did not get an Intent this tick. */
export const decideIntent: Brain = (state, characterId) => {
  const self = state.characters.find((c) => c.id === characterId);
  if (!self?.alive) return idleIntent();
  return fighterIntent(state, self);
};
