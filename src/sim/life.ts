/**
 * Coming back after a knock-out. A knocked-out character waits RESPAWN_TICKS; with lives
 * left it then reappears with full hp and spawn protection, away from everyone else. With no
 * lives left it stays out for good (population.ts clears computer characters away).
 *
 * Nothing here looks at Character.kind.
 */
import { MAX_HP, RESPAWN_CLEAR_DISTANCE, SPAWN_PROTECTION_TICKS } from './constants';
import { newBrainMemory } from './create';
import { chooseSpawnSpot, distanceToNearest, facingTowardNearest } from './spawn';
import type { Character, GameEvent, GameState } from './types';

/** Knocked out, no lives left, poof over: this character will never act again. */
export function isOutForGood(c: Character): boolean {
  return !c.alive && c.lives === 0 && c.respawnTicks === 0;
}

function respawn(state: GameState, c: Character, events: GameEvent[]): void {
  c.position = chooseSpawnSpot(
    state,
    (spot) => distanceToNearest(spot, state.characters, (o) => o !== c) / RESPAWN_CLEAR_DISTANCE,
  );
  c.facing = facingTowardNearest(state, c, c.position) ?? c.facing;
  c.hp = MAX_HP;
  c.alive = true;
  c.cooldownTicks = 0;
  c.stunTicks = 0;
  c.knockback = { x: 0, z: 0 };
  c.protectedTicks = SPAWN_PROTECTION_TICKS;
  c.brain = newBrainMemory();
  events.push({ type: 'respawn', characterId: c.id });
}

/** Counts down every knocked-out character; brings back those whose wait is over. */
export function updateRespawns(state: GameState, events: GameEvent[]): void {
  for (const c of state.characters) {
    if (c.alive || c.respawnTicks === 0) continue;
    c.respawnTicks -= 1;
    if (c.respawnTicks === 0 && c.lives > 0) respawn(state, c, events);
  }
}
