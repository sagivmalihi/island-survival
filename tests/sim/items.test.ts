/**
 * Getting better weapons, besides beating someone (weaponGain.test.ts) and the shop
 * (actions.test.ts): weapons and the teleport lying around the world, and computer
 * characters who appear with better weapons the longer a game runs.
 */
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_RADIUS,
  RESPAWN_TICKS,
  STARTING_WEAPON,
  TELEPORT_PICKUP_TARGET,
  TELEPORT_PICKUP_TOP_UP_TICKS,
  TICK_RATE,
  WEAPONS,
  WEAPON_IDS,
  WEAPON_PICKUP_TARGET,
  WEAPON_PICKUP_TOP_UP_TICKS,
  WORLD_IDS,
  step,
} from '../../src/sim';
import type { GameState, WeaponId, WeaponPickup } from '../../src/sim';
import { armedShare, newcomerWeapon } from '../../src/sim/arming';
import { isFree } from '../../src/sim/collision';
import { seedRng } from '../../src/sim/rng';
import { assertInvariants } from './invariants';
import { IDLE, character, emptyGame, eventsOf, newGame, place, run } from './helpers';

function weaponsLying(state: GameState): WeaponPickup[] {
  return state.pickups.filter((p): p is WeaponPickup => p.kind === 'weapon');
}

function putWeapon(state: GameState, weaponId: WeaponId, x: number, z: number): WeaponPickup {
  const pickup: WeaponPickup = { id: state.nextEntityId, kind: 'weapon', position: { x, z }, weaponId };
  state.nextEntityId += 1;
  state.pickups.push(pickup);
  return pickup;
}

describe('weapons and the teleport lying around', () => {
  it.each(WORLD_IDS)('the %s world starts with a few weapons (never a sword) and the teleport', (worldId) => {
    const state = newGame({ worldId });
    const weapons = weaponsLying(state);
    expect(weapons).toHaveLength(WEAPON_PICKUP_TARGET);
    expect(state.pickups.filter((p) => p.kind === 'teleport')).toHaveLength(TELEPORT_PICKUP_TARGET);
    for (const p of state.pickups) expect(isFree(p.position, CHARACTER_RADIUS, state.world)).toBe(true);
    for (const w of weapons) expect(w.weaponId).not.toBe(STARTING_WEAPON);
  });

  it('better weapons lie around more rarely', () => {
    const counts: Partial<Record<WeaponId, number>> = {};
    for (let seed = 1; seed <= 80; seed++) {
      for (const w of weaponsLying(newGame({ seed, worldId: 'underwater', npcCount: 0 }))) {
        counts[w.weaponId] = (counts[w.weaponId] ?? 0) + 1;
      }
    }
    const n = (id: WeaponId): number => counts[id] ?? 0;
    expect(n('sword')).toBe(0);
    // Every other weapon turns up, the low tiers most and the bazooka least.
    for (const id of WEAPON_IDS.filter((w) => w !== 'sword')) expect(n(id)).toBeGreaterThan(0);
    expect(n('hammer') + n('bow')).toBeGreaterThan(n('wand') + n('rifle'));
    expect(n('wand') + n('rifle')).toBeGreaterThan(n('bazooka'));
    expect(n('bazooka')).toBeLessThan(n('hammer') / 3);
  });

  it('walking over a weapon picks it up: owned, and in hand if it is better', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    putWeapon(state, 'wand', 0, 0.5);
    const events = step(state, { p1: IDLE });
    expect(events.map((e) => e.type)).toEqual(['pickup', 'weaponGained']);
    expect(p1).toMatchObject({ weaponId: 'wand', inventory: ['sword', 'wand'] });
    expect(state.pickups).toEqual([]);
  });

  it('a weapon the character already owns stays on the ground for someone else', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.inventory = ['sword', 'bow'];
    const bow = putWeapon(state, 'bow', 0, 0);
    expect(step(state, { p1: IDLE })).toEqual([]);
    expect(state.pickups).toEqual([bow]);
  });

  it('a weapon taken comes back on the next WEAPON_PICKUP_TOP_UP_TICKS tick, never above the target', () => {
    const state = newGame({ npcCount: 0, seed: 3 });
    place(state, 'p1', state.world.bounds.minX + 1, state.world.bounds.minZ + 1);
    state.pickups = state.pickups.filter((p) => p.kind !== 'weapon');
    const counts: number[] = [];
    for (let t = 0; t < 3 * WEAPON_PICKUP_TOP_UP_TICKS + 1; t++) {
      step(state, { p1: IDLE });
      counts.push(weaponsLying(state).length);
    }
    // counts[t] is after the step that starts at tick t. The top-up runs in the steps that
    // start at a multiple of WEAPON_PICKUP_TOP_UP_TICKS: one weapon each, up to the target.
    expect(counts[WEAPON_PICKUP_TOP_UP_TICKS - 1]).toBe(0);
    expect(counts[WEAPON_PICKUP_TOP_UP_TICKS]).toBe(1);
    expect(counts[2 * WEAPON_PICKUP_TOP_UP_TICKS]).toBe(2);
    expect(counts[3 * WEAPON_PICKUP_TOP_UP_TICKS]).toBe(WEAPON_PICKUP_TARGET);
    expect(Math.max(...counts)).toBe(WEAPON_PICKUP_TARGET);
    assertInvariants(state);
  });

  it('the teleport, once taken, lies around again within TELEPORT_PICKUP_TOP_UP_TICKS', () => {
    const state = newGame({ npcCount: 0, seed: 4 });
    place(state, 'p1', state.world.bounds.minX + 1, state.world.bounds.minZ + 1);
    state.pickups = state.pickups.filter((p) => p.kind !== 'teleport');
    let back = -1;
    for (let t = 0; t <= TELEPORT_PICKUP_TOP_UP_TICKS && back < 0; t++) {
      const tick = state.tick;
      step(state, { p1: IDLE });
      if (state.pickups.some((p) => p.kind === 'teleport')) back = tick;
    }
    expect(back).toBe(TELEPORT_PICKUP_TOP_UP_TICKS);
  });
});

describe('computer characters appear with better weapons as the game goes on', () => {
  it('at the start, most have swords; the others hammers and bows', () => {
    const held: WeaponId[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      for (const c of newGame({ seed, worldId: 'city', npcCount: 6 }).characters) {
        if (c.kind === 'npc') held.push(c.weaponId);
      }
    }
    const armed = held.filter((w) => w !== 'sword');
    expect(armed.length / held.length).toBeGreaterThan(0.07);
    expect(armed.length / held.length).toBeLessThan(0.25);
    expect(new Set(armed)).toEqual(new Set(['hammer', 'bow']));
  });

  it('the share of better weapons and their tiers grow slowly with game time, to at most 60%', () => {
    const rng = { rng: seedRng(99) };
    let lastShare = 0;
    let lastBest = 0;
    for (const minute of [0, 1, 2, 3, 4, 5, 6, 8, 10, 20]) {
      const draws = 3000;
      const held = Array.from({ length: draws }, () => newcomerWeapon(rng, minute * 60 * TICK_RATE));
      const armed = held.filter((w) => w !== 'sword');
      const share = armed.length / draws;
      expect(share).toBeCloseTo(armedShare(minute), 1);
      expect(share).toBeGreaterThan(lastShare - 0.03);
      expect(share).toBeLessThan(0.65);
      const best = Math.max(...held.map((w) => WEAPONS[w].tier));
      expect(best).toBeGreaterThanOrEqual(lastBest);
      // No bazooka in the first five minutes; by minute 8 every weapon turns up.
      if (minute < 5) expect(held).not.toContain('bazooka');
      if (minute >= 8) expect(new Set(held).size).toBe(WEAPON_IDS.length);
      lastShare = share;
      lastBest = best;
    }
  });

  it('a newcomer late in the game carries its better weapon in hand, the sword besides', () => {
    const state = emptyGame({ npcCount: 6 });
    state.tick = 12 * 60 * TICK_RATE;
    place(state, 'p1', -50, -50);
    for (const c of state.characters.filter((x) => x.kind === 'npc')) {
      Object.assign(c, { alive: false, hp: 0, lives: 0, respawnTicks: RESPAWN_TICKS });
    }
    const events = run(state, RESPAWN_TICKS + 6 * 160, { p1: IDLE });
    const spawned = eventsOf(events, 'spawn').map((e) => character(state, e.characterId));
    expect(spawned.length).toBeGreaterThanOrEqual(6);
    const armed = spawned.filter((c) => c.weaponId !== 'sword');
    expect(armed.length).toBeGreaterThanOrEqual(2);
    for (const c of armed) expect(c.inventory).toEqual(['sword', c.weaponId]);
    assertInvariants(state);
  });
});
