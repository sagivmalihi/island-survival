/**
 * Draws particle bursts (poofs, stars, sparkles, shock waves, glows) with one instanced mesh
 * per particle shape, so any number of effects costs five draw calls at most. Bursts are pure data (see
 * particles.ts); this file only places the instances each frame.
 */
import * as THREE from 'three';
import { GLOWING_SHAPES, burstDuration, particleAt } from './particles';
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

/** A soft round glow, white in the middle (drawn additively, tinted per particle). */
export function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx !== null) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A soft round bubble: a bright rim and a highlight, transparent in the middle. */
export function bubbleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx !== null) {
    const g = ctx.createRadialGradient(32, 32, 18, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,0.08)');
    g.addColorStop(0.75, 'rgba(230,250,255,0.35)');
    g.addColorStop(0.92, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(22, 21, 7, 4.5, -0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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

  const glowMap = glowTexture();
  const bubbleMap = bubbleTexture();
  const additive = (map: THREE.Texture | null): THREE.MeshBasicMaterial =>
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
  const ringGeometry = new THREE.RingGeometry(0.8, 1, 48);
  ringGeometry.rotateX(-Math.PI / 2);

  const pools: Record<ParticleShape, Pool> = {
    puff: make(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9a9aa8, flatShading: true }),
    ),
    star: make(starGeometry(), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x7a6a20 })),
    spark: make(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff })),
    ring: make(ringGeometry, additive(null)),
    glow: make(new THREE.PlaneGeometry(1, 1), additive(glowMap)),
    bubble: make(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: bubbleMap, transparent: true, depthWrite: false }),
    ),
  };
  for (const shape of GLOWING_SHAPES) pools[shape].mesh.renderOrder = 7;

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
          } else if (p.shape === 'glow' || p.shape === 'bubble') {
            quat.copy(camera.quaternion);
          } else {
            quat.setFromAxisAngle(yAxis, f.rotation);
          }
          matrix.compose(pos.set(f.x, f.y, f.z), quat, scale.setScalar(f.scale));
          pool.mesh.setMatrixAt(pool.used, matrix);
          // Glowing shapes are additive: a darker colour is a fainter glow.
          pool.mesh.setColorAt(pool.used, color.setHex(p.color).multiplyScalar(f.light));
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
      glowMap.dispose();
      bubbleMap.dispose();
      group.removeFromParent();
      bursts = [];
    },
  };
}
