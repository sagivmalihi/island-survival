import { describe, expect, it } from 'vitest';
import { WEAPON_IDS, WEAPONS } from '../../src/sim';
import type { WeaponId } from '../../src/sim';
import { WEAPON_ICONS } from '../../src/ui/art';
import {
  cycleWeapon,
  ownedInTierOrder,
  showWeaponBar,
  weaponForKey,
  weaponSlots,
} from '../../src/ui/weaponModel';

describe('weapon bar', () => {
  it('lists the weapons owned once each, weakest first, whatever order they were won in', () => {
    expect(ownedInTierOrder(['bazooka', 'sword', 'bow', 'bow'])).toEqual(['sword', 'bow', 'bazooka']);
    expect(ownedInTierOrder([...WEAPON_IDS].reverse())).toEqual(
      [...WEAPON_IDS].sort((a, b) => WEAPONS[a].tier - WEAPONS[b].tier),
    );
  });

  it('marks the weapon in hand (from the state), and only that one', () => {
    expect(weaponSlots(['rifle', 'sword', 'wand'], 'wand')).toEqual([
      { id: 'sword', equipped: false },
      { id: 'wand', equipped: true },
      { id: 'rifle', equipped: false },
    ]);
  });

  it('is hidden while only the sword is owned', () => {
    expect(showWeaponBar(['sword'])).toBe(false);
    expect(showWeaponBar([])).toBe(false);
    expect(showWeaponBar(['sword', 'sword'])).toBe(false);
    expect(showWeaponBar(['sword', 'hammer'])).toBe(true);
  });

  it('has an icon for every weapon', () => {
    for (const id of WEAPON_IDS) expect(WEAPON_ICONS[id]).toMatch(/^<svg[^>]*viewBox="0 0 64 64"/);
  });
});

describe('weapon keys (laptop)', () => {
  const all: WeaponId[] = ['sword', 'hammer', 'bow', 'wand', 'rifle', 'bazooka'];

  it('1-6 pick the weapon of that tier, if owned', () => {
    expect(all.map((_, i) => weaponForKey(i + 1, all))).toEqual(all);
    expect(weaponForKey(3, ['sword'])).toBeNull();
    expect(weaponForKey(1, ['sword'])).toBe('sword');
    expect(weaponForKey(0, all)).toBeNull();
    expect(weaponForKey(7, all)).toBeNull();
  });

  it('Q / E step through the owned weapons in tier order, wrapping around', () => {
    const owned: WeaponId[] = ['bazooka', 'sword', 'bow'];
    expect(cycleWeapon(owned, 'sword', 1)).toBe('bow');
    expect(cycleWeapon(owned, 'bow', 1)).toBe('bazooka');
    expect(cycleWeapon(owned, 'bazooka', 1)).toBe('sword');
    expect(cycleWeapon(owned, 'sword', -1)).toBe('bazooka');
    expect(cycleWeapon(owned, 'bow', -1)).toBe('sword');
  });

  it('do nothing with a single weapon', () => {
    expect(cycleWeapon(['sword'], 'sword', 1)).toBeNull();
    expect(cycleWeapon(['sword'], 'sword', -1)).toBeNull();
  });
});
