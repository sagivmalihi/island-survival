/**
 * Animation curves for characters: walk cycle, idle breathing, an attack per kind of weapon,
 * hit squash, knock-out vanish and respawn pop-in. Pure functions of time (seconds), so a frame can be
 * reproduced exactly (gallery screenshots) and the curves are unit-tested.
 *
 * Arm angles follow three.js: an arm hangs along -y from its shoulder; rotation.x < 0 swings
 * it forward (toward the character's front, +z), rotation.x around -π points it straight up.
 */

/** Seconds a sword swing takes on screen (the sword's cooldown is 0.5 s). */
export const SWING_SECONDS = 0.34;
/** Seconds of the hit flash and squash. */
export const HIT_SECONDS = 0.36;
/** Seconds a knocked-out character takes to shrink away inside its poof. */
export const VANISH_SECONDS = 0.12;
/** Seconds of the respawn pop-in. */
export const POP_SECONDS = 0.45;
/** Metres walked per full walk cycle (two steps). */
export const STRIDE_METRES = 1.5;

/** Resting angle of the sword arm: held forward, blade up. */
export const SWORD_ARM_REST = -0.55;

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

function easeInQuad(t: number): number {
  return t * t;
}

export type SwingPose = {
  /** Sword arm rotation around x (forward/back). */
  armX: number;
  /** Sword arm rotation around z (out to the side / across the body). */
  armZ: number;
  /** Upper body twist around y. */
  twist: number;
  /** 0..1 opacity of the swoosh trail. */
  trail: number;
};

const WIND_END = 0.3;
const STRIKE_END = 0.55;
const WIND_ARM = -3.5;
const STRIKE_ARM = -0.15;

/**
 * Sword swing at `age` seconds after the attack: wind up over the shoulder, a fast diagonal
 * slash forward, then back to rest. Outside the swing it returns the resting pose.
 */
export function swingPose(age: number): SwingPose {
  if (!(age >= 0) || age >= SWING_SECONDS) return { armX: SWORD_ARM_REST, armZ: -0.15, twist: 0, trail: 0 };
  const t = age / SWING_SECONDS;
  if (t < WIND_END) {
    const k = easeOutCubic(t / WIND_END);
    return {
      armX: SWORD_ARM_REST + (WIND_ARM - SWORD_ARM_REST) * k,
      armZ: -0.15 - 0.45 * k,
      twist: -0.35 * k,
      trail: 0,
    };
  }
  if (t < STRIKE_END) {
    const k = easeInQuad((t - WIND_END) / (STRIKE_END - WIND_END));
    return {
      armX: WIND_ARM + (STRIKE_ARM - WIND_ARM) * k,
      armZ: -0.6 + 0.95 * k,
      twist: -0.35 + 0.8 * k,
      trail: Math.sin(clamp01((t - WIND_END) / (STRIKE_END - WIND_END)) * Math.PI * 0.5),
    };
  }
  const k = easeOutCubic((t - STRIKE_END) / (1 - STRIKE_END));
  return {
    armX: STRIKE_ARM + (SWORD_ARM_REST - STRIKE_ARM) * k,
    armZ: 0.35 - 0.5 * k,
    twist: 0.45 * (1 - k),
    trail: 1 - k,
  };
}

/** Arm kick of a shooting weapon (bow, rifle) at `age` seconds after firing. */
export function recoilPose(age: number): { armX: number; push: number } {
  if (!(age >= 0) || age >= SWING_SECONDS) return { armX: -1.45, push: 0 };
  const k = Math.sin((age / SWING_SECONDS) * Math.PI);
  return { armX: -1.45 - 0.5 * k, push: -0.12 * k };
}

/**
 * How a weapon is held and used: 'slash' (sword), 'smash' (hammer, over the head and down),
 * 'zap' (wand, raised then pointed), 'draw' (bow, held out, released and drawn again),
 * 'shoot' (blaster, a quick kick), 'blast' (bazooka on the shoulder, a big push back).
 */
export type AttackStyle = 'slash' | 'smash' | 'zap' | 'draw' | 'shoot' | 'blast';

/** The weapon arm's pose, and what the body does with it. */
export type ArmPose = {
  /** Weapon arm rotation around x (forward/back). */
  armX: number;
  /** Weapon arm rotation around z (out to the side). */
  armZ: number;
  /** Upper body twist around y. */
  twist: number;
  /** 0..1 opacity of the swoosh trail. */
  trail: number;
  /** Weapon arm moved along z (back is negative): recoil. */
  push: number;
  /** Extra upper body lean (back is negative). */
  lean: number;
};

/** Seconds each attack takes on screen. Every one fits inside its weapon's cooldown. */
export const ATTACK_SECONDS: Record<AttackStyle, number> = {
  slash: SWING_SECONDS,
  smash: 0.6,
  zap: 0.3,
  draw: 0.55,
  shoot: 0.24,
  blast: 0.6,
};

/** Arm angles at rest while holding each kind of weapon. */
export const HOLD_POSES: Record<AttackStyle, { armX: number; armZ: number }> = {
  slash: { armX: SWORD_ARM_REST, armZ: -0.15 },
  smash: { armX: SWORD_ARM_REST, armZ: -0.15 },
  zap: { armX: -0.85, armZ: -0.5 },
  draw: { armX: -1.3, armZ: -0.5 },
  shoot: { armX: -1.2, armZ: -0.5 },
  blast: { armX: -1.5, armZ: -0.05 },
};

/**
 * How much of the walk cycle's arm swing a held weapon follows: swords swing along, aimed
 * weapons stay pointed ahead.
 */
export const WALK_ARM_SWING: Record<AttackStyle, number> = {
  slash: 1,
  smash: 1,
  zap: 1,
  draw: 0.15,
  shoot: 0.15,
  blast: 0.08,
};

/** [t 0..1, armX, armZ, twist, trail, push, lean]: a key pose of an attack. */
type Key = readonly [number, number, number, number, number, number, number];

function rest(style: AttackStyle): Key {
  const h = HOLD_POSES[style];
  return [0, h.armX, h.armZ, 0, 0, 0, 0];
}

function at(
  t: number,
  base: Key,
  d: Partial<Record<'armX' | 'armZ' | 'twist' | 'trail' | 'push' | 'lean', number>>,
): Key {
  return [
    t,
    base[1] + (d.armX ?? 0),
    base[2] + (d.armZ ?? 0),
    d.twist ?? 0,
    d.trail ?? 0,
    d.push ?? 0,
    d.lean ?? 0,
  ];
}

const SMASH = rest('smash');
const ZAP = rest('zap');
const DRAW = rest('draw');
const SHOOT = rest('shoot');
const BLAST = rest('blast');

/** Key poses per style (slash has its own curve, swingPose). Each starts and ends at rest. */
const KEYS: Record<Exclude<AttackStyle, 'slash'>, readonly Key[]> = {
  // Up over the head, a pause at the top, then a heavy blow down in front, a bounce.
  smash: [
    SMASH,
    at(0.35, SMASH, { armX: -2.75, armZ: 0.05, twist: -0.2, lean: -0.12 }),
    at(0.45, SMASH, { armX: -2.9, armZ: 0.05, twist: -0.22, lean: -0.14 }),
    at(0.62, SMASH, { armX: 0.95, armZ: 0.12, twist: 0.25, trail: 1, lean: 0.3 }),
    at(0.75, SMASH, { armX: 0.7, armZ: 0.1, twist: 0.2, trail: 0.4, lean: 0.25 }),
    at(1, SMASH, {}),
  ],
  // Raised over the shoulder, then pointed hard at the target.
  zap: [
    ZAP,
    at(0.3, ZAP, { armX: -1.1, twist: -0.15 }),
    at(0.55, ZAP, { armX: 0.45, twist: 0.2, lean: 0.06 }),
    at(1, ZAP, {}),
  ],
  // The arrow flies: the bow jumps, then the arm draws the next arrow and settles.
  draw: [
    DRAW,
    at(0.12, DRAW, { armX: -0.25, push: 0.06, twist: 0.08 }),
    at(0.45, DRAW, { armX: 0.05, push: -0.1, twist: -0.12 }),
    at(1, DRAW, {}),
  ],
  shoot: [SHOOT, at(0.25, SHOOT, { armX: -0.35, push: -0.09, lean: -0.04 }), at(1, SHOOT, {})],
  // A big push back through the shoulder and the whole body.
  blast: [BLAST, at(0.15, BLAST, { armX: -0.2, push: -0.22, twist: 0.12, lean: -0.22 }), at(1, BLAST, {})],
};

function smooth01(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * The weapon arm at `age` seconds after an attack of `style`; at rest (HOLD_POSES) outside the
 * attack. Smooth between key poses, so nothing jumps.
 */
export function attackPose(style: AttackStyle, age: number): ArmPose {
  if (style === 'slash') {
    const s = swingPose(age);
    return { armX: s.armX, armZ: s.armZ, twist: s.twist, trail: s.trail, push: 0, lean: 0 };
  }
  const keys = KEYS[style];
  const duration = ATTACK_SECONDS[style];
  const t = !(age >= 0) || age >= duration ? 1 : age / duration;
  let a = keys[0] ?? rest(style);
  let b = a;
  for (const k of keys) {
    b = k;
    if (k[0] >= t) break;
    a = k;
  }
  const span = b[0] - a[0];
  const k = span > 0 ? smooth01(clamp01((t - a[0]) / span)) : 1;
  const mix = (i: 1 | 2 | 3 | 4 | 5 | 6): number => a[i] + (b[i] - a[i]) * k;
  return { armX: mix(1), armZ: mix(2), twist: mix(3), trail: mix(4), push: mix(5), lean: mix(6) };
}

export type HitPose = { flash: number; sx: number; sy: number; lean: number };

/** Hit reaction: a white flash, a squash and a lean back, all fading out. */
export function hitPose(age: number): HitPose {
  if (!(age >= 0) || age >= HIT_SECONDS) return { flash: 0, sx: 1, sy: 1, lean: 0 };
  const p = age / HIT_SECONDS;
  const squash = Math.sin(p * Math.PI) * (1 - p) * 1.6;
  return {
    flash: (1 - p) * (1 - p),
    sx: 1 + 0.22 * squash,
    sy: 1 - 0.28 * squash,
    lean: -0.4 * squash,
  };
}

/** Ticks of stun over which the wobble dies away. */
const STUN_FADE_TICKS = 6;

/**
 * Dizzy side-to-side wobble (radians of body roll) while stunned after a hit: fast at first,
 * fading as the stun runs out. 0 when not stunned.
 */
export function stunWobble(stunTicks: number, time: number): number {
  if (!(stunTicks > 0) || !Number.isFinite(time)) return 0;
  return Math.sin(time * 38) * 0.16 * Math.min(1, stunTicks / STUN_FADE_TICKS);
}

/** Knock-out vanish: stretches up and shrinks to nothing (hidden in the poof). */
export function vanishScale(age: number): { sxz: number; sy: number } {
  const p = clamp01(age / VANISH_SECONDS);
  return { sxz: 1 - p, sy: (1 - p) * (1 + 0.6 * p) };
}

/** Respawn pop-in: grows from nothing with a springy overshoot, settling at exactly 1. */
export function popInScale(age: number): number {
  if (!(age >= 0)) return 0;
  if (age >= POP_SECONDS) return 1;
  const p = age / POP_SECONDS;
  const c1 = 1.9;
  const c3 = c1 + 1;
  const u = p - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

export type WalkPose = {
  legL: number;
  legR: number;
  armL: number;
  /** Added to the sword arm's own pose. */
  armR: number;
  /** Vertical bob of the whole body, metres. */
  bob: number;
  /** Forward lean of the body. */
  lean: number;
  /** Side-to-side roll of the body. */
  roll: number;
};

/**
 * Walk cycle at `phase` (radians; one full turn is one stride) with `amount` 0..1 (0 =
 * standing, 1 = full speed). Legs swing opposite to each other, arms opposite to legs.
 */
export function walkPose(phase: number, amount: number): WalkPose {
  const a = clamp01(amount);
  const s = Math.sin(phase);
  return {
    legL: s * 0.8 * a,
    legR: -s * 0.8 * a,
    armL: -s * 0.7 * a,
    armR: s * 0.25 * a,
    bob: (1 - Math.cos(phase * 2)) * 0.5 * 0.07 * a,
    lean: 0.1 * a,
    roll: s * 0.05 * a,
  };
}

/** Walk phase advance for `distance` metres walked. */
export function walkPhaseStep(distance: number): number {
  return (distance / STRIDE_METRES) * Math.PI * 2;
}

/** Idle breathing at `time` seconds: a slow chest rise in -1..1. */
export function breath(time: number): number {
  return Math.sin((time * Math.PI * 2) / 2.4);
}

/** Tail wag angle at `time`, faster and wider while walking. */
export function tailWag(time: number, walkAmount: number): number {
  const a = clamp01(walkAmount);
  return Math.sin(time * (3 + 6 * a)) * (0.25 + 0.2 * a);
}

/**
 * Exponential smoothing factor for a rate (per second) over `dt` seconds. Stable for any dt:
 * a long frame (or a gallery jump in time) lands on the target instead of overshooting.
 */
export function smoothing(rate: number, dt: number): number {
  return dt <= 0 ? 0 : 1 - Math.exp(-rate * dt);
}
