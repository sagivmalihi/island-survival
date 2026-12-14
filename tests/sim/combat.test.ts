import { describe, expect, it } from 'vitest';
import {
  CHARACTER_RADIUS,
  HIT_STUN_TICKS,
  KNOCKBACK_DISTANCE,
  MAX_HP,
  SPAWN_PROTECTION_TICKS,
  WEAPONS,
  step,
} from '../../src/sim';
import { IDLE, SWING, character, duel, emptyGame, eventsOf, move, place, run } from './helpers';

const SWORD = WEAPONS.sword;
const DAMAGE = SWORD.attack.damage;
const REACH = SWORD.attack.range + CHARACTER_RADIUS;
const HALF_ARC = SWORD.attack.arc / 2;

describe('attack button and cooldown', () => {
  it('fires once, then waits for the weapon cooldown while attack is held', () => {
    const state = emptyGame();
    const p = character(state, 'p1');
    const events = run(state, SWORD.cooldownTicks * 3, { p1: move(0, 0, true) });
    const attacks = eventsOf(events, 'attack');
    expect(attacks).toHaveLength(3);
    expect(attacks[0]).toEqual({ type: 'attack', characterId: 'p1', weaponId: 'sword' });
    expect(p.cooldownTicks).toBeGreaterThan(0);
  });

  it('does nothing without the attack flag', () => {
    const state = emptyGame();
    const events = run(state, 60, { p1: move(1, 0) });
    expect(eventsOf(events, 'attack')).toHaveLength(0);
  });

  it('a swing during the cooldown neither fires nor hits; the next one after it does', () => {
    const { state, npc1 } = duel(1.5);
    expect(eventsOf(step(state, { p1: SWING, npc1: IDLE }), 'hit')).toHaveLength(1);
    for (let t = 1; t < SWORD.cooldownTicks; t++) {
      // Keep the target right in front, whatever the knock-back did.
      place(state, 'npc1', 0, 1.5, Math.PI);
      const events = step(state, { p1: SWING, npc1: IDLE });
      expect(events.filter((e) => e.type === 'attack' || e.type === 'hit')).toEqual([]);
    }
    place(state, 'npc1', 0, 1.5, Math.PI);
    expect(eventsOf(step(state, { p1: SWING, npc1: IDLE }), 'hit')).toHaveLength(1);
    expect(npc1.hp).toBe(MAX_HP - 2 * DAMAGE);
  });
});

describe('sword hits', () => {
  it('hits a character straight ahead for the sword damage', () => {
    const { state, p1, npc1 } = duel(1.5);
    const events = step(state, { p1: SWING, npc1: IDLE });
    expect(eventsOf(events, 'attack')).toEqual([{ type: 'attack', characterId: 'p1', weaponId: 'sword' }]);
    expect(eventsOf(events, 'hit')).toEqual([
      { type: 'hit', attackerId: 'p1', targetId: 'npc1', damage: DAMAGE },
    ]);
    expect(npc1.hp).toBe(MAX_HP - DAMAGE);
    expect(p1.hp).toBe(MAX_HP);
  });

  it.each([
    ['just inside the reach', REACH - 1e-6, 1],
    ['just outside the reach', REACH + 1e-3, 0],
  ])('%s: range is measured to the edge of the target', (_label, distance, hits) => {
    const { state } = duel(distance);
    expect(eventsOf(step(state, { p1: SWING, npc1: IDLE }), 'hit')).toHaveLength(hits);
  });

  it.each([
    ['just inside the arc, right', HALF_ARC - 0.01, 1],
    ['just inside the arc, left', -(HALF_ARC - 0.01), 1],
    ['just outside the arc, right', HALF_ARC + 0.01, 0],
    ['just outside the arc, left', -(HALF_ARC + 0.01), 0],
    ['to the side', Math.PI / 2 + 0.2, 0],
    ['behind', Math.PI, 0],
  ])('%s', (_label, angle, hits) => {
    const { state } = duel();
    place(state, 'npc1', Math.sin(angle) * 1.5, Math.cos(angle) * 1.5);
    expect(eventsOf(step(state, { p1: SWING, npc1: IDLE }), 'hit')).toHaveLength(hits);
  });

  it('measures the arc from the facing, wrapping around the circle', () => {
    const { state } = duel();
    // Facing almost -z (yaw just under PI); the target sits just past PI, across the wrap.
    place(state, 'p1', 0, 0, Math.PI - 0.1);
    place(state, 'npc1', Math.sin(Math.PI + 0.1) * 1.5, Math.cos(Math.PI + 0.1) * 1.5);
    expect(eventsOf(step(state, { p1: SWING, npc1: IDLE }), 'hit')).toHaveLength(1);
  });

  it('hits every character inside the cone with one swing', () => {
    const state = emptyGame({ npcCount: 3 });
    place(state, 'p1', 0, 0, 0);
    place(state, 'npc1', -0.6, 1.4);
    place(state, 'npc2', 0.6, 1.4);
    place(state, 'npc3', 0, -1.4);
    const hits = eventsOf(step(state, { p1: SWING, npc1: IDLE, npc2: IDLE, npc3: IDLE }), 'hit');
    expect(hits.map((h) => h.targetId)).toEqual(['npc1', 'npc2']);
  });

  it('counts a target standing exactly on the attacker as hit, and never the attacker itself', () => {
    const { state, p1, npc1 } = duel();
    place(state, 'npc1', 0, 0);
    const hits = eventsOf(step(state, { p1: SWING, npc1: IDLE }), 'hit');
    expect(hits.map((h) => h.targetId)).toEqual(['npc1']);
    expect(p1.hp).toBe(MAX_HP);
    expect(npc1.hp).toBe(MAX_HP - DAMAGE);
  });

  it('two characters swinging at each other in the same tick both land, whatever their order', () => {
    for (const reversed of [false, true]) {
      const { state, p1, npc1 } = duel(1.5);
      if (reversed) state.characters.reverse();
      const hits = eventsOf(step(state, { p1: SWING, npc1: SWING }), 'hit');
      expect(hits).toHaveLength(2);
      expect(p1.hp).toBe(MAX_HP - DAMAGE);
      expect(npc1.hp).toBe(MAX_HP - DAMAGE);
    }
  });

  it('four sword hits knock a character out: a fight lasts a few swings', () => {
    expect(MAX_HP / DAMAGE).toBe(4);
    const { state, npc1 } = duel(1.5);
    let swings = 0;
    while (npc1.alive && swings < 10) {
      place(state, 'npc1', 0, 1.5, Math.PI);
      run(state, SWORD.cooldownTicks, { p1: SWING, npc1: IDLE });
      swings += 1;
    }
    expect(swings).toBe(4);
  });
});

describe('hit-stun and knock-back', () => {
  it('a hit character cannot move or swing for HIT_STUN_TICKS and slides away from the attacker', () => {
    const { state, p1, npc1 } = duel(2);
    // npc1 is hit while walking at p1 (its swing is still cooling down from an earlier one).
    npc1.cooldownTicks = 5;
    const charge = move(0, -1, true);
    step(state, { p1: SWING, npc1: charge });
    expect(npc1.stunTicks).toBe(HIT_STUN_TICKS);
    const hitAt = npc1.position.z;
    const events = run(state, HIT_STUN_TICKS, { p1: IDLE, npc1: charge });
    expect(eventsOf(events, 'attack')).toEqual([]);
    expect(npc1.position.x).toBeCloseTo(0, 9);
    expect(npc1.position.z).toBeCloseTo(hitAt + KNOCKBACK_DISTANCE, 9);
    expect(p1.hp).toBe(MAX_HP);
    expect(npc1.stunTicks).toBe(0);
    expect(npc1.knockback).toEqual({ x: 0, z: 0 });
    // Free again: it walks and swings.
    const after = step(state, { p1: IDLE, npc1: charge });
    expect(eventsOf(after, 'attack')).toHaveLength(1);
    expect(npc1.position.z).toBeLessThan(hitAt + KNOCKBACK_DISTANCE);
  });

  it('the knock-back stops at obstacles', () => {
    const { state, npc1 } = duel(1.5);
    state.world.obstacles = [
      { kind: 'box', x: 0, z: 3, halfWidth: 2, halfDepth: 0.5, height: 1, look: 'rock' },
    ];
    step(state, { p1: SWING, npc1: IDLE });
    run(state, HIT_STUN_TICKS, { p1: IDLE, npc1: IDLE });
    expect(npc1.position.z).toBeCloseTo(3 - 0.5 - CHARACTER_RADIUS, 9);
  });
});

describe('spawn protection', () => {
  it('nothing hurts a protected character', () => {
    const { state, npc1 } = duel(1.5);
    npc1.protectedTicks = SPAWN_PROTECTION_TICKS;
    const events = step(state, { p1: SWING, npc1: IDLE });
    expect(eventsOf(events, 'attack')).toHaveLength(1);
    expect(eventsOf(events, 'hit')).toEqual([]);
    expect(npc1.hp).toBe(MAX_HP);
  });

  it('attacking ends it, so it cannot be used to win a fight', () => {
    const { state, npc1 } = duel(1.5);
    npc1.protectedTicks = SPAWN_PROTECTION_TICKS;
    // npc1 swings at the air (facing away from p1): that alone ends its protection.
    npc1.facing = 0;
    const events = step(state, { p1: IDLE, npc1: SWING });
    expect(eventsOf(events, 'attack')).toHaveLength(1);
    expect(npc1.protectedTicks).toBe(0);
    expect(eventsOf(step(state, { p1: SWING, npc1: IDLE }), 'hit')).toHaveLength(1);
  });

  it('lasts exactly SPAWN_PROTECTION_TICKS ticks, then runs out by itself', () => {
    const { state, p1, npc1 } = duel(1.5);
    npc1.protectedTicks = SPAWN_PROTECTION_TICKS;
    for (let t = 0; t < SPAWN_PROTECTION_TICKS; t++) {
      p1.cooldownTicks = 0;
      expect(eventsOf(step(state, { p1: SWING, npc1: IDLE }), 'hit')).toEqual([]);
    }
    expect(npc1.protectedTicks).toBe(0);
    p1.cooldownTicks = 0;
    expect(eventsOf(step(state, { p1: SWING, npc1: IDLE }), 'hit')).toHaveLength(1);
  });
});
