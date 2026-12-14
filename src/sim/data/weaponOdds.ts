/**
 * How often each weapon turns up: in the hands of a computer character when it appears, and
 * lying on the ground. Better weapons are rarer, and computer characters carry them more as a
 * game goes on, so a game gets harder slowly, never all at once (src/sim/arming.ts).
 */
import type { WeaponId } from './weapons';

export type WeaponOdds = {
  /**
   * Weight among the weapons better than the sword that a computer character may appear
   * with. 0: never.
   */
  npcWeight: number;
  /**
   * Game minute from which it has its full `npcWeight`. Its weight grows to that from 0 over
   * the NPC_WEAPON_RAMP_MINUTES before, so better weapons fade in one by one.
   */
  npcFullAtMinute: number;
  /** Weight among the weapons that lie on the ground. 0: never. */
  pickupWeight: number;
};

/** Every character has a sword, so nobody finds one or appears with "a better" one. */
export const WEAPON_ODDS: Record<WeaponId, WeaponOdds> = {
  sword: { npcWeight: 0, npcFullAtMinute: 0, pickupWeight: 0 },
  // From the start: the hammer, and some bows.
  hammer: { npcWeight: 6, npcFullAtMinute: 0, pickupWeight: 6 },
  bow: { npcWeight: 5, npcFullAtMinute: 1, pickupWeight: 5 },
  // Then wands from minute 1, rifles from minute 3, bazookas from minute 5 (and rare).
  wand: { npcWeight: 3, npcFullAtMinute: 3, pickupWeight: 3 },
  rifle: { npcWeight: 2, npcFullAtMinute: 5, pickupWeight: 2 },
  bazooka: { npcWeight: 1, npcFullAtMinute: 7, pickupWeight: 1 },
};

/**
 * Share of computer characters that appear with something better than a sword: 15% at the
 * start, 6 points more every minute, at most 60% (from minute 7.5 on).
 */
export const NPC_ARMED_SHARE_START = 0.15;
export const NPC_ARMED_SHARE_PER_MINUTE = 0.06;
export const NPC_ARMED_SHARE_MAX = 0.6;

/** A weapon's weight grows from 0 to its full npcWeight over this many minutes before npcFullAtMinute. */
export const NPC_WEAPON_RAMP_MINUTES = 2;
