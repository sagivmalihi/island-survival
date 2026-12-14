/**
 * The static world: sky gradient and clouds, fog, sun and sky light, the ground (grass,
 * earth paths, sandy shore), the sea and distant islands beyond the playable area, every
 * obstacle (instanced per model) and the non-colliding decoration (instanced per kind).
 *
 * Draw calls stay flat however big the forest is: one per model, not one per tree.
 */
import * as THREE from 'three';
import type { World, WorldId } from '../sim';
import { placeDecor } from './decor';
import type { DecorItem, DecorKind, DecorLayer } from './decor';
import { applyCutout } from './cutout';
import type { CutoutUniforms } from './cutout';
import { createGroundField, WATER_LEVEL } from './ground';
import type { GroundStyle, Rgb } from './ground';
import { createRandom, hash01 } from './hash';
import { MODEL_FRAMES, obstacleLook, obstacleTransform } from './obstacleLooks';
import type { InstanceTransform, ObstacleLookId } from './obstacleLooks';
import { gradientPart, ico, jitter, merge, part, sphere } from './geometry';
import { DECOR_MODELS, OBSTACLE_MODELS } from './worldModels';

type Outside = { kind: 'sea'; shallow: number; deep: number } | { kind: 'plain'; color: number };

/** How each world looks. Keyed by WorldId, so a new world fails typecheck until it has a look. */
type WorldLook = {
  sky: { top: number; horizon: number };
  fog: { near: number; far: number };
  hemisphere: { sky: number; ground: number; intensity: number };
  sun: { color: number; intensity: number };
  ground: GroundStyle;
  outside: Outside;
  decor: readonly DecorLayer[];
  clouds: boolean;
  /** Hills on the horizon (islands at sea, dunes, ruins), or null. */
  horizon: { color: number; top: number } | null;
};

function rgb(hex: number): Rgb {
  return [((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255];
}

const layer = (l: Partial<DecorLayer> & Pick<DecorLayer, 'kind' | 'cell' | 'chance'>): DecorLayer => ({
  scale: [0.8, 1.25],
  clearance: 0.3,
  cluster: 0,
  clusterSize: 8,
  onPaths: false,
  onShore: false,
  ...l,
});

const LOOKS: Record<WorldId, WorldLook> = {
  nature: {
    sky: { top: 0x3f9ee8, horizon: 0xcdeeff },
    fog: { near: 38, far: 150 },
    hemisphere: { sky: 0xd8f1ff, ground: 0x5d8a3a, intensity: 1.55 },
    sun: { color: 0xfff0d6, intensity: 2.3 },
    ground: {
      base: rgb(0x6fbf4a),
      baseDark: rgb(0x4f9f3c),
      baseLight: rgb(0x93cf55),
      path: rgb(0xc9a06a),
      pathDark: rgb(0xa97f4f),
      shore: rgb(0xf3dc9b),
      shoreWet: rgb(0xd2b77a),
      pathCount: 4,
      patchAmount: 0.6,
      shade: 0.35,
      island: true,
    },
    outside: { kind: 'sea', shallow: 0x46d3d6, deep: 0x1d6fb5 },
    decor: [
      layer({
        kind: 'grass',
        cell: 1.5,
        chance: 0.6,
        scale: [0.8, 1.4],
        clearance: 0.2,
        cluster: 0.4,
        clusterSize: 6,
      }),
      layer({
        kind: 'flower',
        cell: 1.7,
        chance: 0.32,
        scale: [0.9, 1.4],
        clearance: 0.3,
        cluster: 0.9,
        clusterSize: 7,
      }),
      layer({
        kind: 'mushroom',
        cell: 4,
        chance: 0.18,
        scale: [0.8, 1.6],
        clearance: 0.25,
        cluster: 0.7,
        clusterSize: 9,
      }),
      layer({ kind: 'bush', cell: 6, chance: 0.28, scale: [0.8, 1.4], clearance: 0.5, cluster: 0.3 }),
      layer({
        kind: 'pebble',
        cell: 5,
        chance: 0.22,
        scale: [0.8, 1.8],
        clearance: 0.3,
        onPaths: true,
        onShore: true,
      }),
    ],
    clouds: true,
    horizon: { color: 0x5fae63, top: 0xcdeeff },
  },
  underwater: {
    sky: { top: 0x0f5f8f, horizon: 0x2a95b8 },
    fog: { near: 10, far: 60 },
    hemisphere: { sky: 0xa8ecff, ground: 0x2f6b6b, intensity: 1.7 },
    sun: { color: 0xc8f4ff, intensity: 1.5 },
    ground: {
      base: rgb(0xe0cb8e),
      baseDark: rgb(0xc9b177),
      baseLight: rgb(0xf0dea6),
      path: rgb(0xb89c66),
      pathDark: rgb(0x9f8656),
      shore: null,
      shoreWet: rgb(0xb89c66),
      pathCount: 0,
      patchAmount: 0.5,
      shade: 0.3,
      island: false,
    },
    outside: { kind: 'plain', color: 0xb8a06a },
    decor: [
      layer({ kind: 'seaweed', cell: 2.5, chance: 0.35, scale: [0.8, 1.6], cluster: 0.7 }),
      layer({ kind: 'shell', cell: 4, chance: 0.25, scale: [1, 1.8] }),
      layer({ kind: 'pebble', cell: 5, chance: 0.25, scale: [0.8, 1.8] }),
    ],
    clouds: false,
    horizon: null,
  },
  city: {
    sky: { top: 0x8aa3b8, horizon: 0xd8dcd6 },
    fog: { near: 30, far: 110 },
    hemisphere: { sky: 0xf0f0ea, ground: 0x55524a, intensity: 1.5 },
    sun: { color: 0xfff3e0, intensity: 2 },
    ground: {
      base: rgb(0x8c8b85),
      baseDark: rgb(0x77766f),
      baseLight: rgb(0x9c9a92),
      path: rgb(0x55575c),
      pathDark: rgb(0x4a4c50),
      shore: null,
      shoreWet: rgb(0x6d6b65),
      pathCount: 4,
      patchAmount: 0.4,
      shade: 0.25,
      island: false,
    },
    outside: { kind: 'plain', color: 0x6d6a60 },
    decor: [
      layer({ kind: 'weed', cell: 2.2, chance: 0.35, cluster: 0.6, clusterSize: 6 }),
      layer({ kind: 'rubble', cell: 4, chance: 0.3, scale: [0.8, 1.8], onPaths: true }),
    ],
    clouds: true,
    horizon: null,
  },
};

export type WorldView = {
  readonly group: THREE.Group;
  readonly sun: THREE.DirectionalLight;
  /** Direction from the scene toward the sun (unit length). */
  readonly toSun: THREE.Vector3;
  /** Per frame: keeps the sky around the camera and moves the clouds. */
  update(camera: THREE.Camera, time: number): void;
  /** Numbers for the gallery and tests. */
  stats(): { obstacles: number; decor: number; instancedMeshes: number };
  dispose(): void;
};

function skyDome(look: WorldLook): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(450, 32, 16);
  const pos = geometry.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const top = new THREE.Color(look.sky.top);
  const horizon = new THREE.Color(look.sky.horizon);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = Math.max(0, pos.getY(i) / 450);
    c.lerpColors(horizon, top, Math.pow(h, 0.55));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  mesh.name = 'sky';
  return mesh;
}

function clouds(seed: number): THREE.Mesh {
  const rand = createRandom(seed);
  const puffs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rand() * 0.5;
    const d = 210 + rand() * 120;
    const cx = Math.sin(a) * d;
    const cz = Math.cos(a) * d;
    const cy = 55 + rand() * 45;
    const size = 9 + rand() * 8;
    const n = 4 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * size * 0.75;
      const r = size * (0.65 + rand() * 0.45) * (k === Math.floor(n / 2) ? 1.25 : 1);
      puffs.push(
        part(sphere(1, 10, 7), 0xffffff, {
          at: [cx + Math.cos(a) * off, cy + rand() * size * 0.3, cz - Math.sin(a) * off],
          scale: [r, r * 0.62, r],
        }),
      );
    }
  }
  const mesh = new THREE.Mesh(
    merge(puffs),
    new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xa9b6c6, fog: false }),
  );
  mesh.name = 'clouds';
  mesh.frustumCulled = false;
  return mesh;
}

function horizonHills(world: World, look: NonNullable<WorldLook['horizon']>, seed: number): THREE.Mesh {
  const rand = createRandom(seed + 77);
  const cx = (world.bounds.minX + world.bounds.maxX) / 2;
  const cz = (world.bounds.minZ + world.bounds.maxZ) / 2;
  const hills: THREE.BufferGeometry[] = [];
  // Hazy colours, pre-mixed toward the horizon (the hills are drawn without fog).
  const haze = (hex: number, k: number): number =>
    new THREE.Color(hex).lerp(new THREE.Color(look.top), k).getHex();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rand() * 0.6;
    const d = 230 + rand() * 120;
    const r = 25 + rand() * 30;
    const h = 10 + rand() * 18;
    const k = 0.45 + (d - 230) / 400;
    hills.push(
      gradientPart(
        jitter(ico(1, 1), 0.12, i * 13 + 1),
        haze(0xd9c58e, k),
        haze(look.color, k),
        -0.1 * h,
        0.7 * h,
        {
          at: [cx + Math.sin(a) * d, -h * 0.25, cz + Math.cos(a) * d],
          scale: [r, h, r * (0.7 + rand() * 0.5)],
        },
      ),
    );
  }
  const mesh = new THREE.Mesh(merge(hills), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  mesh.name = 'horizon';
  return mesh;
}

function detailTexture(seed: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx !== null) {
    ctx.fillStyle = 'rgb(236,236,236)';
    ctx.fillRect(0, 0, size, size);
    const rand = createRandom(seed);
    // Little strokes, like blades of grass or grains of sand, lighter and darker.
    for (let i = 0; i < 900; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const v = 200 + Math.floor(rand() * 55);
      ctx.strokeStyle = `rgb(${String(v)},${String(v)},${String(v)})`;
      ctx.lineWidth = 1 + rand();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 2, y - 2 - rand() * 3);
      ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Extra ground beyond the bounds, so the island slopes under the water (or the plain goes on). */
const GROUND_MARGIN = 6;
/** Ground vertex spacing in metres; capped so huge worlds stay cheap. */
const GROUND_STEP = 0.7;
const GROUND_MAX_SEGMENTS = 220;

function groundMesh(
  world: World,
  field: ReturnType<typeof createGroundField>,
  texture: THREE.Texture,
): THREE.Mesh {
  const b = world.bounds;
  const width = b.maxX - b.minX + GROUND_MARGIN * 2;
  const depth = b.maxZ - b.minZ + GROUND_MARGIN * 2;
  const segX = Math.min(GROUND_MAX_SEGMENTS, Math.max(8, Math.ceil(width / GROUND_STEP)));
  const segZ = Math.min(GROUND_MAX_SEGMENTS, Math.max(8, Math.ceil(depth / GROUND_STEP)));
  const geometry = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
  const pos = geometry.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, field.heightAt(x, z));
    const [r, g, bl] = field.colorAt(x, z);
    c.setRGB(r, g, bl, THREE.SRGBColorSpace);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 3.5, pos.getZ(i) / 3.5);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, map: texture }));
  mesh.receiveShadow = true;
  mesh.name = 'ground';
  return mesh;
}

function sea(world: World, outside: Extract<Outside, { kind: 'sea' }>): THREE.Group {
  const group = new THREE.Group();
  const b = world.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const size = 1400;
  const geometry = new THREE.PlaneGeometry(size, size, 70, 70);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(cx, WATER_LEVEL, cz);
  const pos = geometry.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const shallow = new THREE.Color(outside.shallow);
  const deep = new THREE.Color(outside.deep);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const dx = Math.max(b.minX - pos.getX(i), 0, pos.getX(i) - b.maxX);
    const dz = Math.max(b.minZ - pos.getZ(i), 0, pos.getZ(i) - b.maxZ);
    c.lerpColors(shallow, deep, Math.min(1, Math.hypot(dx, dz) / 45));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const water = new THREE.Mesh(
    geometry,
    new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x5a7a8a }),
  );
  water.name = 'sea';
  water.receiveShadow = true;
  group.add(water);

  // A band of white foam where the waves meet the beach.
  const rounded = (grow: number): THREE.Path => {
    const p = new THREE.Path();
    const x0 = b.minX - grow;
    const x1 = b.maxX + grow;
    const z0 = b.minZ - grow;
    const z1 = b.maxZ + grow;
    p.moveTo(x0 + grow, z0);
    p.lineTo(x1 - grow, z0);
    p.absarc(x1 - grow, z0 + grow, grow, -Math.PI / 2, 0, false);
    p.lineTo(x1, z1 - grow);
    p.absarc(x1 - grow, z1 - grow, grow, 0, Math.PI / 2, false);
    p.lineTo(x0 + grow, z1);
    p.absarc(x0 + grow, z1 - grow, grow, Math.PI / 2, Math.PI, false);
    p.lineTo(x0, z0 + grow);
    p.absarc(x0 + grow, z0 + grow, grow, Math.PI, Math.PI * 1.5, false);
    return p;
  };
  const shape = new THREE.Shape(rounded(1.1).getPoints(8));
  shape.holes.push(rounded(0.32));
  const foamGeometry = new THREE.ShapeGeometry(shape, 8);
  foamGeometry.rotateX(Math.PI / 2);
  foamGeometry.translate(0, WATER_LEVEL + 0.015, 0);
  const foam = new THREE.Mesh(
    foamGeometry,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  foam.name = 'foam';
  foam.renderOrder = 1;
  group.add(foam);
  return group;
}

function plain(world: World, color: number): THREE.Mesh {
  const b = world.bounds;
  const geometry = new THREE.PlaneGeometry(1400, 1400);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((b.minX + b.maxX) / 2, -0.02, (b.minZ + b.maxZ) / 2);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color }));
  mesh.receiveShadow = true;
  mesh.name = 'outside';
  return mesh;
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpColor = new THREE.Color();

function setInstance(mesh: THREE.InstancedMesh, i: number, t: InstanceTransform, y: number): void {
  tmpQuat.setFromEuler(tmpEuler.set(0, t.yaw, 0));
  tmpMatrix.compose(tmpPos.set(t.x, y, t.z), tmpQuat, tmpScale.set(t.sx, t.sy, t.sz));
  mesh.setMatrixAt(i, tmpMatrix);
}

export function buildWorldView(world: World, cutout: CutoutUniforms): WorldView {
  const look = LOOKS[world.id];
  const group = new THREE.Group();
  group.name = 'world';
  const field = createGroundField(world, look.ground);
  const salt = field.salt;

  const sky = skyDome(look);
  group.add(sky);
  const cloudMesh = look.clouds ? clouds(salt) : null;
  if (cloudMesh !== null) group.add(cloudMesh);
  if (look.horizon !== null) group.add(horizonHills(world, look.horizon, salt));

  group.add(
    new THREE.HemisphereLight(look.hemisphere.sky, look.hemisphere.ground, look.hemisphere.intensity),
  );
  const sun = new THREE.DirectionalLight(look.sun.color, look.sun.intensity);
  const toSun = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();
  group.add(sun, sun.target);

  const texture = detailTexture(salt);
  group.add(groundMesh(world, field, texture));
  if (look.outside.kind === 'sea') group.add(sea(world, look.outside));
  else group.add(plain(world, look.outside.color));

  // Obstacles: one instanced mesh per model.
  const byLook = new Map<ObstacleLookId, InstanceTransform[]>();
  for (const o of world.obstacles) {
    if (![o.x, o.z, o.height].every(Number.isFinite)) continue;
    const id = obstacleLook(o, world.id);
    const list = byLook.get(id) ?? [];
    list.push(obstacleTransform(o, id));
    byLook.set(id, list);
  }
  let instancedMeshes = 0;
  for (const [id, transforms] of byLook) {
    const model = OBSTACLE_MODELS[id];
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: model.flat });
    applyCutout(material, cutout);
    const mesh = new THREE.InstancedMesh(model.build(), material, transforms.length);
    mesh.name = `obstacles:${id}`;
    transforms.forEach((t, i) => {
      setInstance(mesh, i, t, MODEL_FRAMES[id].shape === 'box' ? 0 : -0.05);
      const v = 0.86 + hash01(Math.round(t.x * 100), Math.round(t.z * 100), 5) * 0.24;
      mesh.setColorAt(i, tmpColor.setRGB(v, v, v));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    instancedMeshes++;
  }

  // Decoration: one or two instanced meshes per kind.
  const decor = placeDecor(world, field, look.decor);
  const byKind = new Map<DecorKind, DecorItem[]>();
  for (const item of decor) {
    const list = byKind.get(item.kind) ?? [];
    list.push(item);
    byKind.set(item.kind, list);
  }
  const decorMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const decorFlat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (const [kind, items] of byKind) {
    for (const meshDef of DECOR_MODELS[kind].meshes) {
      const mesh = new THREE.InstancedMesh(
        meshDef.build(),
        kind === 'pebble' || kind === 'rubble' ? decorFlat : decorMaterial,
        items.length,
      );
      mesh.name = `decor:${kind}`;
      items.forEach((item, i) => {
        setInstance(
          mesh,
          i,
          { x: item.x, z: item.z, yaw: item.yaw, sx: item.scale, sy: item.scale, sz: item.scale },
          field.heightAt(item.x, item.z),
        );
        const palette = meshDef.palette;
        if (palette !== null && palette.length > 0) {
          tmpColor.setHex(palette[Math.floor(item.tint * palette.length) % palette.length] ?? 0xffffff);
        } else {
          const v = 0.85 + item.tint * 0.3;
          tmpColor.setRGB(v, v, v);
        }
        mesh.setColorAt(i, tmpColor);
      });
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
      instancedMeshes++;
    }
  }

  return {
    group,
    sun,
    toSun,
    update(camera, time) {
      sky.position.copy(camera.position);
      if (cloudMesh !== null) cloudMesh.rotation.y = time * 0.004;
    },
    stats: () => ({ obstacles: world.obstacles.length, decor: decor.length, instancedMeshes }),
    dispose() {
      // Decor meshes share materials: dispose each once.
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          geometries.add(obj.geometry as THREE.BufferGeometry);
          const m = obj.material as THREE.Material | THREE.Material[];
          for (const mat of Array.isArray(m) ? m : [m]) materials.add(mat);
          if (obj instanceof THREE.InstancedMesh) obj.dispose();
        }
      });
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      texture.dispose();
      sun.dispose();
      group.removeFromParent();
    },
  };
}

/** Fog for a world: same colour as the horizon, so the far ground melts into the sky. */
export function worldFog(id: WorldId): THREE.Fog {
  const look = LOOKS[id];
  return new THREE.Fog(look.sky.horizon, look.fog.near, look.fog.far);
}

export function worldBackground(id: WorldId): THREE.Color {
  return new THREE.Color(LOOKS[id].sky.horizon);
}
