import { createGame, idleIntent, step } from '../../src/sim';
import type { Character, GameConfig, GameEvent, GameState, Intent, IntentMap } from '../../src/sim';

export function newGame(overrides: Partial<GameConfig> = {}): GameState {
  return createGame({
    seed: 1234,
    worldId: 'nature',
    players: [{ name: 'אריאל', outfitId: 'dress', ownedOutfits: ['dress'] }],
    npcCount: 3,
    ...overrides,
  });
}

/**
 * A quiet arena for exact tests: no obstacles, no coins (and none coming back), nobody
 * protected. The NPC target stays as created, so knocked-out NPCs are still replaced.
 */
export function emptyGame(overrides: Partial<GameConfig> = {}): GameState {
  const state = newGame({ npcCount: 0, ...overrides });
  state.world.obstacles = [];
  state.pickups = [];
  state.spawner.coinTarget = 0;
  for (const c of state.characters) c.protectedTicks = 0;
  return state;
}

export function character(state: GameState, id: string): Character {
  const c = state.characters.find((x) => x.id === id);
  if (c === undefined) throw new Error(`no character ${id}`);
  return c;
}

/** Puts a character at (x, z) facing `facing` (yaw; 0 faces +z). */
export function place(state: GameState, id: string, x: number, z: number, facing = 0): Character {
  const c = character(state, id);
  c.position = { x, z };
  c.facing = facing;
  return c;
}

/**
 * p1 at the origin facing +z, npc1 `distance` metres straight ahead of it facing back, on an
 * empty map, nobody protected. Pass intents for both, or npc1's brain drives it.
 */
export function duel(distance = 1.5): { state: GameState; p1: Character; npc1: Character } {
  const state = emptyGame({ npcCount: 1 });
  const p1 = place(state, 'p1', 0, 0, 0);
  const npc1 = place(state, 'npc1', 0, distance, Math.PI);
  return { state, p1, npc1 };
}

export function move(moveX: number, moveZ: number, attack = false): Intent {
  return { ...idleIntent(), moveX, moveZ, attack };
}

export const IDLE: Intent = idleIntent();
export const SWING: Intent = { ...idleIntent(), attack: true };

/** Steps `ticks` times with the same intents each tick; returns all events. */
export function run(state: GameState, ticks: number, intents: IntentMap = {}): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) events.push(...step(state, intents));
  return events;
}

/** The events of one type, typed. */
export function eventsOf<T extends GameEvent['type']>(
  events: readonly GameEvent[],
  type: T,
): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
}

/** Steps until `done(events of this tick)` or `limit` ticks; returns the tick count used. */
export function runUntil(
  state: GameState,
  limit: number,
  intents: IntentMap | ((state: GameState) => IntentMap),
  done: (events: readonly GameEvent[]) => boolean,
): number {
  for (let i = 1; i <= limit; i++) {
    const events = step(state, typeof intents === 'function' ? intents(state) : intents);
    if (done(events)) return i;
  }
  throw new Error(`runUntil: nothing happened within ${String(limit)} ticks`);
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
    equip: null,
    buy: null,
  };
}
