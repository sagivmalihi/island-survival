import { describe, expect, it } from 'vitest';
import { OUTFITS, OUTFIT_IDS, WEAPONS, WEAPON_IDS, WORLDS, WORLD_IDS } from '../../src/sim';
import { random, randomInt, seedRng } from '../../src/sim/rng';

describe('data tables', () => {
  it('weapons have sane numbers', () => {
    expect(WEAPON_IDS).toContain('sword');
    for (const id of WEAPON_IDS) {
      const w = WEAPONS[id];
      expect(w.nameHe.length).toBeGreaterThan(0);
      expect(w.cooldownTicks).toBeGreaterThan(0);
      expect(w.attack.damage).toBeGreaterThan(0);
      expect(w.attack.range).toBeGreaterThan(0);
      expect(w.price).toBeGreaterThanOrEqual(0);
    }
  });

  it('outfits include people and animals, each with a Hebrew name', () => {
    expect(OUTFIT_IDS.length).toBe(Object.keys(OUTFITS).length);
    const kinds = new Set(OUTFIT_IDS.map((id) => OUTFITS[id].kind));
    expect(kinds).toEqual(new Set(['human', 'animal']));
    for (const id of OUTFIT_IDS) expect(OUTFITS[id].nameHe).toMatch(/[֐-׿]/);
  });

  it('has the three worlds from the brief', () => {
    expect([...WORLD_IDS].sort()).toEqual(['city', 'nature', 'underwater']);
    for (const id of WORLD_IDS) expect(WORLDS[id].nameHe).toMatch(/[֐-׿]/);
  });
});

describe('seeded rng', () => {
  it('repeats exactly for the same seed', () => {
    const a = { rng: seedRng(7) };
    const b = { rng: seedRng(7) };
    const seqA = Array.from({ length: 50 }, () => random(a));
    const seqB = Array.from({ length: 50 }, () => random(b));
    expect(seqA).toEqual(seqB);
  });

  it('stays in [0, 1) and spreads out', () => {
    const h = { rng: seedRng(1) };
    const buckets = [0, 0, 0, 0];
    for (let i = 0; i < 4000; i++) {
      const r = random(h);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
      const bucket = randomInt({ rng: seedRng(i) }, 0, 4);
      buckets[bucket] = (buckets[bucket] ?? 0) + 1;
    }
    for (const count of buckets) expect(count).toBeGreaterThan(800);
  });

  it('keeps its state as a plain uint32', () => {
    const h = { rng: seedRng(-5.5) };
    random(h);
    expect(Number.isInteger(h.rng)).toBe(true);
    expect(h.rng).toBeGreaterThanOrEqual(0);
    expect(h.rng).toBeLessThan(2 ** 32);
  });
});
