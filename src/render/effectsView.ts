/**
 * Draws particle bursts (poofs, stars, sparkles) with one instanced mesh per particle shape,
 * so any number of effects costs three draw calls at most. Bursts are pure data (see
 * particles.ts); this file only places the instances each frame.
 */
import * as THREE from 'three';
import { burstDuration, particleAt } from './particles';
import type { Particle, ParticleShape } from './particles';

/** Most particles of one shape on screen at once; the oldest bursts make room for new ones. */
const CAPACITY = 384;

type Burst = { particles: readonly Particle[]; age: number; duration: number };

export type EffectsView = {
  readonly group: THREE.Group;
  spawn(particles: readonly Particle[]): void;
  update(dt: number, camera: THREE.Camera): void;
  /** Particles alive right now (for tests and stats). */
  liveCount(): number;
  dispose(): void;
};

function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? 1 : 0.45;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 1,
  });
  g.center();
  return g;
}

type Pool = { mesh: THREE.InstancedMesh; used: number };

export function createEffectsView(): EffectsView {
  const group = new THREE.Group();
  group.name = 'effects';

  const make = (geometry: THREE.BufferGeometry, material: THREE.Material): Pool => {
    const mesh = new THREE.InstancedMesh(geometry, material, CAPACITY);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    mesh.renderOrder = 6;
    group.add(mesh);
    return { mesh, used: 0 };
  };

  const pools: Record<ParticleShape, Pool> = {
    puff: make(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9a9aa8, flatShading: true }),
    ),
    star: make(starGeometry(), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x7a6a20 })),
    spark: make(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff })),
  };

  let bursts: Burst[] = [];
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const spinQuat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const yAxis = new THREE.Vector3(0, 1, 0);

  const count = (): number => bursts.reduce((n, b) => n + b.particles.length, 0);

  return {
    group,
    spawn(particles) {
      if (particles.length === 0) return;
      bursts.push({ particles, age: 0, duration: burstDuration(particles) });
      // Keep within capacity: drop the oldest bursts first.
      while (count() > CAPACITY * 2 && bursts.length > 1) bursts.shift();
    },
    update(dt, camera) {
      for (const b of bursts) b.age += dt;
      bursts = bursts.filter((b) => b.age < b.duration);
      for (const shape of Object.keys(pools) as ParticleShape[]) pools[shape].used = 0;
      for (const b of bursts) {
        for (const p of b.particles) {
          const f = particleAt(p, b.age);
          if (f === null || f.scale <= 0.001) continue;
          const pool = pools[p.shape];
          if (pool.used >= CAPACITY) continue;
          if (p.shape === 'star') {
            // Stars face the camera and spin in the screen plane.
            quat.copy(camera.quaternion).multiply(spinQuat.setFromAxisAngle(zAxis, f.rotation));
          } else {
            quat.setFromAxisAngle(yAxis, f.rotation);
          }
          matrix.compose(pos.set(f.x, f.y, f.z), quat, scale.setScalar(f.scale));
          pool.mesh.setMatrixAt(pool.used, matrix);
          pool.mesh.setColorAt(pool.used, color.setHex(p.color));
          pool.used++;
        }
      }
      for (const shape of Object.keys(pools) as ParticleShape[]) {
        const pool = pools[shape];
        pool.mesh.count = pool.used;
        pool.mesh.visible = pool.used > 0;
        if (pool.used > 0) {
          pool.mesh.instanceMatrix.needsUpdate = true;
          if (pool.mesh.instanceColor !== null) pool.mesh.instanceColor.needsUpdate = true;
        }
      }
    },
    liveCount() {
      let n = 0;
      for (const shape of Object.keys(pools) as ParticleShape[]) n += pools[shape].used;
      return n;
    },
    dispose() {
      for (const shape of Object.keys(pools) as ParticleShape[]) {
        const mesh = pools[shape].mesh;
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
      group.removeFromParent();
      bursts = [];
    },
  };
}
