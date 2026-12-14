/**
 * Things lying on the ground, always where a character can stand (so each can be reached) and
 * never within PICKUP_SPAWN_CLEARANCE of a spawn point or a living character (no free pickups):
 *
 * - Coins: scattered when the game starts and topped up over time to the world's coinTarget.
 * - Weapons: WEAPON_PICKUP_TARGET lie around (better ones rarer, src/sim/arming.ts); while
 *   fewer do, one more appears every WEAPON_PICKUP_TOP_UP_TICKS of game time.
 * - The teleport: TELEPORT_PICKUP_TARGET lies around; when it is taken, a new one appears
 *   within TELEPORT_PICKUP_TOP_UP_TICKS.
 *
 * Walking over a pickup collects it, unless it would do nothing for the character: a weapon
 * it owns, or a teleport it has. Such a pickup stays on the ground for someone else.
 */
import {
  CHARACTER_RADIUS,
  COIN_MIN_SPACING,
  COIN_TOP_UP_TICKS,
  COIN_VALUE,
  PICKUP_MIN_SPACING,
  PICKUP_RADIUS,
  PICKUP_SPAWN_CLEARANCE,
  TELEPORT_PICKUP_TARGET,
  TELEPORT_PICKUP_TOP_UP_TICKS,
  WEAPON_PICKUP_TARGET,
  WEAPON_PICKUP_TOP_UP_TICKS,
} from './constants';
import { groundWeapon } from './arming';
import { isFree } from './collision';
import { distance } from './geometry';
import { gainWeapon } from './inventory';
import { randomRange } from './rng';
import type { Character, GameEvent, GameState, Pickup, Vec2 } from './types';

/** Random spots tried for one coin before trying again on a later tick. */
const COIN_PLACE_ATTEMPTS = 20;
/** Coins keep this far from the edge, in metres. */
const COIN_EDGE_MARGIN = 1;

function countOf(state: GameState, kind: Pickup['kind']): number {
  let n = 0;
  for (const p of state.pickups) if (p.kind === kind) n += 1;
  return n;
}

function coinCount(state: GameState): number {
  return countOf(state, 'coin');
}

/** True if `p` is within PICKUP_SPAWN_CLEARANCE of a spawn point or a living character. */
function tooCloseToSomeone(state: GameState, p: Vec2): boolean {
  return (
    state.world.spawnPoints.some((s) => distance(s, p) < PICKUP_SPAWN_CLEARANCE) ||
    state.characters.some((c) => c.alive && distance(c.position, p) < PICKUP_SPAWN_CLEARANCE)
  );
}

/**
 * A random spot where a character can stand, at least COIN_MIN_SPACING from every pickup,
 * `itemSpacing` from every weapon and teleport lying around and PICKUP_SPAWN_CLEARANCE from
 * every spawn point and living character; null if none was found this time.
 */
function freeSpot(state: GameState, itemSpacing: number): Vec2 | null {
  const b = state.world.bounds;
  for (let attempt = 0; attempt < COIN_PLACE_ATTEMPTS; attempt++) {
    const position = {
      x: randomRange(state, b.minX + COIN_EDGE_MARGIN, b.maxX - COIN_EDGE_MARGIN),
      z: randomRange(state, b.minZ + COIN_EDGE_MARGIN, b.maxZ - COIN_EDGE_MARGIN),
    };
    if (!isFree(position, CHARACTER_RADIUS, state.world)) continue;
    if (tooCloseToSomeone(state, position)) continue;
    const crowded = state.pickups.some((p) => {
      const d = distance(p.position, position);
      return d < COIN_MIN_SPACING || (p.kind !== 'coin' && d < itemSpacing);
    });
    if (!crowded) return position;
  }
  return null;
}

/**
 * Puts one coin at a random spot where a character can stand (so it can always be reached)
 * and not next to another coin. Returns false if no such spot was found this time.
 */
export function placeCoin(state: GameState): boolean {
  const position = freeSpot(state, 0);
  if (position === null) return false;
  state.pickups.push({ id: state.nextEntityId, kind: 'coin', position, amount: COIN_VALUE });
  state.nextEntityId += 1;
  return true;
}

/** Lays one weapon (better ones rarer) at a free spot, if one is found this time. */
function placeWeapon(state: GameState): void {
  const weaponId = groundWeapon(state);
  const position = freeSpot(state, PICKUP_MIN_SPACING);
  if (position === null) return;
  state.pickups.push({ id: state.nextEntityId, kind: 'weapon', position, weaponId });
  state.nextEntityId += 1;
}

/** Lays one teleport item at a free spot, if one is found this time. */
function placeTeleport(state: GameState): void {
  const position = freeSpot(state, PICKUP_MIN_SPACING);
  if (position === null) return;
  state.pickups.push({ id: state.nextEntityId, kind: 'teleport', position });
  state.nextEntityId += 1;
}

/** Fills the world with coins up to its target. */
export function scatterCoins(state: GameState): void {
  for (let i = coinCount(state); i < state.spawner.coinTarget; i++) placeCoin(state);
}

/** Lays out everything a new game starts with: coins, then weapons, then the teleport. */
export function scatterPickups(state: GameState): void {
  scatterCoins(state);
  for (let i = countOf(state, 'weapon'); i < WEAPON_PICKUP_TARGET; i++) placeWeapon(state);
  for (let i = countOf(state, 'teleport'); i < TELEPORT_PICKUP_TARGET; i++) placeTeleport(state);
}

/**
 * Brings back weapons and the teleport over time: on every WEAPON_PICKUP_TOP_UP_TICKS-th tick
 * one weapon if fewer than the target lie around, and likewise for the teleport. Counted from
 * state.tick, so no timer is kept.
 */
export function topUpItems(state: GameState): void {
  const tick = state.tick;
  if (
    tick > 0 &&
    tick % WEAPON_PICKUP_TOP_UP_TICKS === 0 &&
    countOf(state, 'weapon') < WEAPON_PICKUP_TARGET
  ) {
    placeWeapon(state);
  }
  if (
    tick > 0 &&
    tick % TELEPORT_PICKUP_TOP_UP_TICKS === 0 &&
    countOf(state, 'teleport') < TELEPORT_PICKUP_TARGET
  ) {
    placeTeleport(state);
  }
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

/** False for a pickup that would do nothing for `c`: a weapon it owns, a teleport it has. */
function wants(c: Character, pickup: Pickup): boolean {
  switch (pickup.kind) {
    case 'coin':
      return true;
    case 'weapon':
      return !c.inventory.includes(pickup.weaponId);
    case 'teleport':
      return !c.hasTeleport;
  }
}

/** Every living character collects every pickup it stands on and wants, in character order. */
export function collectPickups(state: GameState, events: GameEvent[]): void {
  for (const c of state.characters) {
    if (!c.alive) continue;
    for (let i = 0; i < state.pickups.length;) {
      const pickup = state.pickups[i];
      if (
        pickup !== undefined &&
        distance(pickup.position, c.position) <= PICKUP_RADIUS &&
        wants(c, pickup)
      ) {
        state.pickups.splice(i, 1);
        collect(c, pickup, events);
      } else {
        i += 1;
      }
    }
  }
}
