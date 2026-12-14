import { applyActions } from './actions';
import { decideIntent } from './ai';
import { CHARACTER_RADIUS, FACING_DEADZONE, MOVE_SPEED, TICK_DT } from './constants';
import { resolveAgainstWorld } from './collision';
import { resolveAttacks, slide } from './combat';
import { noNegativeZero } from './geometry';
import { sanitizeIntent } from './intent';
import { updateRespawns } from './life';
import { collectPickups, topUpCoins, topUpItems } from './pickups';
import { updatePopulation } from './population';
import type { Character, CharacterId, GameEvent, GameState, Intent } from './types';

/** Intents for one tick, keyed by character id. Missing ids are driven by the AI. */
export type IntentMap = Readonly<Record<CharacterId, Intent>>;

function moveCharacter(state: GameState, c: Character, intent: Intent): void {
  const speed = Math.hypot(intent.moveX, intent.moveZ);
  if (speed === 0) return;
  c.position.x += intent.moveX * MOVE_SPEED * TICK_DT;
  c.position.z += intent.moveZ * MOVE_SPEED * TICK_DT;
  if (speed > FACING_DEADZONE) {
    c.facing = noNegativeZero(Math.atan2(intent.moveX, intent.moveZ));
  }
  resolveAgainstWorld(c.position, CHARACTER_RADIUS, state.world);
}

/**
 * Counts down the character's cooldown and hit-stun and moves it: along its Intent, or,
 * while in hit-stun, along its knock-back. Returns whether it may act (swing) this tick.
 */
function advanceCharacter(state: GameState, c: Character, intent: Intent): boolean {
  if (!c.alive) return false;
  if (c.cooldownTicks > 0) c.cooldownTicks -= 1;
  if (c.stunTicks > 0) {
    slide(state, c);
    return false;
  }
  moveCharacter(state, c, intent);
  return true;
}

/**
 * Advances the game by exactly one tick (TICK_DT seconds of game time).
 *
 * - MUTATES `state` in place. If you need the state from before the tick (e.g. to
 *   interpolate rendering), copy what you need first.
 * - `intents[id]` drives character `id`. Every character without an entry is driven by the
 *   AI (src/sim/ai), human or not, so a server can run this same function.
 * - All intents are decided before any is applied, so the order of characters does not
 *   change what a brain sees.
 * - Returns the events of this tick, for render/audio/UI. The sim never reads them back.
 *
 * Order within a tick:
 *   1. upkeep: knocked-out characters count down and come back (life.ts); computer
 *      characters out for good are cleared away and replaced (population.ts); coins,
 *      weapons and the teleport are topped up (pickups.ts);
 *   2. every Intent is decided (brains for characters without one);
 *   3. timers count down, characters move (or slide back while in hit-stun);
 *   4. instant actions: buy, switch weapon, teleport (actions.ts), so a switch's delay
 *      starts counting on the next tick;
 *   5. swings and shots, all at once, then their hits; then every shot in flight moves and
 *      lands (combat.ts, projectiles.ts);
 *   6. living characters collect the pickups they stand on;
 *   7. spawn protection counts down (after the hits, so it covers exactly
 *      SPAWN_PROTECTION_TICKS ticks, the one the character appears in included).
 *
 * Deterministic: the same state and the same intents always give the same result.
 */
export function step(state: GameState, intents: IntentMap): GameEvent[] {
  const events: GameEvent[] = [];

  updateRespawns(state, events);
  updatePopulation(state, events);
  topUpCoins(state);
  topUpItems(state);

  const decided = state.characters.map((c) => {
    const supplied = Object.hasOwn(intents, c.id) ? intents[c.id] : undefined;
    return sanitizeIntent(supplied ?? decideIntent(state, c.id));
  });

  const ready = state.characters.map((c, i) => {
    const intent = decided[i];
    return intent !== undefined && advanceCharacter(state, c, intent);
  });

  applyActions(state, decided, events);

  resolveAttacks(state, decided, ready, events);
  collectPickups(state, events);
  for (const c of state.characters) {
    if (c.protectedTicks > 0) c.protectedTicks -= 1;
  }

  state.tick += 1;
  return events;
}
