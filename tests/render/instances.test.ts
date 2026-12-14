import { describe, expect, it } from 'vitest';
import { selectInstances } from '../../src/render/instances';

const grid = (): { xs: Float32Array; zs: Float32Array; keep: Float32Array } => {
  const xs = new Float32Array(100);
  const zs = new Float32Array(100);
  const keep = new Float32Array(100);
  for (let i = 0; i < 100; i++) {
    xs[i] = (i % 10) * 10 - 45;
    zs[i] = Math.floor(i / 10) * 10 - 45;
    keep[i] = ((i * 37) % 100) / 100;
  }
  return { xs, zs, keep };
};

describe('instance selection', () => {
  it('keeps everything at full density and no draw distance', () => {
    const { xs, zs, keep } = grid();
    const out = new Uint32Array(100);
    expect(selectInstances(xs, zs, keep, 0, 0, Infinity, 1, out)).toBe(100);
    expect(Array.from(out.slice(0, 5))).toEqual([0, 1, 2, 3, 4]);
  });

  it('drops what is beyond the draw distance', () => {
    const { xs, zs, keep } = grid();
    const out = new Uint32Array(100);
    const n = selectInstances(xs, zs, keep, 0, 0, 10, 1, out);
    expect(n).toBe(4);
    for (const i of out.slice(0, n)) expect(Math.hypot(xs[i] ?? 0, zs[i] ?? 0)).toBeLessThanOrEqual(10);
  });

  it('thins by density, and a lower density keeps a subset of a higher one', () => {
    const { xs, zs, keep } = grid();
    const half = new Uint32Array(100);
    const quarter = new Uint32Array(100);
    const nh = selectInstances(xs, zs, keep, 0, 0, Infinity, 0.5, half);
    const nq = selectInstances(xs, zs, keep, 0, 0, Infinity, 0.25, quarter);
    expect(nh).toBe(50);
    expect(nq).toBe(25);
    const kept = new Set(half.slice(0, nh));
    for (const i of quarter.slice(0, nq)) expect(kept.has(i)).toBe(true);
    expect(selectInstances(xs, zs, keep, 0, 0, Infinity, 0, half)).toBe(0);
  });
});
