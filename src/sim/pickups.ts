/**
 * Things lying on the ground. Coins are scattered when the game starts and topped up over
 * time to the world's coinTarget, never inside an obstacle; walking over a pickup collects it.
 */
import {
  CHARACTER_RADIUS,
  COIN_MIN_SPACING,
  COIN_TOP_UP_TICKS,
  COIN_VALUE,
  PICKUP_RADIUS,
} from './constants';
import { isFree } from './collision';
import { distance } from './geometry';
import { gainWeapon } from './inventory';
import { randomRange } from './rng';
import type { Character, GameEvent, GameState, Pickup } from './types';

/** Random spots tried for one coin before trying again on a later tick. */
const COIN_PLACE_ATTEMPTS = 20;
/** Coins keep this far from the edge, in metres. */
const COIN_EDGE_MARGIN = 1;

function coinCount(state: GameState): number {
  let n = 0;
  for (const p of state.pickups) if (p.kind === 'coin') n += 1;
  return n;
}

/**
 * Puts one coin at a random spot where a character can stand (so it can always be reached)
 * and not next to another coin. Returns false if no such spot was found this time.
 */
export function placeCoin(state: GameState): boolean {
  const b = state.world.bounds;
  for (let attempt = 0; attempt < COIN_PLACE_ATTEMPTS; attempt++) {
    const position = {
      x: randomRange(state, b.minX + COIN_EDGE_MARGIN, b.maxX - COIN_EDGE_MARGIN),
      z: randomRange(state, b.minZ + COIN_EDGE_MARGIN, b.maxZ - COIN_EDGE_MARGIN),
    };
    if (!isFree(position, CHARACTER_RADIUS, state.world)) continue;
    if (state.pickups.some((p) => distance(p.position, position) < COIN_MIN_SPACING)) continue;
    state.pickups.push({ id: state.nextEntityId, kind: 'coin', position, amount: COIN_VALUE });
    state.nextEntityId += 1;
    return true;
  }
  return false;
}

/** Fills the world with coins up to its target. Used when a game starts. */
export function scatterCoins(state: GameState): void {
  for (let i = coinCount(state); i < state.spawner.coinTarget; i++) placeCoin(state);
}

/** While coins are missing, brings one back every COIN_TOP_UP_TICKS. */
export function topUpCoins(state: GameState): void {
  const s = state.spawner;
  if (coinCount(state) >= s.coinTarget) {
    s.coinTicks = 0;
    return;
  }
  if (s.coinTicks === 0) {
    s.coinTicks = COIN_TOP_UP_TICKS;
    return;
  }
  s.coinTicks -= 1;
  if (s.coinTicks === 0) placeCoin(state);
}

function collect(c: Character, pickup: Pickup, events: GameEvent[]): void {
  events.push({ type: 'pickup', characterId: c.id, pickup });
  switch (pickup.kind) {
    case 'coin':
      c.coins += pickup.amount;
      events.push({ type: 'coin', characterId: c.id, amount: pickup.amount });
      return;
    case 'weapon':
      gainWeapon(c, pickup.weaponId, events);
      return;
    case 'teleport':
      c.hasTeleport = true;
      return;
  }
}

/** Every living character collects every pickup it stands on, in character order. */
export function collectPickups(state: GameState, events: GameEvent[]): void {
  for (const c of state.characters) {
    if (!c.alive) continue;
    for (let i = 0; i < state.pickups.length;) {
      const pickup = state.pickups[i];
      if (pickup !== undefined && distance(pickup.position, c.position) <= PICKUP_RADIUS) {
        state.pickups.splice(i, 1);
        collect(c, pickup, events);
      } else {
        i += 1;
      }
    }
  }
}
