import { createGame, idleIntent, step } from '../../src/sim';
import type { Character, GameConfig, GameEvent, GameState, Intent, IntentMap } from '../../src/sim';

export function newGame(overrides: Partial<GameConfig> = {}): GameState {
  return createGame({
    seed: 1234,
    worldId: 'nature',
    players: [{ name: 'אריאל', outfitId: 'dress' }],
    npcCount: 3,
    ...overrides,
  });
}

/** A game on an empty map (no obstacles), for exact movement tests. */
export function emptyGame(overrides: Partial<GameConfig> = {}): GameState {
  const state = newGame({ npcCount: 0, ...overrides });
  state.world.obstacles = [];
  return state;
}

export function character(state: GameState, id: string): Character {
  const c = state.characters.find((x) => x.id === id);
  if (c === undefined) throw new Error(`no character ${id}`);
  return c;
}

export function move(moveX: number, moveZ: number, attack = false): Intent {
  return { ...idleIntent(), moveX, moveZ, attack };
}

/** Steps `ticks` times with the same intents each tick; returns all events. */
export function run(state: GameState, ticks: number, intents: IntentMap = {}): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) events.push(...step(state, intents));
  return events;
}

/**
 * A fixed, seed-independent script of player intents: the "human" wiggles the stick and
 * taps attack. Used to prove that identical inputs give identical games.
 */
export function scriptedIntent(tick: number): Intent {
  return {
    moveX: Math.sin(tick * 0.07),
    moveZ: Math.cos(tick * 0.05),
    attack: tick % 23 === 0,
    teleportTo: null,
  };
}
