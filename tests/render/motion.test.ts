import { describe, expect, it } from 'vitest';
import {
  HIT_SECONDS,
  POP_SECONDS,
  STRIDE_METRES,
  SWING_SECONDS,
  SWORD_ARM_REST,
  hitPose,
  popInScale,
  smoothing,
  stunWobble,
  swingPose,
  vanishScale,
  walkPhaseStep,
  walkPose,
} from '../../src/render/animation';
import {
  CAMERA_MIN_HEIGHT,
  CAMERA_SNAP_DISTANCE,
  createFollowRig,
  followPlacement,
  snapToLightTexels,
  updateFollowRig,
} from '../../src/render/cameraMath';
import {
  bubbleTrail,
  burstDuration,
  celebrationBurst,
  explosionBurst,
  hitBurst,
  impactBurst,
  muzzleBurst,
  particleAt,
  poofBurst,
  sparkleBurst,
  swirlBurst,
} from '../../src/render/particles';
import type { Particle } from '../../src/render/particles';

describe('sword swing', () => {
  it('starts and ends at rest, and is at rest outside the swing', () => {
    for (const age of [-1, Number.NaN, SWING_SECONDS, 5]) {
      const p = swingPose(age);
      expect(p.armX).toBe(SWORD_ARM_REST);
      expect(p.trail).toBe(0);
    }
    expect(swingPose(0).armX).toBeCloseTo(SWORD_ARM_REST, 6);
    expect(swingPose(SWING_SECONDS - 1e-6).armX).toBeCloseTo(SWORD_ARM_REST, 3);
  });

  it('winds up over the shoulder, then strikes forward with a visible trail', () => {
    const wind = swingPose(SWING_SECONDS * 0.3);
    expect(wind.armX).toBeLessThan(-3);
    let maxTrail = 0;
    for (let i = 0; i <= 100; i++) maxTrail = Math.max(maxTrail, swingPose((i / 100) * SWING_SECONDS).trail);
    expect(maxTrail).toBeGreaterThan(0.9);
  });

  it('moves without jumps', () => {
    let prev = swingPose(0);
    for (let i = 1; i <= 400; i++) {
      const p = swingPose((i / 400) * SWING_SECONDS);
      expect(Math.abs(p.armX - prev.armX)).toBeLessThan(0.15);
      expect(Math.abs(p.armZ - prev.armZ)).toBeLessThan(0.05);
      prev = p;
    }
  });
});

describe('hit, knock-out and respawn', () => {
  it('flashes and squashes, then settles back to normal', () => {
    expect(hitPose(0).flash).toBe(1);
    const mid = hitPose(HIT_SECONDS * 0.3);
    expect(mid.sy).toBeLessThan(1);
    expect(mid.sx).toBeGreaterThan(1);
    expect(hitPose(HIT_SECONDS)).toEqual({ flash: 0, sx: 1, sy: 1, lean: 0 });
  });

  it('vanishes to nothing', () => {
    expect(vanishScale(0)).toEqual({ sxz: 1, sy: 1 });
    expect(vanishScale(10)).toEqual({ sxz: 0, sy: 0 });
  });

  it('pops in from nothing with an overshoot, settling at exactly 1', () => {
    expect(popInScale(0)).toBeCloseTo(0, 9);
    expect(popInScale(-1)).toBe(0);
    let peak = 0;
    for (let i = 0; i <= 100; i++) peak = Math.max(peak, popInScale((i / 100) * POP_SECONDS));
    expect(peak).toBeGreaterThan(1.05);
    expect(peak).toBeLessThan(1.4);
    expect(popInScale(POP_SECONDS)).toBe(1);
    expect(popInScale(POP_SECONDS - 1e-6)).toBeCloseTo(1, 4);
  });
});

describe('stun wobble', () => {
  it('is still when not stunned, and never throws on bad input', () => {
    expect(stunWobble(0, 1.3)).toBe(0);
    expect(stunWobble(-2, 1.3)).toBe(0);
    expect(stunWobble(Number.NaN, 1.3)).toBe(0);
    expect(stunWobble(4, Number.NaN)).toBe(0);
  });

  it('wobbles both ways, gently, and fades as the stun runs out', () => {
    let min = 0;
    let max = 0;
    for (let i = 0; i < 200; i++) {
      const w = stunWobble(6, i / 200);
      min = Math.min(min, w);
      max = Math.max(max, w);
    }
    expect(min).toBeLessThan(-0.1);
    expect(max).toBeGreaterThan(0.1);
    expect(Math.max(-min, max)).toBeLessThanOrEqual(0.2);
    const peak = (ticks: number): number => {
      let m = 0;
      for (let i = 0; i < 200; i++) m = Math.max(m, Math.abs(stunWobble(ticks, i / 200)));
      return m;
    };
    expect(peak(1)).toBeLessThan(peak(6));
  });
});

describe('walk cycle', () => {
  it('stands still at amount 0', () => {
    const p = walkPose(1.3, 0);
    expect(Math.abs(p.legL) + Math.abs(p.legR) + Math.abs(p.armL) + p.bob).toBe(0);
  });

  it('swings the legs opposite to each other, and the arms opposite to the legs', () => {
    for (let i = 0; i < 20; i++) {
      const p = walkPose(i * 0.4, 1);
      expect(p.legL).toBeCloseTo(-p.legR, 9);
      expect(Math.sign(p.armL) * Math.sign(p.legL)).toBeLessThanOrEqual(0);
      expect(p.bob).toBeGreaterThanOrEqual(0);
    }
  });

  it('takes one full cycle per stride, driven by distance walked', () => {
    expect(walkPhaseStep(STRIDE_METRES)).toBeCloseTo(Math.PI * 2, 9);
    expect(walkPhaseStep(0)).toBe(0);
  });

  it('smooths stably for any frame length', () => {
    expect(smoothing(10, 0)).toBe(0);
    expect(smoothing(10, -1)).toBe(0);
    expect(smoothing(10, 1 / 60)).toBeGreaterThan(0);
    expect(smoothing(10, 100)).toBeLessThanOrEqual(1);
    // Two half steps land where one whole step does.
    const half = smoothing(8, 0.05);
    expect(1 - (1 - half) * (1 - half)).toBeCloseTo(smoothing(8, 0.1), 9);
  });
});

describe('follow camera rig', () => {
  it('snaps to the player on the first frame and after a teleport, glides otherwise', () => {
    const rig = createFollowRig(0);
    updateFollowRig(rig, { x: 10, z: -3, facing: 0 }, false, 1 / 60);
    expect([rig.fx, rig.fz]).toEqual([10, -3]);
    updateFollowRig(rig, { x: 11, z: -3, facing: 0 }, true, 1 / 60);
    expect(rig.fx).toBeGreaterThan(10);
    expect(rig.fx).toBeLessThan(11);
    updateFollowRig(rig, { x: 11 + CAMERA_SNAP_DISTANCE * 2, z: 5, facing: 0 }, true, 1 / 60);
    expect([rig.fx, rig.fz]).toEqual([11 + CAMERA_SNAP_DISTANCE * 2, 5]);
  });

  it('ignores a broken pose', () => {
    const rig = createFollowRig(0);
    updateFollowRig(rig, { x: 1, z: 2, facing: 0 }, false, 0.1);
    updateFollowRig(rig, { x: Number.NaN, z: 2, facing: Number.NaN }, true, 0.1);
    expect([rig.fx, rig.fz, rig.yaw]).toEqual([1, 2, 0]);
  });

  it('sits behind and above the player, looking ahead of them', () => {
    const rig = createFollowRig(0);
    updateFollowRig(rig, { x: 0, z: 0, facing: 0 }, false, 0.1);
    const { eye, target } = followPlacement(rig);
    expect(eye.z).toBeLessThan(0);
    expect(target.z).toBeGreaterThan(0);
    expect(eye.y).toBeGreaterThanOrEqual(CAMERA_MIN_HEIGHT);
    expect(followPlacement(rig, -2).eye.y).toBeGreaterThanOrEqual(-2 + CAMERA_MIN_HEIGHT);
  });

  it('snaps the shadow box to whole texels, keeping depth along the light', () => {
    const toLight = { x: -0.45, y: 0.8, z: 0.4 };
    const len = Math.hypot(toLight.x, toLight.y, toLight.z);
    const texel = 0.05;
    for (let i = 0; i < 50; i++) {
      const p = { x: i * 1.37 - 30, y: 0, z: i * -0.91 + 12 };
      const s = snapToLightTexels(p, toLight, texel);
      const moved = Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z);
      expect(moved).toBeLessThanOrEqual(texel * Math.SQRT1_2 + 1e-9);
      const along = (v: typeof p): number => (v.x * toLight.x + v.y * toLight.y + v.z * toLight.z) / len;
      expect(along(s)).toBeCloseTo(along(p), 9);
      const again = snapToLightTexels(s, toLight, texel);
      expect(again.x).toBeCloseTo(s.x, 9);
      expect(again.y).toBeCloseTo(s.y, 9);
      expect(again.z).toBeCloseTo(s.z, 9);
    }
  });
});

describe('particles', () => {
  it('a poof is a big burst of puffs and stars, the same for the same seed', () => {
    const a = poofBurst(1, 1, 1, 42);
    expect(a).toEqual(poofBurst(1, 1, 1, 42));
    expect(a).not.toEqual(poofBurst(1, 1, 1, 43));
    expect(a.filter((p) => p.shape === 'puff').length).toBeGreaterThanOrEqual(10);
    expect(a.filter((p) => p.shape === 'star').length).toBeGreaterThanOrEqual(5);
    expect(burstDuration(a)).toBeGreaterThan(0.5);
    expect(burstDuration(a)).toBeLessThan(3);
  });

  it('is hidden before its delay and after its life, finite in between', () => {
    for (const p of [
      ...poofBurst(0, 1, 0, 1),
      ...hitBurst(0, 1, 0, 2),
      ...sparkleBurst(0, 1, 0, 3, [0xffd700]),
      ...explosionBurst(0, 0, 2.5, 4),
      ...swirlBurst(0, 0, 5, [0xc08cff], 'vanish'),
      ...swirlBurst(0, 0, 6, [0xc08cff], 'appear'),
      ...muzzleBurst(0, 1, 0, 1, 0, 7, [0xffffff], true),
      ...impactBurst(0, 1, 0, 8, [0xffffff], true),
      ...celebrationBurst(0, 1, 0, 9, [0xff5f97]),
      ...bubbleTrail(0, 1.8, 0, 10),
    ]) {
      expect(particleAt(p, p.delay - 0.01)).toBeNull();
      expect(particleAt(p, p.delay + p.life + 1e-9)).toBeNull();
      const f = particleAt(p, p.delay + p.life * 0.5);
      expect(f).not.toBeNull();
      if (f === null) continue;
      for (const v of [f.x, f.y, f.z, f.scale, f.rotation]) expect(Number.isFinite(v)).toBe(true);
      expect(f.scale).toBeGreaterThanOrEqual(0);
      expect(f.scale).toBeLessThanOrEqual(p.size);
    }
  });

  it('starts where the burst is', () => {
    for (const p of poofBurst(4, 2, -6, 9)) {
      const f = particleAt(p, p.delay);
      expect(f?.x).toBeCloseTo(p.x, 9);
      expect(f?.z).toBeCloseTo(p.z, 9);
    }
  });
});

describe('weapon effects', () => {
  /** How far from (x, z) a burst's particles get, over their whole lives. */
  const reach = (burst: readonly Particle[], x: number, z: number): number => {
    let r = 0;
    for (const p of burst) {
      for (let k = 0; k <= 10; k++) {
        const f = particleAt(p, p.delay + (p.life * k) / 10.001);
        if (f !== null && f.scale > 0.01) r = Math.max(r, Math.hypot(f.x - x, f.z - z) + f.scale / 2);
      }
    }
    return r;
  };

  it('sizes an explosion by its splash radius', () => {
    const big = explosionBurst(3, -2, 2.5, 1);
    const small = explosionBurst(3, -2, 1, 1);
    expect(reach(big, 3, -2)).toBeGreaterThan(reach(small, 3, -2) * 1.6);
    // Roughly as wide as the splash: a child sees who was caught in it.
    expect(reach(big, 3, -2)).toBeGreaterThan(2.5 * 0.8);
    expect(reach(big, 3, -2)).toBeLessThan(2.5 * 2);
    expect(big.some((p) => p.shape === 'ring')).toBe(true);
    expect(big.filter((p) => p.shape === 'puff').length).toBeGreaterThanOrEqual(12);
  });

  it('keeps an explosion cartoon: clouds and stars, never fire red', () => {
    for (const p of explosionBurst(0, 0, 2.5, 3)) {
      const r = (p.color >> 16) & 255;
      const g = (p.color >> 8) & 255;
      // Light and warm at most: no deep red or orange-red flames.
      expect(r + g).toBeGreaterThan(380);
    }
  });

  it('copes with a broken radius', () => {
    for (const radius of [Number.NaN, -3, 0, Infinity]) {
      const burst = explosionBurst(0, 0, radius, 1);
      expect(burst.length).toBeGreaterThan(0);
      for (const p of burst) expect(Number.isFinite(p.size)).toBe(true);
    }
  });

  it('swirls in at the start of a teleport and out at its end', () => {
    const vanish = swirlBurst(0, 0, 1, [0xc08cff], 'vanish');
    const appear = swirlBurst(0, 0, 1, [0xc08cff], 'appear');
    expect(appear.some((p) => p.shape === 'ring')).toBe(true);
    for (const p of [...vanish, ...appear]) {
      if (p.shape === 'spark') expect(p.orbit).toBeDefined();
    }
    // Vanishing sparks rise, appearing ones come down.
    const rising = (burst: readonly Particle[]): boolean =>
      burst.filter((p) => p.shape === 'spark').every((p) => p.vy > 0);
    expect(rising(vanish)).toBe(true);
    expect(rising(appear)).toBe(false);
  });

  it('flashes at the muzzle along the aim, smoke only when asked', () => {
    const shot = muzzleBurst(0, 1, 0, 0, 1, 1, [0xffffff], false);
    const rocket = muzzleBurst(0, 1, 0, 0, 1, 1, [0xffffff], true);
    expect(rocket.length).toBeGreaterThan(shot.length);
    const sparks = shot.filter((p) => p.shape === 'spark');
    expect(sparks.length).toBeGreaterThan(0);
    for (const p of sparks) expect(p.vz).toBeGreaterThan(0);
  });

  it('makes bubbles rise', () => {
    for (const p of bubbleTrail(0, 1.8, 0, 2)) {
      const start = particleAt(p, p.delay + 0.01);
      const later = particleAt(p, p.delay + p.life * 0.9);
      expect(later?.y ?? 0).toBeGreaterThan(start?.y ?? 0);
    }
  });
});
