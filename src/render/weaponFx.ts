/**
 * What each weapon's shots look like: the projectile model, the flash colours at the muzzle
 * and where a shot lands, and whether firing puffs smoke. Keyed by WeaponId, so a new weapon
 * fails typecheck until it has a look here. Melee weapons never fire, but get a plain glowing
 * bolt anyway, so a projectile the sim gives them is never invisible.
 */
import type { WeaponId } from '../sim';

/** 'bolt' glowing bar, 'arrow', 'star' magic star with sparkles, 'pellet' toy-blaster streak, 'rocket'. */
export type ProjectileKind = 'bolt' | 'arrow' | 'star' | 'pellet' | 'rocket';

export type WeaponFx = {
  projectile: ProjectileKind;
  /** Muzzle flash colours (the first is the glow). */
  muzzle: readonly number[];
  /** Colours of the pop where a shot stops. */
  impact: readonly number[];
  /** Firing puffs smoke backwards. */
  smoke: boolean;
};

export const WEAPON_FX: Record<WeaponId, WeaponFx> = {
  sword: { projectile: 'bolt', muzzle: [0xffffff, 0xffe14a], impact: [0xffffff, 0xffe14a], smoke: false },
  hammer: { projectile: 'bolt', muzzle: [0xffffff, 0xffe14a], impact: [0xffffff, 0xffe14a], smoke: false },
  bow: {
    projectile: 'arrow',
    muzzle: [0xfff6d8, 0xffffff],
    impact: [0xfff3c4, 0xc8894a, 0xffffff],
    smoke: false,
  },
  wand: {
    projectile: 'star',
    muzzle: [0xffe14a, 0xff7fd0, 0xffffff, 0xb98cff],
    impact: [0xffe14a, 0xff7fd0, 0xffffff, 0xb98cff],
    smoke: false,
  },
  rifle: {
    projectile: 'pellet',
    muzzle: [0x7ff3ff, 0xffffff, 0xff7fd0],
    impact: [0x7ff3ff, 0xffffff, 0xff7fd0],
    smoke: false,
  },
  bazooka: {
    projectile: 'rocket',
    muzzle: [0xfff0b0, 0xffd93b, 0xffffff],
    impact: [0xfff0b0, 0xffd93b, 0xffffff],
    smoke: true,
  },
};

/**
 * The k-th of `count` bits of a shot's trail (sparkles or smoke puffs) at `time`: `age` 0..1
 * (0 just left the shot, 1 about to vanish) and how far behind the shot it is, in metres, at
 * most `length`. Bits are evenly spaced in age and drift back as time goes on, so a trail
 * looks continuous without any per-frame state. Pure, unit-tested.
 */
export function trailBit(
  k: number,
  count: number,
  length: number,
  time: number,
  rate: number,
): { age: number; back: number } {
  const n = Math.max(1, count);
  const raw = (Number.isFinite(time) ? time : 0) * rate + k / n;
  const age = raw - Math.floor(raw);
  return { age, back: age * Math.max(0, length) };
}
