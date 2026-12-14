import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../../src/sim';
import { character, emptyGame, move, run } from './helpers';

describe('attack (placeholder until combat lands)', () => {
  it('fires once, then waits for the weapon cooldown while attack is held', () => {
    const state = emptyGame();
    const p = character(state, 'p1');
    const cooldown = WEAPONS.sword.cooldownTicks;
    const events = run(state, cooldown * 3, { p1: move(0, 0, true) });
    const attacks = events.filter((e) => e.type === 'attack');
    expect(attacks).toHaveLength(3);
    expect(attacks[0]).toEqual({ type: 'attack', characterId: 'p1', weaponId: 'sword' });
    expect(p.cooldownTicks).toBeGreaterThan(0);
  });

  it('does nothing without the attack flag', () => {
    const state = emptyGame();
    const events = run(state, 60, { p1: move(1, 0) });
    expect(events.filter((e) => e.type === 'attack')).toHaveLength(0);
  });
});
