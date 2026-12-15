/**
 * Population: the game never ends by itself (survival, no winning), so the world stays full.
 *
 * - A computer character that is out for good (no lives left, poof over) is removed from
 *   state.characters ('despawn').
 * - While there are fewer computer characters than spawner.npcTarget, a fresh one appears
 *   every NPC_REPLACE_TICKS ('spawn'), far from every player and away from everyone else.
 *   It gets the next id number (ids are never reused), NPC_LIVES lives, spawn protection,
 *   any outfit, and a weapon that is more often better than a sword the longer the game has
 *   run (src/sim/arming.ts).
 * - Players are never removed: a player who is out stays in the list, out, for the UI.
 *
 * This file and createGame are the only places in src/sim that look at Character.kind:
 * creating and clearing away computer characters is what kind is for. Combat, movement,
 * pickups, respawn and the brains never branch on it (tests/sim/kindRule.test.ts checks).
 */
import { NPC_LIVES, NPC_REPLACE_TICKS, NPC_SPAWN_PLAYER_DISTANCE, RESPAWN_CLEAR_DISTANCE } from './constants';
import { armNewcomer } from './arming';
import { newCharacter, npcName } from './create';
import { OUTFIT_IDS } from './data/outfits';
import { isOutForGood } from './life';
import { random, randomPick } from './rng';
import { chooseSpawnSpot, distanceToNearest } from './spawn';
import type { GameEvent, GameState } from './types';

/** Removes in place (other code may hold the array), keeping everyone else's order. */
function clearAwayOutNpcs(state: GameState, events: GameEvent[]): void {
  const list = state.characters;
  for (let i = 0; i < list.length;) {
    const c = list[i];
    if (c?.kind === 'npc' && isOutForGood(c)) {
      list.splice(i, 1);
      events.push({ type: 'despawn', characterId: c.id });
    } else {
      i += 1;
    }
  }
}

function spawnNpc(state: GameState, events: GameEvent[]): void {
  const number = state.spawner.nextNpcNumber;
  state.spawner.nextNpcNumber += 1;
  const position = chooseSpawnSpot(state, (spot) =>
    Math.min(
      distanceToNearest(spot, state.characters, (c) => c.kind === 'player') / NPC_SPAWN_PLAYER_DISTANCE,
      distanceToNearest(spot, state.characters, () => true) / RESPAWN_CLEAR_DISTANCE,
    ),
  );
  const outfitId = randomPick(state, OUTFIT_IDS);
  const facing = random(state) * Math.PI * 2;
  const id = `npc${String(number)}`;
  const npc = newCharacter(id, 'npc', npcName(number - 1), outfitId, position, facing, NPC_LIVES);
  // The longer the game has run, the more newcomers carry a better weapon (src/sim/arming.ts).
  armNewcomer(state, npc, state.tick);
  state.characters.push(npc);
  events.push({ type: 'spawn', characterId: id });
}

/** Clears away computer characters that are out for good and brings fresh ones in time. */
export function updatePopulation(state: GameState, events: GameEvent[]): void {
  clearAwayOutNpcs(state, events);
  const s = state.spawner;
  const npcs = state.characters.filter((c) => c.kind === 'npc').length;
  if (npcs >= s.npcTarget) {
    s.npcTicks = 0;
    return;
  }
  if (s.npcTicks === 0) {
    s.npcTicks = NPC_REPLACE_TICKS;
    return;
  }
  s.npcTicks -= 1;
  if (s.npcTicks === 0) spawnNpc(state, events);
}
