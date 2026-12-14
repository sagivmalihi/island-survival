/**
 * Which weapon a computer character appears with, and which weapon lies on the ground.
 *
 * Better weapons enter the game through opponents: beat one and you get its weapon. Early on
 * nearly everyone has a sword; as the game runs (state.tick, so it is deterministic and the
 * same for everyone) more of them carry something better, and the better weapons unlock one
 * by one. The numbers are in src/sim/data/weaponOdds.ts.
 *
 * createGame and population.ts call armNewcomer() when they make a computer character; no
 * rule here looks at who is who.
 */
import { TICK_RATE } from './constants';
import {
  NPC_ARMED_SHARE_MAX,
  NPC_ARMED_SHARE_PER_MINUTE,
  NPC_ARMED_SHARE_START,
  NPC_WEAPON_RAMP_MINUTES,
  WEAPON_ODDS,
} from './data/weaponOdds';
import { STARTING_WEAPON, WEAPON_IDS } from './data/weapons';
import { random } from './rng';
import type { RngHolder } from './rng';
import type { Character, WeaponId } from './types';

/** Picks one id by weight; null if every weight is 0. Draws one random number. */
function pickWeighted(rng: RngHolder, weights: readonly [WeaponId, number][]): WeaponId | null {
  let total = 0;
  for (const [, w] of weights) total += w;
  const r = random(rng) * total;
  let acc = 0;
  for (const [id, w] of weights) {
    if (w <= 0) continue;
    acc += w;
    if (r < acc) return id;
  }
  // Rounding left r at the very top: the last weapon with any weight.
  for (let i = weights.length - 1; i >= 0; i--) {
    const entry = weights[i];
    if (entry !== undefined && entry[1] > 0) return entry[0];
  }
  return null;
}

/** Share of newcomers that carry something better than a sword at game minute `minute`. */
export function armedShare(minute: number): number {
  return Math.min(NPC_ARMED_SHARE_MAX, NPC_ARMED_SHARE_START + NPC_ARMED_SHARE_PER_MINUTE * minute);
}

/** Weight of each weapon among the better ones at game minute `minute`. */
export function newcomerWeights(minute: number): [WeaponId, number][] {
  return WEAPON_IDS.map((id) => {
    const odds = WEAPON_ODDS[id];
    const ramp = Math.min(1, Math.max(0, 1 - (odds.npcFullAtMinute - minute) / NPC_WEAPON_RAMP_MINUTES));
    return [id, odds.npcWeight * ramp];
  });
}

/** The weapon a computer character appearing at `tick` carries. Draws two random numbers. */
export function newcomerWeapon(rng: RngHolder, tick: number): WeaponId {
  const minute = tick / (60 * TICK_RATE);
  const armed = random(rng) < armedShare(minute);
  const better = pickWeighted(rng, newcomerWeights(minute));
  return armed && better !== null ? better : STARTING_WEAPON;
}

/** Gives a freshly made character the weapon for `tick` (on top of the sword, equipped). */
export function armNewcomer(rng: RngHolder, c: Character, tick: number): void {
  const weaponId = newcomerWeapon(rng, tick);
  if (weaponId === STARTING_WEAPON) return;
  c.inventory = [STARTING_WEAPON, weaponId];
  c.weaponId = weaponId;
}

/** A weapon to lay on the ground: better ones are rarer. Draws one random number. */
export function groundWeapon(rng: RngHolder): WeaponId {
  const weights = WEAPON_IDS.map((id): [WeaponId, number] => [id, WEAPON_ODDS[id].pickupWeight]);
  return pickWeighted(rng, weights) ?? STARTING_WEAPON;
}
