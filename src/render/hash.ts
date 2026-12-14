/**
 * Deterministic hashing and noise for render-side variety: which tree species stands where,
 * where flowers grow, how a poof spreads. Never Math.random, so the same GameState always
 * draws the same picture (stable screen, reproducible screenshots). Pure functions, unit-tested.
 */

/** Mixes up to three integers into an unsigned 32-bit hash (murmur3-style finaliser). */
export function hashInts(a: number, b: number, c = 0): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** A number in [0, 1) from up to three integers. */
export function hash01(a: number, b: number, c = 0): number {
  return hashInts(a, b, c) / 4294967296;
}

/** A number in [0, 1) for a ground position, stable to 1 cm, varied by `salt`. */
export function hashPos(x: number, z: number, salt: number): number {
  return hash01(Math.round(x * 100), Math.round(z * 100), salt);
}

/** FNV-1a hash of a string (character ids, names). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A small seeded generator (mulberry32) returning numbers in [0, 1). */
export function createRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Smooth value noise in [0, 1], one lattice cell per unit. */
export function valueNoise(x: number, z: number, salt: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = smooth(x - x0);
  const tz = smooth(z - z0);
  const a = hash01(x0, z0, salt);
  const b = hash01(x0 + 1, z0, salt);
  const c = hash01(x0, z0 + 1, salt);
  const d = hash01(x0 + 1, z0 + 1, salt);
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * tz;
}

/** Fractal value noise in [0, 1]: `octaves` layers, each twice as fine and half as strong. */
export function fbm(x: number, z: number, salt: number, octaves = 3): number {
  let sum = 0;
  let weight = 0;
  let amp = 1;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, z * freq, salt + i * 101) * amp;
    weight += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / weight;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** 0 below `edge0`, 1 above `edge1`, smooth in between (like GLSL smoothstep). */
export function smoothstep(edge0: number, edge1: number, v: number): number {
  const t = clamp((v - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
