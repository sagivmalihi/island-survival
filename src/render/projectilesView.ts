/**
 * Shots in flight, drawn from state.projectiles between their last two tick positions: an
 * arrow, a spinning magic star with a sparkle trail, a toy-blaster streak, a rocket with a
 * flame and smoke puffs. Each part is one instanced mesh for all shots of that kind, hidden
 * when unused, so shots cost a few draw calls at most. Shots that appear or vanish at any
 * tick just show up or go away.
 */
import * as THREE from 'three';
import type { EntityId, GameState } from '../sim';
import { glowTexture } from './effectsView';
import { box, cone, cyl, merge, part, sphere } from './geometry';
import { WEAPON_FX, trailBit } from './weaponFx';
import type { ProjectileKind } from './weaponFx';

/** Height shots fly at (a character's chest). */
export const PROJECTILE_HEIGHT = 1.0;
const SPARKLES_PER_STAR = 7;
const PUFFS_PER_ROCKET = 8;
const STAR_TRAIL = 1.6;
const SMOKE_TRAIL = 2.4;

export type ProjectilesView = {
  readonly group: THREE.Group;
  captureBeforeTick(state: GameState): void;
  update(state: GameState, alpha: number, time: number, camera: THREE.Camera): void;
  dispose(): void;
};

function arrowGeometry(): THREE.BufferGeometry {
  return merge([
    part(cyl(0.02, 0.02, 0.72, 6), 0xc8894a, { at: [0, 0, -0.05], rot: [Math.PI / 2, 0, 0] }),
    part(cone(0.05, 0.14, 6), 0xd8dde6, { at: [0, 0, 0.36], rot: [Math.PI / 2, 0, 0] }),
    part(box(0.008, 0.1, 0.16), 0xe23a3a, { at: [0, 0.04, -0.34] }),
    part(box(0.1, 0.008, 0.16), 0xffffff, { at: [0, 0, -0.34] }),
  ]);
}

function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? 0.24 : 0.1;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
  g.center();
  return g;
}

function rocketGeometry(): THREE.BufferGeometry {
  const fins: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    fins.push(
      part(box(0.02, 0.14, 0.16), 0xffd23f, {
        at: [Math.sin(a) * 0.1, Math.cos(a) * 0.1, -0.2],
        rot: [0, 0, -a],
      }),
    );
  }
  return merge([
    part(cyl(0.085, 0.085, 0.42, 12), 0xe8343f, { rot: [Math.PI / 2, 0, 0] }),
    part(cyl(0.088, 0.088, 0.06, 12), 0xffffff, { at: [0, 0, 0.06], rot: [Math.PI / 2, 0, 0] }),
    part(cone(0.085, 0.2, 12), 0xffd23f, { at: [0, 0, 0.31], rot: [Math.PI / 2, 0, 0] }),
    ...fins,
  ]);
}

type Kit = {
  mesh: THREE.InstancedMesh;
  used: number;
};

export function createProjectilesView(): ProjectilesView {
  const group = new THREE.Group();
  group.name = 'projectiles';
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const glowMap = keep(glowTexture());
  const additive = (color: number, map: THREE.Texture | null): THREE.MeshBasicMaterial =>
    keep(
      new THREE.MeshBasicMaterial({
        color,
        map,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );

  // Geometry and material of each part; its instanced mesh is made on first use.
  const boltGeo = keep(new THREE.CapsuleGeometry(0.07, 0.5, 3, 8));
  boltGeo.rotateX(Math.PI / 2);
  const streakGeo = keep(new THREE.CapsuleGeometry(0.05, 1, 3, 8));
  streakGeo.rotateX(Math.PI / 2);
  streakGeo.translate(0, 0, -0.55);
  const flameGeo = keep(new THREE.ConeGeometry(0.075, 0.32, 10));
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.38);
  const defs = {
    bolt: { geometry: boltGeo, material: keep(new THREE.MeshBasicMaterial({ color: 0xfff3a6 })) },
    arrow: {
      geometry: keep(arrowGeometry()),
      material: keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x302010 })),
    },
    star: {
      geometry: keep(starGeometry()),
      material: keep(new THREE.MeshBasicMaterial({ color: 0xffe14a })),
    },
    pellet: {
      geometry: keep(sphere(0.1, 10, 8)),
      material: keep(new THREE.MeshBasicMaterial({ color: 0xeaffff })),
    },
    streak: { geometry: streakGeo, material: additive(0x3fd8ff, null) },
    rocket: {
      geometry: keep(rocketGeometry()),
      material: keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x401010 })),
    },
    flame: { geometry: flameGeo, material: keep(new THREE.MeshBasicMaterial({ color: 0xffb52e })) },
    sparkle: {
      geometry: keep(new THREE.OctahedronGeometry(1, 0)),
      material: keep(new THREE.MeshBasicMaterial({ color: 0xffffff })),
    },
    smoke: {
      geometry: keep(new THREE.IcosahedronGeometry(1, 1)),
      material: keep(
        new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8a8a90, flatShading: true }),
      ),
    },
    halo: { geometry: keep(new THREE.PlaneGeometry(1, 1)), material: additive(0xffffff, glowMap) },
  } satisfies Record<string, { geometry: THREE.BufferGeometry; material: THREE.Material }>;
  type PartName = keyof typeof defs;
  const kits = new Map<PartName, Kit>();
  const capacity = new Map<PartName, number>();

  const kit = (name: PartName, needed: number): Kit => {
    const existing = kits.get(name);
    if (existing !== undefined && needed <= (capacity.get(name) ?? 0)) return existing;
    if (existing !== undefined) {
      group.remove(existing.mesh);
      existing.mesh.dispose();
    }
    const size = Math.max(16, Math.ceil(needed * 1.5));
    const mesh = new THREE.InstancedMesh(defs[name].geometry, defs[name].material, size);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = `projectiles:${name}`;
    mesh.renderOrder = name === 'halo' || name === 'streak' ? 7 : 3;
    group.add(mesh);
    const k = { mesh, used: 0 };
    kits.set(name, k);
    capacity.set(name, size);
    return k;
  };

  const previous = new Map<EntityId, { x: number; z: number }>();
  /** Where each shot was first seen: its trail never reaches back past it. */
  const origins = new Map<EntityId, { x: number; z: number }>();

  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const bitPos = new THREE.Vector3();
  const bitScale = new THREE.Vector3();
  const color = new THREE.Color();
  const zAxis = new THREE.Vector3(0, 0, 1);

  const put = (name: PartName, needed: number, m: THREE.Matrix4, hex: number | null = null): void => {
    const k = kit(name, needed);
    k.mesh.setMatrixAt(k.used, m);
    k.mesh.setColorAt(k.used, hex === null ? color.setRGB(1, 1, 1) : color.setHex(hex));
    k.used++;
  };

  return {
    group,
    captureBeforeTick(state) {
      previous.clear();
      for (const p of state.projectiles) previous.set(p.id, { x: p.position.x, z: p.position.z });
    },
    update(state, alpha, time, camera) {
      for (const k of kits.values()) k.used = 0;
      const counts: Record<ProjectileKind, number> = { bolt: 0, arrow: 0, star: 0, pellet: 0, rocket: 0 };
      for (const p of state.projectiles) counts[WEAPON_FX[p.weaponId].projectile]++;
      const shots = state.projectiles.length;
      const live = new Set<EntityId>();

      for (const p of state.projectiles) {
        if (!Number.isFinite(p.position.x) || !Number.isFinite(p.position.z)) continue;
        live.add(p.id);
        const prev = previous.get(p.id);
        const x = prev === undefined ? p.position.x : prev.x + (p.position.x - prev.x) * alpha;
        const z = prev === undefined ? p.position.z : prev.z + (p.position.z - prev.z) * alpha;
        let origin = origins.get(p.id);
        if (origin === undefined) {
          origin = { x: prev?.x ?? x, z: prev?.z ?? z };
          origins.set(p.id, origin);
        }
        const travelled = Math.hypot(x - origin.x, z - origin.z);
        const speed = Math.hypot(p.velocity.x, p.velocity.z);
        const dirX = speed > 1e-6 ? p.velocity.x / speed : 0;
        const dirZ = speed > 1e-6 ? p.velocity.z / speed : 1;
        const yaw = Math.atan2(dirX, dirZ);
        quat.setFromEuler(euler.set(0, yaw, 0));
        pos.set(x, PROJECTILE_HEIGHT, z);
        const phase = (p.id % 17) * 0.37;

        const kind = WEAPON_FX[p.weaponId].projectile;
        switch (kind) {
          case 'bolt':
            put('bolt', counts.bolt, matrix.compose(pos, quat, scale.setScalar(1)));
            put('halo', shots, matrix.compose(pos, camera.quaternion, scale.setScalar(1.1)), 0xffb02e);
            break;
          case 'arrow':
            put('arrow', counts.arrow, matrix.compose(pos, quat, scale.setScalar(1.15)));
            break;
          case 'star': {
            spin.copy(camera.quaternion).multiply(quat.setFromAxisAngle(zAxis, time * 9 + phase));
            // The star always faces the camera, spinning like a pinwheel.
            put('star', counts.star, matrix.compose(pos, spin, scale.setScalar(1)));
            put('halo', shots, matrix.compose(pos, camera.quaternion, scale.setScalar(1.3)), 0xff9fe0);
            const length = Math.min(STAR_TRAIL, travelled);
            for (let i = 0; i < SPARKLES_PER_STAR; i++) {
              const bit = trailBit(i, SPARKLES_PER_STAR, length, time, 2.2);
              const wobble = Math.sin(time * 11 + i * 2.3 + phase) * 0.12 * bit.age;
              const s = 0.07 * (1 - bit.age) + 0.015;
              put(
                'sparkle',
                counts.star * SPARKLES_PER_STAR,
                matrix.compose(
                  bitPos.set(
                    x - dirX * bit.back - dirZ * wobble,
                    PROJECTILE_HEIGHT + wobble,
                    z - dirZ * bit.back + dirX * wobble,
                  ),
                  spin.setFromAxisAngle(zAxis, time * 6 + i),
                  bitScale.setScalar(s),
                ),
                i % 3 === 0 ? 0xff7fd0 : i % 3 === 1 ? 0xffe14a : 0xffffff,
              );
            }
            break;
          }
          case 'pellet':
            put('pellet', counts.pellet, matrix.compose(pos, quat, scale.setScalar(1)));
            put(
              'streak',
              counts.pellet,
              matrix.compose(pos, quat, scale.set(1, 1, Math.min(1.4, Math.max(0.1, travelled)))),
            );
            put('halo', shots, matrix.compose(pos, camera.quaternion, scale.setScalar(0.9)), 0x7ff3ff);
            break;
          case 'rocket': {
            put('rocket', counts.rocket, matrix.compose(pos, quat, scale.setScalar(1.2)));
            const flicker = 0.85 + 0.3 * Math.abs(Math.sin(time * 37 + phase));
            put('flame', counts.rocket, matrix.compose(pos, quat, scale.set(1.2, 1.2, 1.2 * flicker)));
            put('halo', shots, matrix.compose(pos, camera.quaternion, scale.setScalar(0.8)), 0xff9a3a);
            const length = Math.min(SMOKE_TRAIL, travelled);
            for (let i = 0; i < PUFFS_PER_ROCKET; i++) {
              const bit = trailBit(i, PUFFS_PER_ROCKET, length, time, 2.6);
              const s = (0.09 + 0.22 * bit.age) * Math.sin(Math.PI * Math.min(1, bit.age * 1.1 + 0.05));
              const drift = bit.age * 0.25;
              put(
                'smoke',
                counts.rocket * PUFFS_PER_ROCKET,
                matrix.compose(
                  bitPos.set(
                    x - dirX * (bit.back + 0.45),
                    PROJECTILE_HEIGHT + drift,
                    z - dirZ * (bit.back + 0.45),
                  ),
                  spin.identity(),
                  bitScale.setScalar(s),
                ),
                i % 2 === 0 ? 0xffffff : 0xe8e8e8,
              );
            }
            break;
          }
        }
      }
      for (const id of origins.keys()) if (!live.has(id)) origins.delete(id);
      for (const k of kits.values()) {
        k.mesh.count = k.used;
        k.mesh.visible = k.used > 0;
        if (k.used > 0) {
          k.mesh.instanceMatrix.needsUpdate = true;
          if (k.mesh.instanceColor !== null) k.mesh.instanceColor.needsUpdate = true;
        }
      }
    },
    dispose() {
      for (const k of kits.values()) k.mesh.dispose();
      kits.clear();
      for (const d of disposables) d.dispose();
      group.removeFromParent();
    },
  };
}
