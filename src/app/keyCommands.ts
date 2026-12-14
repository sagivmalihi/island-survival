/**
 * What a laptop command key does in a game, given the player and whether an overlay (pause,
 * shop, big map) is open. Pure, unit-tested in tests/app/keyCommands.test.ts.
 */
import type { Character, WeaponId } from '../sim';
import type { KeyCommand } from '../input';
import { cycleWeapon, weaponForKey } from '../ui';

export type KeyEffect = { kind: 'equip'; weaponId: WeaponId } | { kind: 'toggleMap' } | { kind: 'close' };

export function keyEffect(
  command: KeyCommand,
  player: Pick<Character, 'inventory' | 'weaponId'>,
  overlayOpen: boolean,
): KeyEffect | null {
  switch (command.kind) {
    case 'weapon': {
      if (overlayOpen) return null;
      const weaponId = weaponForKey(command.slot, player.inventory);
      return weaponId === null || weaponId === player.weaponId ? null : { kind: 'equip', weaponId };
    }
    case 'cycleWeapon': {
      if (overlayOpen) return null;
      const weaponId = cycleWeapon(player.inventory, player.weaponId, command.step);
      return weaponId === null ? null : { kind: 'equip', weaponId };
    }
    case 'map':
      return { kind: 'toggleMap' };
    case 'close':
      return overlayOpen ? { kind: 'close' } : null;
  }
}
