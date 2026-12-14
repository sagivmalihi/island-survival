/**
 * Seeded random numbers (mulberry32). The generator's whole state is one uint32 stored in
 * GameState.rng, so saving and restoring the state also restores the random sequence.
 *
 * This is the only randomness allowed in src/sim (Math.random is banned by lint).
 */

/** Anything that carries an RNG state, usually the GameState itself. */
export type RngHolder = { rng: number };

/** Turns any number into a valid starting RNG state. */
export function seedRng(seed: number): number {
  const n = Number.isFinite(seed) ? Math.trunc(seed) : 0;
  // Mix the seed so that nearby seeds (1, 2, 3) start far apart.
  let h = (n ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A float in [0, 1). Advances holder.rng. */
export function random(holder: RngHolder): number {
  const s = (holder.rng + 0x6d2b79f5) >>> 0;
  holder.rng = s;
  let t = Math.imul(s ^ (s >>> 15), s | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A float in [min, max). */
export function randomRange(holder: RngHolder, min: number, max: number): number {
  return min + (max - min) * random(holder);
}

/** An integer in [min, maxExclusive). */
export function randomInt(holder: RngHolder, min: number, maxExclusive: number): number {
  return min + Math.floor(random(holder) * (maxExclusive - min));
}

/** One item of a non-empty list. */
export function randomPick<T>(holder: RngHolder, items: readonly T[]): T {
  const item = items[randomInt(holder, 0, items.length)];
  if (item === undefined) {
    throw new Error('randomPick: empty list');
  }
  return item;
}
