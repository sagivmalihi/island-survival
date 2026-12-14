import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { OUTFIT_IDS, TICK_DT, WEAPON_IDS, weaponDef } from '../../src/sim';
import { ATTACK_SECONDS, HOLD_POSES, WALK_ARM_SWING, attackPose } from '../../src/render/animation';
import type { AttackStyle } from '../../src/render/animation';
import { OUTFIT_LOOKS, WEAPON_LOOKS, buildWeapon } from '../../src/render/characterModels';
import { BONE_NAMES, buildFigure, weaponMount } from '../../src/render/characterView';
import { WEAPON_FX, trailBit } from '../../src/render/weaponFx';

const STYLES: readonly AttackStyle[] = ['slash', 'smash', 'zap', 'draw', 'shoot', 'blast'];

const triangles = (g: THREE.BufferGeometry | null): number =>
  g === null ? 0 : (g.index?.count ?? g.getAttribute('position').count) / 3;

describe('weapons', () => {
  it('has a model, a way to be used and a shot look for every weapon', () => {
    for (const id of WEAPON_IDS) {
      const look = WEAPON_LOOKS[id];
      expect(STYLES).toContain(look.style);
      const g = buildWeapon(id);
      expect(triangles(g)).toBeGreaterThan(20);
      expect(triangles(g)).toBeLessThan(2500);
      expect(g.hasAttribute('color')).toBe(true);
      // The tip is on (or right at) the model.
      g.computeBoundingBox();
      const bounds = g.boundingBox?.clone().expandByScalar(0.08);
      expect(bounds?.containsPoint(new THREE.Vector3(...look.tip))).toBe(true);
      expect(WEAPON_FX[id].muzzle.length).toBeGreaterThan(0);
      expect(WEAPON_FX[id].impact.length).toBeGreaterThan(0);
    }
  });

  it('swings melee weapons and shoots ranged ones', () => {
    for (const id of WEAPON_IDS) {
      const def = weaponDef(id);
      const style = WEAPON_LOOKS[id].style;
      const ranged = def.attack.kind === 'projectile';
      expect(['draw', 'shoot', 'blast', 'zap'].includes(style)).toBe(ranged);
      // A shot flies as something visible; only melee weapons get the plain bolt.
      expect(WEAPON_FX[id].projectile === 'bolt').toBe(!ranged);
    }
  });

  it('finishes each attack before the weapon can attack again', () => {
    for (const id of WEAPON_IDS) {
      const style = WEAPON_LOOKS[id].style;
      expect(ATTACK_SECONDS[style]).toBeLessThanOrEqual(weaponDef(id).cooldownTicks * TICK_DT + 1e-9);
    }
  });

  it('rests in the hold pose before and after an attack, and moves during it', () => {
    for (const style of STYLES) {
      const hold = HOLD_POSES[style];
      for (const age of [-1, ATTACK_SECONDS[style] + 0.01, Infinity, Number.NaN]) {
        const p = attackPose(style, age);
        expect(p.armX).toBeCloseTo(hold.armX, 6);
        expect(p.armZ).toBeCloseTo(hold.armZ, 6);
        expect(p.trail).toBe(0);
      }
      let moved = 0;
      for (let t = 0; t < ATTACK_SECONDS[style]; t += 0.02) {
        const p = attackPose(style, t);
        for (const v of [p.armX, p.armZ, p.twist, p.trail, p.push, p.lean])
          expect(Number.isFinite(v)).toBe(true);
        moved = Math.max(moved, Math.abs(p.armX - hold.armX) + Math.abs(p.push) + Math.abs(p.lean));
      }
      expect(moved).toBeGreaterThan(0.05);
      expect(WALK_ARM_SWING[style]).toBeGreaterThanOrEqual(0);
    }
  });

  it('holds body-frame weapons exactly as built when the arm is at rest', () => {
    for (const id of WEAPON_IDS) {
      const look = WEAPON_LOOKS[id];
      if (look.frame !== 'body') continue;
      const hold = HOLD_POSES[look.style];
      const arm = new THREE.Quaternion().setFromEuler(new THREE.Euler(hold.armX, 0, hold.armZ));
      const total = arm.multiply(weaponMount(look));
      expect(total.angleTo(new THREE.Quaternion())).toBeCloseTo(0, 6);
    }
  });
});

describe('shot trails', () => {
  it('spreads the bits evenly behind the shot, within its length, and loops', () => {
    const ages: number[] = [];
    for (let k = 0; k < 6; k++) {
      const bit = trailBit(k, 6, 2, 1.37, 2.2);
      expect(bit.age).toBeGreaterThanOrEqual(0);
      expect(bit.age).toBeLessThan(1);
      expect(bit.back).toBeGreaterThanOrEqual(0);
      expect(bit.back).toBeLessThanOrEqual(2);
      ages.push(bit.age);
    }
    ages.sort((a, b) => a - b);
    for (let i = 1; i < ages.length; i++) expect((ages[i] ?? 0) - (ages[i - 1] ?? 0)).toBeCloseTo(1 / 6, 6);
    expect(trailBit(2, 6, 2, 1.37 + 1 / 2.2, 2.2).age).toBeCloseTo(trailBit(2, 6, 2, 1.37, 2.2).age, 6);
  });

  it('copes with bad numbers', () => {
    const bit = trailBit(0, 0, -1, Number.NaN, 2);
    expect(Number.isFinite(bit.age)).toBe(true);
    expect(bit.back).toBe(0);
  });
});

describe('characters', () => {
  it('builds every outfit within its triangle budget', () => {
    for (const id of OUTFIT_IDS) {
      const p = OUTFIT_LOOKS[id].build();
      const total =
        triangles(p.torso) +
        triangles(p.head) +
        triangles(p.armL) +
        triangles(p.armR) +
        triangles(p.legL) +
        triangles(p.legR) +
        triangles(p.tail) +
        triangles(p.wingL) +
        triangles(p.wingR);
      expect(total, id).toBeGreaterThan(1500);
      expect(total, id).toBeLessThan(7000);
      expect(p.top, id).toBeGreaterThan(1.4);
      expect(p.top, id).toBeLessThan(2.6);
    }
  });

  it('skins each outfit with each weapon into one mesh, every vertex on one bone', () => {
    for (const outfit of OUTFIT_IDS) {
      const parts = OUTFIT_LOOKS[outfit].build();
      for (const weapon of WEAPON_IDS) {
        const w = buildWeapon(weapon);
        const g = buildFigure(parts, w, weaponMount(WEAPON_LOOKS[weapon]));
        const n = g.getAttribute('position').count;
        expect(n).toBeGreaterThan(0);
        const index = g.getAttribute('skinIndex');
        const weight = g.getAttribute('skinWeight');
        expect(index.count).toBe(n);
        expect(weight.count).toBe(n);
        for (let i = 0; i < n; i += 97) {
          expect(weight.getX(i)).toBe(1);
          expect(weight.getY(i)).toBe(0);
          expect(index.getX(i)).toBeLessThan(BONE_NAMES.length);
        }
        // The rest pose stands on the ground, about as tall as the outfit says.
        g.computeBoundingBox();
        const box = g.boundingBox;
        expect(box?.min.y ?? -1).toBeGreaterThan(-0.15);
        expect(box?.max.y ?? 0).toBeGreaterThan(parts.top - 0.3);
        g.dispose();
        w.dispose();
      }
    }
  });
});
