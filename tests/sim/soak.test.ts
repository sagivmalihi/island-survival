/**
 * Soak: long games in all three worlds with a seeded random human (who also taps the shop,
 * switches weapons and teleports at random), a bot that plays to win, and an AI-driven human.
 * Every invariant is checked after every tick; the event stream must show a living world
 * (fights, knock-outs, coins, NPCs replaced, shots, blasts, purchases, weapons picked up); and
 * the games are deterministic, also across a save and restore with shots in flight.
 * The idle human's games are in soakIdle.test.ts (a separate file, so they run in parallel).
 * Seeds are picked for quick tests; the facts hold for most seeds.
 */
import { describe, expect, it } from 'vitest';
import { NPC_REPLACE_TICKS, TICK_RATE, WEAPON_IDS, deserialize, serialize, step } from '../../src/sim';
import type { GameEventType, GameState, IntentMap, WorldId } from '../../src/sim';
import { SOAK_NPCS, newSoakGame, soak } from './soak';
import type { SoakLog } from './soak';

/** A minute of play per game. */
const SOAK_TICKS = 60 * TICK_RATE;

/** Liveness: what must have happened, and how soon, in any soak game. */
function expectLivingWorld(log: SoakLog, state: GameState): void {
  const start = state.tick - log.ticks;
  expect(log.firstTick.pickup ?? Infinity).toBeLessThan(start + 15 * TICK_RATE);
  expect(log.firstTick.hit ?? Infinity).toBeLessThan(start + 30 * TICK_RATE);
  expect(log.firstTick.knockout ?? Infinity).toBeLessThan(start + 45 * TICK_RATE);
  expect(log.counts.knockout ?? 0).toBeGreaterThanOrEqual(3);
  expect(log.counts.spawn ?? 0).toBeGreaterThanOrEqual(1);
  // The population recovers: every NPC cleared away is followed by a fresh one in time.
  for (const t of log.despawns) {
    if (t + NPC_REPLACE_TICKS >= state.tick) continue;
    expect(log.spawns.some((s) => s > t && s <= t + NPC_REPLACE_TICKS)).toBe(true);
  }
  // Most NPCs are up and about most of the time, and coins never run low.
  expect(log.livingNpcSum / log.ticks).toBeGreaterThan(0.6 * SOAK_NPCS);
  expect(log.minCoins).toBeGreaterThanOrEqual(state.spawner.coinTarget / 2);
}

function count(logs: SoakLog[], type: GameEventType): number {
  return logs.reduce((n, log) => n + (log.counts[type] ?? 0), 0);
}

describe('soak: a seeded random human', () => {
  it.each<[WorldId, number]>([
    ['nature', 12],
    ['underwater', 1],
    ['city', 5],
  ])('%s, seed %i: invariants every tick, a living world, and the same game twice', (worldId, seed) => {
    const state = newSoakGame(seed, worldId);
    const log = soak(state, 'random', seed, SOAK_TICKS, { check: true });
    expect(log.ticks).toBe(SOAK_TICKS);
    expectLivingWorld(log, state);

    const again = newSoakGame(seed, worldId);
    soak(again, 'random', seed, SOAK_TICKS, { check: false });
    expect(serialize(again)).toBe(serialize(state));
  });

  it.each<[WorldId, number]>([
    ['nature', 66],
    ['city', 77],
  ])(
    '%s, seed %i: with every weapon and the teleport: shots hit, rockets burst, she switches and jumps; ' +
      'a game saved with shots in flight plays on exactly like the original',
    (worldId, seed) => {
      const state = newSoakGame(seed, worldId);
      const p1 = state.characters[0];
      if (p1 === undefined) throw new Error('no p1');
      p1.inventory = [...WEAPON_IDS];
      p1.hasTeleport = true;
      const first = soak(state, 'random', seed, SOAK_TICKS, {
        check: true,
        until: (s, log) => log.ticks >= 20 * TICK_RATE && s.projectiles.length > 0,
      });
      expect(state.projectiles.length).toBeGreaterThan(0);

      const restored = deserialize(serialize(state));
      const intents: IntentMap[] = [];
      const second = soak(state, 'random', seed + 1, 25 * TICK_RATE, {
        check: true,
        record: (now) => intents.push(now),
      });
      for (const now of intents) step(restored, now);
      expect(serialize(restored)).toBe(serialize(state));
      expect(restored).toStrictEqual(state);

      const logs = [first, second];
      expect(count(logs, 'projectileHit')).toBeGreaterThanOrEqual(5);
      expect(count(logs, 'explosion')).toBeGreaterThanOrEqual(1);
      expect(count(logs, 'equip')).toBeGreaterThanOrEqual(5);
      expect(count(logs, 'teleport')).toBeGreaterThanOrEqual(1);
      expect(count(logs, 'knockout')).toBeGreaterThanOrEqual(2);
    },
  );
});

describe('soak: a bot that plays to win', () => {
  // Seeds where both happen within the minute (city 3 stopped doing so when pickups began
  // keeping clear of spawn points: its layout changed).
  it.each<[WorldId, number]>([
    ['nature', 2],
    ['underwater', 2],
    ['city', 5],
  ])('%s, seed %i: picks up a weapon lying around and buys in the shop within a minute', (worldId, seed) => {
    const state = newSoakGame(seed, worldId);
    const log = soak(state, 'bot', seed, SOAK_TICKS, {
      check: true,
      until: (_s, l) => l.weaponPickups > 0 && l.purchases.length > 0,
    });
    expect(log.weaponPickups).toBeGreaterThan(0);
    expect(log.purchases.length).toBeGreaterThan(0);
    const p1 = state.characters[0];
    expect(p1?.inventory.length).toBeGreaterThanOrEqual(3);
  });
});

describe('soak: the human driven by the AI, late in a game', () => {
  it('invariants every tick, a living world, and newcomers mostly better armed', () => {
    const state = newSoakGame(8, 'city');
    // The game has been running for eight minutes (only the clock matters for the weapon mix).
    state.tick = 8 * 60 * TICK_RATE;
    const log = soak(state, 'ai', 8, SOAK_TICKS, { check: true });
    expectLivingWorld(log, state);
    const armed = log.spawnedWeapons.filter((w) => w.weaponId !== 'sword');
    expect(armed.length).toBeGreaterThanOrEqual(2);
    expect(armed.length / log.spawnedWeapons.length).toBeGreaterThan(0.4);
    expect(log.counts.projectileHit ?? 0).toBeGreaterThanOrEqual(3);
  });
});
