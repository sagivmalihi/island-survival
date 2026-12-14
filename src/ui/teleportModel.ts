/**
 * The teleport, as the corner map shows it, and what a tap on the map does. Pure, unit-tested
 * in tests/ui/teleportModel.test.ts.
 *
 * - No teleport item: a tap opens the big map just to look.
 * - Item, ready: the corner map glows; a tap opens the big map, and a tap there jumps.
 * - Item, cooling down: a countdown ring on the corner map; a tap does not open the big map.
 */
import type { Character } from '../sim';

export type TeleportStatus =
  | { kind: 'none' }
  | { kind: 'ready' }
  /** `ticks` until it works again. Also used while knocked out (a knocked-out player cannot jump). */
  | { kind: 'cooling'; ticks: number };

export function teleportStatus(player: Character): TeleportStatus {
  if (!player.hasTeleport) return { kind: 'none' };
  if (player.teleportCooldownTicks > 0) return { kind: 'cooling', ticks: player.teleportCooldownTicks };
  if (!player.alive) return { kind: 'cooling', ticks: player.respawnTicks };
  return { kind: 'ready' };
}

/**
 * What tapping the corner map does: open the big map to `look`, open it to `teleport`, or
 * `wait` (the big map stays closed while the teleport recharges).
 */
export type MapTapAction = 'look' | 'teleport' | 'wait';

export function mapTapAction(status: TeleportStatus): MapTapAction {
  switch (status.kind) {
    case 'none':
      return 'look';
    case 'ready':
      return 'teleport';
    case 'cooling':
      return 'wait';
  }
}

/**
 * Remembers how long the current cooldown was when it started, so the ring can show the part
 * still to go (the full length is a sim number the UI does not need to know).
 */
export type CooldownRing = {
  /** Feed the ticks left now; returns the part still to go, 1 (just used) down to 0 (ready). */
  update(ticksLeft: number): number;
};

export function createCooldownRing(): CooldownRing {
  let longest = 0;
  return {
    update(ticksLeft) {
      if (!(ticksLeft > 0)) {
        longest = 0;
        return 0;
      }
      longest = Math.max(longest, ticksLeft);
      return ticksLeft / longest;
    },
  };
}
