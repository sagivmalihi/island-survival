import { decideIntent } from './ai';
import { CHARACTER_RADIUS, FACING_DEADZONE, MOVE_SPEED, TICK_DT } from './constants';
import { resolveAgainstWorld } from './collision';
import { weaponDef } from './data/weapons';
import { sanitizeIntent } from './intent';
import type { Character, CharacterId, GameEvent, GameState, Intent } from './types';

/** Intents for one tick, keyed by character id. Missing ids are driven by the AI. */
export type IntentMap = Readonly<Record<CharacterId, Intent>>;

function moveCharacter(state: GameState, c: Character, intent: Intent): void {
  const speed = Math.hypot(intent.moveX, intent.moveZ);
  if (speed === 0) return;
  c.position.x += intent.moveX * MOVE_SPEED * TICK_DT;
  c.position.z += intent.moveZ * MOVE_SPEED * TICK_DT;
  if (speed > FACING_DEADZONE) {
    c.facing = Math.atan2(intent.moveX, intent.moveZ);
  }
  resolveAgainstWorld(c.position, CHARACTER_RADIUS, state.world);
}

function attack(c: Character, intent: Intent, events: GameEvent[]): void {
  if (!intent.attack || c.cooldownTicks > 0) return;
  c.cooldownTicks = weaponDef(c.weaponId).cooldownTicks;
  events.push({ type: 'attack', characterId: c.id, weaponId: c.weaponId });
  // Combat rules (who gets hit, damage, knock-outs, coins) are not built yet.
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
 * Deterministic: the same state and the same intents always give the same result.
 */
export function step(state: GameState, intents: IntentMap): GameEvent[] {
  const events: GameEvent[] = [];

  const decided = state.characters.map((c) => {
    const supplied = Object.hasOwn(intents, c.id) ? intents[c.id] : undefined;
    return sanitizeIntent(supplied ?? decideIntent(state, c.id));
  });

  state.characters.forEach((c, i) => {
    const intent = decided[i];
    if (intent === undefined || !c.alive) return;
    if (c.cooldownTicks > 0) c.cooldownTicks -= 1;
    moveCharacter(state, c, intent);
    attack(c, intent, events);
    // Not built yet: teleport (intent.teleportTo), pickups, projectiles, respawn, game over.
  });

  state.tick += 1;
  return events;
}
