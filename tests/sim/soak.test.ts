/**
 * Soak: long games with a seeded random human and with an AI-driven one. Every invariant is
 * checked after every tick; the event stream must show a living world (fights, knock-outs,
 * coins, NPCs replaced); and the games are deterministic, also across a save and restore.
 * The idle human's games are in soakIdle.test.ts (a separate file, so they run in parallel).
 */
import { describe, expect, it } from 'vitest';
import { NPC_REPLACE_TICKS, TICK_RATE, deserialize, serialize, step } from '../../src/sim';
import { SOAK_NPCS, newSoakGame, randomHuman, soak } from './soak';
import type { SoakLog } from './soak';

/** A minute and a half of play per game. */
const SOAK_TICKS = 90 * TICK_RATE;

/** Liveness: what must have happened, and how soon, in any soak game. */
function expectLivingWorld(log: SoakLog, coinTarget: number): void {
  expect(log.ticks).toBe(SOAK_TICKS);
  expect(log.firstTick.pickup ?? Infinity).toBeLessThan(15 * TICK_RATE);
  expect(log.firstTick.hit ?? Infinity).toBeLessThan(30 * TICK_RATE);
  expect(log.firstTick.knockout ?? Infinity).toBeLessThan(60 * TICK_RATE);
  expect(log.counts.knockout ?? 0).toBeGreaterThanOrEqual(3);
  expect(log.counts.spawn ?? 0).toBeGreaterThanOrEqual(1);
  // The population recovers: every NPC cleared away is followed by a fresh one in time.
  for (const t of log.despawns) {
    if (t + NPC_REPLACE_TICKS >= SOAK_TICKS) continue;
    expect(log.spawns.some((s) => s > t && s <= t + NPC_REPLACE_TICKS)).toBe(true);
  }
  // Most NPCs are up and about most of the time, and coins never run low.
  expect(log.livingNpcSum / log.ticks).toBeGreaterThan(0.6 * SOAK_NPCS);
  expect(log.minCoins).toBeGreaterThanOrEqual(coinTarget / 2);
}

describe('soak: a seeded random human', () => {
  it.each([11, 22, 33])('seed %i: invariants every tick, a living world, and the same game twice', (seed) => {
    const state = newSoakGame(seed);
    const log = soak(state, 'random', seed, SOAK_TICKS, { check: true });
    expectLivingWorld(log, state.spawner.coinTarget);

    const again = newSoakGame(seed);
    soak(again, 'random', seed, SOAK_TICKS, { check: false });
    expect(serialize(again)).toBe(serialize(state));
  });

  it('a saved and restored game keeps playing exactly like the original', () => {
    const original = newSoakGame(44);
    const drive = randomHuman(44);
    for (let i = 0; i < SOAK_TICKS / 2; i++) step(original, drive(original));
    const restored = deserialize(serialize(original));
    for (let i = 0; i < SOAK_TICKS / 2; i++) {
      const intents = drive(original);
      step(original, intents);
      step(restored, intents);
    }
    expect(serialize(restored)).toBe(serialize(original));
    expect(restored).toStrictEqual(original);
  });
});

describe('soak: the human driven by the AI', () => {
  it('invariants every tick and a living world', () => {
    const state = newSoakGame(55);
    const log = soak(state, 'ai', 55, SOAK_TICKS, { check: true });
    expectLivingWorld(log, state.spawner.coinTarget);
  });
});
