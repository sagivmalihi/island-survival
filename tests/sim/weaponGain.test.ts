/**
 * "Beat someone and you get their weapon", with the real weapon table: the winner gets a copy,
 * equipped at once only if its tier is higher; the loser keeps its weapons; weapons survive a
 * lost life. Also through a shot, and for a weapon lying on the ground.
 */
import { describe, expect, it } from 'vitest';
import { RESPAWN_TICKS, WEAPONS, step } from '../../src/sim';
import type { WeaponId } from '../../src/sim';
import { assertInvariants } from './invariants';
import { IDLE, SWING, duel, eventsOf, run } from './helpers';

/** p1 (holding `winnerWeapon`) knocks out npc1, who holds `weaponId`. Returns that tick's events. */
function knockOutHolderOf(weaponId: WeaponId, winnerWeapon: WeaponId = 'sword') {
  const { state, p1, npc1 } = duel(1.5);
  p1.inventory = winnerWeapon === 'sword' ? ['sword'] : ['sword', winnerWeapon];
  p1.weaponId = winnerWeapon;
  npc1.inventory = weaponId === 'sword' ? ['sword'] : ['sword', weaponId];
  npc1.weaponId = weaponId;
  npc1.hp = 1;
  const events = step(state, { p1: SWING, npc1: IDLE });
  assertInvariants(state);
  return { state, p1, npc1, events };
}

describe('beat someone and you get their weapon', () => {
  it('a better weapon (higher tier) goes into the inventory and is equipped at once', () => {
    expect(WEAPONS.bow.tier).toBeGreaterThan(WEAPONS.sword.tier);
    const { p1, events } = knockOutHolderOf('bow');
    expect(p1.inventory).toEqual(['sword', 'bow']);
    expect(p1.weaponId).toBe('bow');
    expect(eventsOf(events, 'weaponGained')).toEqual([
      { type: 'weaponGained', characterId: 'p1', weaponId: 'bow', equipped: true },
    ]);
  });

  it('a worse weapon goes into the inventory, and the winner keeps the better one in hand', () => {
    const { p1, events } = knockOutHolderOf('hammer', 'rifle');
    expect(p1.inventory).toEqual(['sword', 'rifle', 'hammer']);
    expect(p1.weaponId).toBe('rifle');
    expect(eventsOf(events, 'weaponGained')).toEqual([
      { type: 'weaponGained', characterId: 'p1', weaponId: 'hammer', equipped: false },
    ]);
  });

  it('a weapon the winner already owns changes nothing', () => {
    const { p1, events } = knockOutHolderOf('sword', 'hammer');
    expect(p1.inventory).toEqual(['sword', 'hammer']);
    expect(p1.weaponId).toBe('hammer');
    expect(eventsOf(events, 'weaponGained')).toEqual([]);
  });

  it('the one who was knocked out keeps its weapons (the winner gets a copy)', () => {
    const { npc1 } = knockOutHolderOf('wand');
    expect(npc1.inventory).toEqual(['sword', 'wand']);
    expect(npc1.weaponId).toBe('wand');
  });

  it('the event order of a knock-out: hit, knockout, coin, weaponGained, gameOver', () => {
    const { events } = knockOutHolderOf('bazooka');
    expect(events.map((e) => e.type)).toEqual([
      'attack',
      'hit',
      'knockout',
      'coin',
      'weaponGained',
      'gameOver',
    ]);
  });

  it('a knock-out with a shot gives the weapon too', () => {
    const { state, p1, npc1 } = duel(6);
    p1.inventory = ['sword', 'rifle'];
    p1.weaponId = 'rifle';
    npc1.inventory = ['sword', 'bazooka'];
    npc1.weaponId = 'bazooka';
    npc1.hp = 1;
    // The bullet covers 6 m in a few ticks.
    const events = [...step(state, { p1: SWING, npc1: IDLE }), ...run(state, 10, { p1: IDLE, npc1: IDLE })];
    expect(eventsOf(events, 'knockout')).toEqual([{ type: 'knockout', attackerId: 'p1', targetId: 'npc1' }]);
    expect(p1.inventory).toEqual(['sword', 'rifle', 'bazooka']);
    expect(p1.weaponId).toBe('bazooka');
  });

  it('weapons are kept across a lost life', () => {
    const { state, p1, npc1 } = duel(1.5);
    p1.inventory = ['sword', 'bow', 'rifle'];
    p1.weaponId = 'rifle';
    p1.hp = 1;
    npc1.weaponId = 'sword';
    step(state, { p1: IDLE, npc1: SWING });
    expect(p1.alive).toBe(false);
    run(state, RESPAWN_TICKS, { p1: IDLE, npc1: IDLE });
    expect(p1.alive).toBe(true);
    expect(p1.inventory).toEqual(['sword', 'bow', 'rifle']);
    expect(p1.weaponId).toBe('rifle');
  });
});
