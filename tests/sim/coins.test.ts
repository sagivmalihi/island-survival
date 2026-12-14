import { describe, expect, it } from 'vitest';
import {
  CHARACTER_RADIUS,
  COIN_TOP_UP_TICKS,
  COIN_VALUE,
  PICKUP_RADIUS,
  PICKUP_SPAWN_CLEARANCE,
  WORLDS,
  WORLD_IDS,
  createGame,
  serialize,
  step,
} from '../../src/sim';
import type { CoinPickup, GameState, Vec2 } from '../../src/sim';
import { distance } from '../../src/sim/geometry';
import { isFree } from '../../src/sim/collision';
import { IDLE, character, emptyGame, eventsOf, move, newGame, place, run } from './helpers';

function coins(state: GameState): CoinPickup[] {
  return state.pickups.filter((p): p is CoinPickup => p.kind === 'coin');
}

function putCoin(state: GameState, x: number, z: number, amount = COIN_VALUE): CoinPickup {
  const coin: CoinPickup = { id: state.nextEntityId, kind: 'coin', position: { x, z }, amount };
  state.nextEntityId += 1;
  state.pickups.push(coin);
  return coin;
}

describe('coins in the world', () => {
  it.each(WORLD_IDS)(
    'the %s world starts with its coin target, each where a character can stand',
    (worldId) => {
      const state = newGame({ worldId });
      expect(coins(state)).toHaveLength(WORLDS[worldId].coinTarget);
      for (const c of coins(state)) {
        expect(isFree(c.position, CHARACTER_RADIUS, state.world)).toBe(true);
        expect(c.amount).toBe(COIN_VALUE);
      }
      expect(new Set(state.pickups.map((p) => p.id)).size).toBe(state.pickups.length);
    },
  );

  it('scatters coins from the seed: same seed, same coins; another seed, other coins', () => {
    const where = (seed: number) => JSON.stringify(coins(newGame({ seed })).map((c) => c.position));
    expect(where(5)).toBe(where(5));
    expect(where(5)).not.toBe(where(6));
  });

  it('walking over a coin collects it: pickup and coin events, coins go up', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    const coin = putCoin(state, 0, 2);
    const events = run(state, 30, { p1: move(0, 1) });
    expect(events.filter((e) => e.type === 'pickup' || e.type === 'coin')).toEqual([
      { type: 'pickup', characterId: 'p1', pickup: coin },
      { type: 'coin', characterId: 'p1', amount: COIN_VALUE },
    ]);
    expect(p1.coins).toBe(COIN_VALUE);
    expect(state.pickups).toEqual([]);
  });

  it('collects within PICKUP_RADIUS of the centre and not beyond', () => {
    const state = emptyGame();
    putCoin(state, PICKUP_RADIUS - 1e-6, 0);
    putCoin(state, 0, PICKUP_RADIUS + 1e-3);
    const events = step(state, { p1: IDLE });
    expect(eventsOf(events, 'pickup')).toHaveLength(1);
    expect(state.pickups).toHaveLength(1);
  });

  it('collects every coin underfoot in one tick, in order', () => {
    const state = emptyGame();
    putCoin(state, 0.1, 0, 1);
    putCoin(state, -0.1, 0, 5);
    const events = step(state, { p1: IDLE });
    expect(eventsOf(events, 'coin').map((e) => e.amount)).toEqual([1, 5]);
    expect(character(state, 'p1').coins).toBe(6);
  });

  it('a knocked-out character collects nothing', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    Object.assign(p1, { alive: false, hp: 0, lives: 2, respawnTicks: 50 });
    putCoin(state, 0, 0);
    expect(eventsOf(step(state, { p1: IDLE }), 'pickup')).toEqual([]);
    expect(state.pickups).toHaveLength(1);
  });

  it('missing coins come back one every COIN_TOP_UP_TICKS, up to the target, never inside an obstacle', () => {
    const state = newGame({ npcCount: 0 });
    const target = state.spawner.coinTarget;
    // Somebody took 3 coins. p1 waits in a corner, out of the way.
    state.pickups.splice(0, 3);
    place(state, 'p1', state.world.bounds.minX + 1, state.world.bounds.minZ + 1);
    const counts: number[] = [];
    for (let t = 0; t < 4 * (COIN_TOP_UP_TICKS + 1); t++) {
      step(state, { p1: IDLE });
      counts.push(coins(state).length);
    }
    expect(counts[COIN_TOP_UP_TICKS - 1]).toBe(target - 3);
    expect(counts[COIN_TOP_UP_TICKS]).toBe(target - 2);
    expect(counts[2 * COIN_TOP_UP_TICKS + 1]).toBe(target - 1);
    expect(counts[3 * COIN_TOP_UP_TICKS + 2]).toBe(target);
    expect(Math.max(...counts)).toBe(target);
    for (const c of coins(state)) expect(isFree(c.position, CHARACTER_RADIUS, state.world)).toBe(true);
  });

  it('missing coins never come back under someone or on a spawn point', () => {
    const state = newGame({ npcCount: 0 });
    const p1 = character(state, 'p1');
    // Everything but one coin is gone, and the player stands still: dozens of coins come back.
    const keep = coins(state)[0];
    state.pickups = state.pickups.filter((p) => p.kind !== 'coin' || p === keep);
    const before = new Set(state.pickups.map((p) => p.id));
    run(state, 30 * COIN_TOP_UP_TICKS, { p1: IDLE });
    const fresh = coins(state).filter((c) => !before.has(c.id));
    expect(fresh.length).toBeGreaterThan(20);
    for (const c of fresh) {
      expect(distance(c.position, p1.position)).toBeGreaterThanOrEqual(PICKUP_SPAWN_CLEARANCE);
      for (const s of state.world.spawnPoints)
        expect(distance(c.position, s)).toBeGreaterThanOrEqual(PICKUP_SPAWN_CLEARANCE);
    }
  });

  it('a teleport pickup gives the teleport', () => {
    const state = emptyGame();
    state.pickups = [{ id: state.nextEntityId, kind: 'teleport', position: { x: 0, z: 0 } }];
    state.nextEntityId += 1;
    const events = step(state, { p1: IDLE });
    expect(events.map((e) => e.type)).toEqual(['pickup']);
    expect(character(state, 'p1').hasTeleport).toBe(true);
  });

  it('coins are plain data in the saved state', () => {
    const state = newGame();
    expect((JSON.parse(serialize(state)) as GameState).pickups).toEqual(state.pickups);
  });
});

describe('no free pickups when a game starts', () => {
  /** Shortest distance from any pickup to a spawn point or a character. */
  function closest(state: GameState): number {
    const spots: Vec2[] = [...state.world.spawnPoints, ...state.characters.map((c) => c.position)];
    let best = Infinity;
    for (const p of state.pickups) for (const s of spots) best = Math.min(best, distance(p.position, s));
    return best;
  }

  it.each(WORLD_IDS)(
    'the %s world, 150 seeds: every pickup lies PICKUP_SPAWN_CLEARANCE or more from every spawn point and character, and nobody collects anything on the first tick',
    (worldId) => {
      expect(PICKUP_SPAWN_CLEARANCE).toBeGreaterThan(PICKUP_RADIUS + CHARACTER_RADIUS);
      const bad: string[] = [];
      for (let seed = 0; seed < 150; seed++) {
        const state = createGame({
          seed,
          worldId,
          players: [{ name: 'אריאל', outfitId: 'cat', ownedOutfits: ['cat'] }],
          npcCount: 6,
        });
        const d = closest(state);
        const picked = eventsOf(step(state, { p1: IDLE }), 'pickup');
        if (d < PICKUP_SPAWN_CLEARANCE || picked.length > 0)
          bad.push(
            `seed ${String(seed)}: closest ${d.toFixed(2)} m, ${String(picked.length)} picked up on tick 0`,
          );
      }
      expect(bad).toEqual([]);
    },
  );
});
