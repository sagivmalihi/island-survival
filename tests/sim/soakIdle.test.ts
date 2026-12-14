/**
 * Soak: a human who stands still and never fights back. The world must come to her: she is
 * knocked out, comes back (twice) and is out for good within a bounded time, with every
 * invariant checked after every tick. Balance target: minutes, not seconds.
 * (With Phase 2 weapons, over seeds 1-16 an idle human in the forest was out after 92 to
 * 543 s, median 210 s; these two seeds, 92 s and 98 s, keep the test quick.)
 */
import { describe, expect, it } from 'vitest';
import { RESPAWN_TICKS, START_LIVES, TICK_RATE } from '../../src/sim';
import { newSoakGame, p1Out, soak } from './soak';

/** She must be out for good within this long. */
const LIMIT_TICKS = 10 * 60 * TICK_RATE;

describe('soak: a human who stands still', () => {
  it.each([2, 14])('seed %i: knocked out, back, and out for good within minutes', (seed) => {
    const state = newSoakGame(seed);
    const log = soak(state, 'still', seed, LIMIT_TICKS, { check: true, until: p1Out });

    const types = log.p1.map((e) => e.type);
    expect(types).toEqual(['knockout', 'respawn', 'knockout', 'respawn', 'knockout', 'gameOver']);
    expect(START_LIVES).toBe(3);
    // Each comeback comes exactly RESPAWN_TICKS after its knock-out.
    for (let i = 0; i + 1 < log.p1.length; i++) {
      const e = log.p1[i];
      const next = log.p1[i + 1];
      if (e?.type === 'knockout' && next?.type === 'respawn') expect(next.tick - e.tick).toBe(RESPAWN_TICKS);
    }
    const out = log.p1.at(-1)?.tick ?? Infinity;
    // Not seconds: even doing nothing, losing all three lives takes over a minute.
    expect(out).toBeGreaterThan(60 * TICK_RATE);
    expect(out).toBeLessThan(LIMIT_TICKS);
    expect(state.characters[0]).toMatchObject({ id: 'p1', alive: false, lives: 0 });
  });
});
