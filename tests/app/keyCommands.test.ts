import { describe, expect, it } from 'vitest';
import { keyEffect } from '../../src/app/keyCommands';
import { keyAction, keyCommand } from '../../src/input/keyboard';
import type { WeaponId } from '../../src/sim';

describe('command keys', () => {
  it('maps 1-6 (row and keypad), Q, E, M and Escape by physical key', () => {
    for (let n = 1; n <= 6; n++) {
      expect(keyCommand(`Digit${String(n)}`)).toEqual({ kind: 'weapon', slot: n });
      expect(keyCommand(`Numpad${String(n)}`)).toEqual({ kind: 'weapon', slot: n });
    }
    expect(keyCommand('KeyQ')).toEqual({ kind: 'cycleWeapon', step: -1 });
    expect(keyCommand('KeyE')).toEqual({ kind: 'cycleWeapon', step: 1 });
    expect(keyCommand('KeyM')).toEqual({ kind: 'map' });
    expect(keyCommand('Escape')).toEqual({ kind: 'close' });
  });

  it('leaves the movement and attack keys to the stick, and ignores the rest', () => {
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowUp']) {
      expect(keyCommand(code)).toBeNull();
      expect(keyAction(code)).not.toBeNull();
    }
    for (const code of ['Digit7', 'Digit0', 'KeyR', 'm', '1', 'toString', '__proto__', '']) {
      expect(keyCommand(code)).toBeNull();
    }
  });
});

describe('what a command key does in a game', () => {
  const me = (inventory: WeaponId[], weaponId: WeaponId) => ({ inventory, weaponId });

  it('switches to an owned weapon, and not to one in hand or not owned', () => {
    const p = me(['sword', 'bow', 'rifle'], 'sword');
    expect(keyEffect({ kind: 'weapon', slot: 3 }, p, false)).toEqual({ kind: 'equip', weaponId: 'bow' });
    expect(keyEffect({ kind: 'weapon', slot: 5 }, p, false)).toEqual({ kind: 'equip', weaponId: 'rifle' });
    expect(keyEffect({ kind: 'weapon', slot: 1 }, p, false)).toBeNull();
    expect(keyEffect({ kind: 'weapon', slot: 2 }, p, false)).toBeNull();
  });

  it('Q / E cycle through the weapons owned', () => {
    const p = me(['sword', 'bow', 'rifle'], 'bow');
    expect(keyEffect({ kind: 'cycleWeapon', step: 1 }, p, false)).toEqual({
      kind: 'equip',
      weaponId: 'rifle',
    });
    expect(keyEffect({ kind: 'cycleWeapon', step: -1 }, p, false)).toEqual({
      kind: 'equip',
      weaponId: 'sword',
    });
    expect(keyEffect({ kind: 'cycleWeapon', step: 1 }, me(['sword'], 'sword'), false)).toBeNull();
  });

  it('does not switch weapons behind an open shop, map or pause dialog', () => {
    const p = me(['sword', 'bow'], 'sword');
    expect(keyEffect({ kind: 'weapon', slot: 3 }, p, true)).toBeNull();
    expect(keyEffect({ kind: 'cycleWeapon', step: 1 }, p, true)).toBeNull();
  });

  it('M toggles the big map; Escape closes only what is open', () => {
    const p = me(['sword'], 'sword');
    expect(keyEffect({ kind: 'map' }, p, false)).toEqual({ kind: 'toggleMap' });
    expect(keyEffect({ kind: 'map' }, p, true)).toEqual({ kind: 'toggleMap' });
    expect(keyEffect({ kind: 'close' }, p, true)).toEqual({ kind: 'close' });
    expect(keyEffect({ kind: 'close' }, p, false)).toBeNull();
  });
});
