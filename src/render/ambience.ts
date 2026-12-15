/**
 * Life in the background of a world, none of it touching the game: under the sea, columns
 * of bubbles rising from the sand, little schools of fish swimming in circles and soft beams
 * of light from above; in the abandoned city, leaves drifting on the wind. Every motion is a
 * closed-form function of time (no per-frame state), so the gallery can show any moment.
 * Each kind of thing is one instanced mesh; `setAmount` thins them for cheaper quality levels.
 */
import * as THREE from 'three';
import type { World } from '../sim';
import { installShaderMods, tintMaskMod } from './cutout';
import { bubbleTexture } from './effectsView';
import { cone, merge, part, sphere, tinted } from './geometry';
import { createRandom } from './hash';

export type AmbienceKind = 'sea' | 'wind';

export type Ambience = {
  readonly group: THREE.Group;
  update(time: number, camera: THREE.Camera): void;
  /** 0..1: share of the bubbles, fish and leaves to show. */
  setAmount(amount: number): void;
  dispose(): void;
};

const VENTS = 12;
const BUBBLES_PER_VENT = 9;
const BUBBLE_RISE = 9;
const SCHOOLS = 9;
const FISH_PER_SCHOOL = 6;
const SHAFTS = 9;
const LEAVES = 60;
const LEAF_BOX = 30;

const FISH_COLORS = [0xffa21f, 0xffd23f, 0x3fb8ff, 0xff6b9a, 0x9be06a, 0xb98cff];

function fishGeometry(): THREE.BufferGeometry {
  return merge([
    tinted(part(sphere(1, 10, 8), 0xffffff, { scale: [0.09, 0.16, 0.3] })),
    tinted(
      part(cone(0.14, 0.2, 4), 0xf0f0f0, {
        at: [0, 0, -0.36],
        rot: [-Math.PI / 2, 0, 0],
        scale: [0.25, 1, 1],
      }),
    ),
    tinted(
      part(cone(0.07, 0.14, 4), 0xf0f0f0, { at: [0, 0.16, -0.02], rot: [-0.5, 0, 0], scale: [0.2, 1, 1] }),
    ),
    part(sphere(1, 6, 5), 0xffffff, { at: [0.07, 0.04, 0.17], scale: [0.03, 0.045, 0.045] }),
    part(sphere(1, 6, 5), 0xffffff, { at: [-0.07, 0.04, 0.17], scale: [0.03, 0.045, 0.045] }),
    part(sphere(0.022, 5, 4), 0x1d1d22, { at: [0.09, 0.045, 0.18] }),
    part(sphere(0.022, 5, 4), 0x1d1d22, { at: [-0.09, 0.045, 0.18] }),
    part(sphere(1, 6, 4), 0xffffff, { at: [0, 0, 0.05], scale: [0.092, 0.035, 0.12] }),
  ]);
}

/** A soft vertical beam: bright in the middle, fading at the sides, the top and the bottom. */
function shaftTexture(): THREE.CanvasTexture {
  const w = 32;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx !== null) {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      const along = Math.min(1, v * 4) * Math.min(1, (1 - v) * 1.4);
      for (let x = 0; x < w; x++) {
        const u = (x / (w - 1)) * 2 - 1;
        const across = Math.max(0, 1 - u * u);
        const a = Math.round(255 * across * across * along);
        const i = (y * w + x) * 4;
        img.data[i] = 255;
        img.data[i + 1] = 255;
        img.data[i + 2] = 255;
        img.data[i + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  return new THREE.CanvasTexture(canvas);
}

type Spot = { x: number; z: number; a: number; b: number; c: number };

function spots(world: World, n: number, seed: number): Spot[] {
  const rand = createRandom(seed);
  const b = world.bounds;
  const out: Spot[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      x: b.minX + 4 + rand() * Math.max(0, b.maxX - b.minX - 8),
      z: b.minZ + 4 + rand() * Math.max(0, b.maxZ - b.minZ - 8),
      a: rand(),
      b: rand(),
      c: rand(),
    });
  }
  return out;
}

export function createAmbience(kind: AmbienceKind, world: World, seed: number): Ambience {
  const group = new THREE.Group();
  group.name = `ambience:${kind}`;
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(d: T): T => {
    disposables.push(d);
    return d;
  };
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  let amount = 1;

  const instanced = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    count: number,
    name: string,
  ): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(keep(geometry), keep(material), count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.name = name;
    group.add(mesh);
    disposables.push({
      dispose: () => {
        mesh.dispose();
      },
    });
    return mesh;
  };

  const updaters: ((time: number, camera: THREE.Camera) => void)[] = [];

  switch (kind) {
    case 'sea': {
      // Bubbles rising from vents in the sand, wobbling as they go.
      const vents = spots(world, VENTS, seed + 1);
      const bubbles = instanced(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({
          map: keep(bubbleTexture()),
          transparent: true,
          depthWrite: false,
          fog: true,
        }),
        VENTS * BUBBLES_PER_VENT,
        'ambience:bubbles',
      );
      bubbles.renderOrder = 4;
      updaters.push((time, camera) => {
        const vents_ = Math.max(1, Math.round(VENTS * amount));
        let n = 0;
        for (let v = 0; v < vents_; v++) {
          const s = vents[v];
          if (s === undefined) continue;
          for (let k = 0; k < BUBBLES_PER_VENT; k++) {
            const raw = time * (0.16 + s.a * 0.08) + k / BUBBLES_PER_VENT + s.b;
            const age = raw - Math.floor(raw);
            const wob = Math.sin(time * 3 + k * 1.7 + s.c * 6) * 0.15 * (0.3 + age);
            const size = (0.1 + 0.12 * ((k * 7 + v) % 3) * 0.5) * (0.6 + age * 0.8);
            pos.set(s.x + wob, 0.15 + age * BUBBLE_RISE, s.z + Math.cos(time * 2.3 + k) * 0.12 * age);
            bubbles.setMatrixAt(n++, matrix.compose(pos, camera.quaternion, scale.setScalar(size)));
          }
        }
        bubbles.count = n;
        bubbles.instanceMatrix.needsUpdate = true;
      });

      // Little schools of fish, each swimming round its own loop.
      const schools = spots(world, SCHOOLS, seed + 2);
      const fishMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x203038 });
      installShaderMods(fishMaterial, [tintMaskMod()]);
      const fish = instanced(fishGeometry(), fishMaterial, SCHOOLS * FISH_PER_SCHOOL, 'ambience:fish');
      const color = new THREE.Color();
      for (let i = 0; i < schools.length; i++) {
        color.setHex(FISH_COLORS[i % FISH_COLORS.length] ?? 0xffa21f);
        for (let k = 0; k < FISH_PER_SCHOOL; k++) fish.setColorAt(i * FISH_PER_SCHOOL + k, color);
      }
      if (fish.instanceColor !== null) fish.instanceColor.needsUpdate = true;
      updaters.push((time) => {
        const count = Math.max(1, Math.round(SCHOOLS * amount));
        let n = 0;
        for (let i = 0; i < count; i++) {
          const s = schools[i];
          if (s === undefined) continue;
          const radius = 4 + s.a * 5;
          const dir = s.b < 0.5 ? 1 : -1;
          const speed = (0.18 + s.c * 0.12) * dir;
          const height = 3.2 + s.b * 3;
          for (let k = 0; k < FISH_PER_SCHOOL; k++) {
            const lag = k * 0.07;
            const a = time * speed - lag * dir + s.c * 6;
            const side = ((k % 3) - 1) * 0.35;
            const r = radius + side;
            const x = s.x + Math.sin(a) * r;
            const z = s.z + Math.cos(a) * r;
            const y = height + Math.sin(time * 1.3 + k * 0.9) * 0.25 + (k % 2) * 0.35;
            // Facing along the loop.
            const yaw = a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
            euler.set(0, yaw, Math.sin(time * 9 + k) * 0.12);
            const fishScale = 0.85 + ((k * 5) % 3) * 0.1;
            fish.setMatrixAt(
              n++,
              matrix.compose(pos.set(x, y, z), quat.setFromEuler(euler), scale.setScalar(fishScale)),
            );
          }
        }
        fish.count = n;
        fish.instanceMatrix.needsUpdate = true;
      });

      // Beams of light slanting down from the surface.
      const beams = spots(world, SHAFTS, seed + 3);
      const shafts = instanced(
        new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
        new THREE.MeshBasicMaterial({
          map: keep(shaftTexture()),
          color: 0xbff6ff,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          fog: false,
        }),
        SHAFTS * 2,
        'ambience:light',
      );
      shafts.renderOrder = 3;
      updaters.push((time) => {
        const count = Math.max(1, Math.round(SHAFTS * amount));
        let n = 0;
        for (let i = 0; i < count; i++) {
          const s = beams[i];
          if (s === undefined) continue;
          const width = 2.5 + s.a * 3.5;
          const breathe = 0.75 + 0.25 * Math.sin(time * 0.5 + s.b * 6);
          for (let k = 0; k < 2; k++) {
            euler.set(0.0, s.c * Math.PI + (k * Math.PI) / 2, 0.32, 'YXZ');
            shafts.setMatrixAt(
              n++,
              matrix.compose(
                pos.set(s.x, -0.5, s.z),
                quat.setFromEuler(euler),
                scale.set(width * breathe, 26, 1),
              ),
            );
          }
        }
        euler.set(0, 0, 0, 'XYZ');
        shafts.count = n;
        shafts.instanceMatrix.needsUpdate = true;
      });
      break;
    }
    case 'wind': {
      // Leaves blowing through the streets, always in a box around the camera.
      const leafGeometry = new THREE.CircleGeometry(0.12, 5);
      leafGeometry.scale(0.6, 1, 1);
      const leaves = instanced(
        leafGeometry,
        new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: 0x3a2a10 }),
        LEAVES,
        'ambience:leaves',
      );
      const leafColors = [0xf2a03a, 0xe8c040, 0xd8662a, 0x9ac040, 0xc8843a];
      const rand = createRandom(seed + 4);
      const seeds = Array.from({ length: LEAVES }, () => [rand(), rand(), rand(), rand()] as const);
      const color = new THREE.Color();
      seeds.forEach((_, i) =>
        leaves.setColorAt(i, color.setHex(leafColors[i % leafColors.length] ?? 0xf2a03a)),
      );
      if (leaves.instanceColor !== null) leaves.instanceColor.needsUpdate = true;
      const wrap = (v: number, centre: number): number => {
        const half = LEAF_BOX / 2;
        return centre - half + ((((v - centre + half) % LEAF_BOX) + LEAF_BOX) % LEAF_BOX);
      };
      updaters.push((time, camera) => {
        const count = Math.round(LEAVES * amount);
        const cx = camera.position.x;
        const cz = camera.position.z;
        for (let i = 0; i < count; i++) {
          const [a, b, c, d] = seeds[i] ?? [0, 0, 0, 0];
          const x = wrap(a * LEAF_BOX + time * (1.1 + c * 0.6) + Math.sin(time * 0.7 + d * 6) * 1.5, cx);
          const z = wrap(b * LEAF_BOX + time * (0.4 + d * 0.3), cz);
          const fall = (c * 7 + time * (0.25 + a * 0.15)) % 5;
          const y = 4.6 - fall + Math.sin(time * 2 + a * 9) * 0.25;
          euler.set(time * (1.5 + b * 2) + a * 6, time * (0.8 + c) + d * 6, Math.sin(time * 3 + c * 5));
          leaves.setMatrixAt(
            i,
            matrix.compose(pos.set(x, Math.max(0.05, y), z), quat.setFromEuler(euler), scale.setScalar(1.6)),
          );
        }
        leaves.count = count;
        leaves.visible = count > 0;
        leaves.instanceMatrix.needsUpdate = true;
      });
      break;
    }
  }

  return {
    group,
    update(time, camera) {
      for (const u of updaters) u(time, camera);
    },
    setAmount(k) {
      amount = Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 1;
    },
    dispose() {
      for (const d of disposables) d.dispose();
      group.removeFromParent();
    },
  };
}
