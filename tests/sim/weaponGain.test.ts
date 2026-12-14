/**
 * "Beat someone and you get their weapon", tested against the shape of the weapon table:
 * today only the sword exists, so this file swaps in a table with a worse and a better
 * melee weapon. The rules read weapons only through src/sim/data/weapons.ts, so a new
 * weapon added there behaves like these.
 */
import { describe, expect, it, vi } from 'vitest';
import { step } from '../../src/sim';
import type { WeaponId } from '../../src/sim';
import type * as WeaponsModule from '../../src/sim/data/weapons';
import { assertInvariants } from './invariants';
import { IDLE, SWING, duel, eventsOf } from './helpers';

vi.mock('../../src/sim/data/weapons', async (importOriginal) => {
  const real = await importOriginal<typeof WeaponsModule>();
  const table: Record<string, WeaponsModule.WeaponDef> = {
    ...real.WEAPONS,
    stick: {
      nameHe: 'מקל',
      price: 0,
      tier: 0,
      cooldownTicks: 15,
      attack: { kind: 'melee', damage: 25, range: 1.8, arc: 2 },
    },
    axe: {
      nameHe: 'גרזן',
      price: 40,
      tier: 2,
      cooldownTicks: 15,
      attack: { kind: 'melee', damage: 25, range: 1.8, arc: 2 },
    },
  };
  return {
    ...real,
    WEAPONS: table,
    WEAPON_IDS: Object.keys(table),
    weaponDef: (id: string) => {
      const def = table[id];
      if (def === undefined) throw new Error(`no weapon ${id}`);
      return def;
    },
  };
});

// Ids that exist only in the mocked table above.
const STICK = 'stick' as unknown as WeaponId;
const AXE = 'axe' as unknown as WeaponId;

/** p1 knocks out npc1, who holds `weaponId`. Returns that tick's events. */
function knockOutHolderOf(weaponId: WeaponId, winnerWeapon: WeaponId = 'sword') {
  const { state, p1, npc1 } = duel(1.5);
  p1.inventory = [winnerWeapon];
  p1.weaponId = winnerWeapon;
  npc1.inventory = ['sword', weaponId];
  npc1.weaponId = weaponId;
  npc1.hp = 25;
  const events = step(state, { p1: SWING, npc1: IDLE });
  assertInvariants(state);
  return { state, p1, npc1, events };
}

describe('beat someone and you get their weapon', () => {
  it('a better weapon (higher tier) goes into the inventory and is equipped at once', () => {
    const { p1, events } = knockOutHolderOf(AXE);
    expect(p1.inventory).toEqual(['sword', AXE]);
    expect(p1.weaponId).toBe(AXE);
    expect(eventsOf(events, 'weaponGained')).toEqual([
      { type: 'weaponGained', characterId: 'p1', weaponId: AXE, equipped: true },
    ]);
  });

  it('a worse weapon goes into the inventory, and the winner keeps the better one in hand', () => {
    const { p1, events } = knockOutHolderOf(STICK);
    expect(p1.inventory).toEqual(['sword', STICK]);
    expect(p1.weaponId).toBe('sword');
    expect(eventsOf(events, 'weaponGained')).toEqual([
      { type: 'weaponGained', characterId: 'p1', weaponId: STICK, equipped: false },
    ]);
  });

  it('a weapon the winner already owns changes nothing', () => {
    const { p1, events } = knockOutHolderOf(AXE, AXE);
    expect(p1.inventory).toEqual([AXE]);
    expect(eventsOf(events, 'weaponGained')).toEqual([]);
  });

  it('the one who was knocked out keeps its weapons (the winner gets a copy)', () => {
    const { npc1 } = knockOutHolderOf(AXE);
    expect(npc1.inventory).toEqual(['sword', AXE]);
    expect(npc1.weaponId).toBe(AXE);
  });

  it('the event order of a knock-out: hit, knockout, coin, weaponGained, gameOver', () => {
    const { events } = knockOutHolderOf(AXE);
    expect(events.map((e) => e.type)).toEqual([
      'attack',
      'hit',
      'knockout',
      'coin',
      'weaponGained',
      'gameOver',
    ]);
  });

  it('a weapon lying on the ground is picked up by the same rule', () => {
    const { state, p1 } = duel(5);
    state.pickups = [{ id: state.nextEntityId, kind: 'weapon', position: { x: 0, z: 0.3 }, weaponId: AXE }];
    state.nextEntityId += 1;
    const events = step(state, { p1: IDLE, npc1: IDLE });
    expect(events.map((e) => e.type)).toEqual(['pickup', 'weaponGained']);
    expect(p1.weaponId).toBe(AXE);
    expect(state.pickups).toEqual([]);
  });
});
