import { describe, expect, it } from 'vitest';
import { CHARACTER_RADIUS, MOVE_SPEED, TICK_RATE, step } from '../../src/sim';
import { character, emptyGame, move, run } from './helpers';

describe('movement', () => {
  it('moves a character at MOVE_SPEED along its world-space intent', () => {
    const state = emptyGame();
    const p = character(state, 'p1');
    const start = { ...p.position };
    run(state, TICK_RATE, { p1: move(0, 1) });
    expect(p.position.x).toBeCloseTo(start.x, 9);
    expect(p.position.z).toBeCloseTo(start.z + MOVE_SPEED, 9);
    expect(state.tick).toBe(TICK_RATE);
  });

  it('scales speed with stick magnitude', () => {
    const state = emptyGame();
    const p = character(state, 'p1');
    run(state, TICK_RATE, { p1: move(0.5, 0) });
    expect(p.position.x).toBeCloseTo(MOVE_SPEED * 0.5, 9);
  });

  it('clamps an over-long intent to full speed', () => {
    const state = emptyGame();
    const p = character(state, 'p1');
    run(state, TICK_RATE, { p1: move(30, 40) });
    expect(Math.hypot(p.position.x, p.position.z)).toBeCloseTo(MOVE_SPEED, 9);
  });

  it('ignores NaN and Infinity in intents', () => {
    const state = emptyGame();
    const p = character(state, 'p1');
    run(state, 5, { p1: move(Number.NaN, Number.POSITIVE_INFINITY) });
    expect(p.position).toEqual({ x: 0, z: 0 });
  });

  it('turns to face the direction of movement, and keeps facing when stopped', () => {
    const state = emptyGame();
    const p = character(state, 'p1');
    step(state, { p1: move(1, 0) });
    expect(p.facing).toBeCloseTo(Math.PI / 2, 9);
    step(state, { p1: move(0, -1) });
    expect(Math.abs(p.facing)).toBeCloseTo(Math.PI, 9);
    step(state, { p1: move(0, 0) });
    expect(Math.abs(p.facing)).toBeCloseTo(Math.PI, 9);
  });

  it('stops at the world edge', () => {
    const state = emptyGame();
    const p = character(state, 'p1');
    run(state, 30 * TICK_RATE, { p1: move(1, 0) });
    expect(p.position.x).toBeCloseTo(state.world.bounds.maxX - CHARACTER_RADIUS, 9);
    run(state, 30 * TICK_RATE, { p1: move(0, -1) });
    expect(p.position.z).toBeCloseTo(state.world.bounds.minZ + CHARACTER_RADIUS, 9);
  });

  it('cannot walk through a round obstacle', () => {
    const state = emptyGame();
    state.world.obstacles = [{ kind: 'circle', x: 0, z: 5, radius: 1, height: 3, look: 'tree' }];
    const p = character(state, 'p1');
    run(state, 4 * TICK_RATE, { p1: move(0, 1) });
    expect(p.position.z).toBeCloseTo(5 - 1 - CHARACTER_RADIUS, 6);
  });

  it('cannot walk through a box obstacle, and slides along it', () => {
    const state = emptyGame();
    state.world.obstacles = [
      { kind: 'box', x: 0, z: 5, halfWidth: 3, halfDepth: 1, height: 2, look: 'rock' },
    ];
    const p = character(state, 'p1');
    run(state, 4 * TICK_RATE, { p1: move(0, 1) });
    expect(p.position.z).toBeCloseTo(5 - 1 - CHARACTER_RADIUS, 6);
    // Pushing diagonally into the wall still moves along it.
    const xBefore = p.position.x;
    run(state, TICK_RATE / 2, { p1: move(0.7, 0.7) });
    expect(p.position.x).toBeGreaterThan(xBefore + 1);
    expect(p.position.z).toBeCloseTo(5 - 1 - CHARACTER_RADIUS, 6);
  });
});
