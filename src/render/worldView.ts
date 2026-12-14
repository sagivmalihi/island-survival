/**
 * The static world: sky gradient and clouds, fog, sun and sky light, the ground (grass and
 * earth paths, rippled sea-floor sand, asphalt streets and pavements), what lies beyond the
 * playable area (the sea and distant islands, a reef, a ruined skyline), every obstacle
 * (instanced per model), the non-colliding decoration (instanced per kind) and the
 * background life of the world (ambience.ts).
 *
 * Draw calls stay flat however big the forest is: one per model, not one per tree. Cheaper
 * quality levels draw less of it (setDetail): decoration thinned out, nothing beyond the
 * draw distance, which the fog hides.
 */
import * as THREE from 'three';
import type { World, WorldId } from '../sim';
import { createAmbience } from './ambience';
import type { Ambience, AmbienceKind } from './ambience';
import { placeDecor } from './decor';
import type { DecorItem, DecorKind, DecorLayer } from './decor';
import { causticsMod, cutoutMod, installShaderMods, swayMod, tintMaskMod } from './cutout';
import type { CutoutUniforms, ShaderMod, TimeUniform } from './cutout';
import { CLEARING_RADIUS, createGroundField, WATER_LEVEL } from './ground';
import type { GroundStyle, Rgb } from './ground';
import { createRandom, hash01 } from './hash';
import { cullInstances } from './instances';
import type { CulledInstances } from './instances';
import { MODEL_FRAMES, obstacleLook, obstacleTransform } from './obstacleLooks';
import type { InstanceTransform, ObstacleLookId } from './obstacleLooks';
import { box, gradientPart, ico, jitter, merge, part, sphere } from './geometry';
import { BORDER_MODELS, DECOR_MODELS, OBSTACLE_MODELS } from './worldModels';
import type { BorderKind } from './worldModels';

type Outside = { kind: 'sea'; shallow: number; deep: number } | { kind: 'plain'; color: number };

/** The fine pattern on the ground: grass blades, sand ripples, cracked concrete. */
type DetailKind = 'grass' | 'sand' | 'concrete';

/** What stands on the horizon: hills (islands at sea), a reef, a ruined skyline. */
type HorizonKind = 'hills' | 'reef' | 'skyline';

/** How each world looks. Keyed by WorldId, so a new world fails typecheck until it has a look. */
type WorldLook = {
  sky: { top: number; horizon: number };
  fog: { near: number; far: number };
  hemisphere: { sky: number; ground: number; intensity: number };
  sun: { color: number; intensity: number };
  ground: GroundStyle;
  detail: { kind: DetailKind; metres: number };
  outside: Outside;
  /** A ring along the edge of the play area, or null (the sea is the edge). */
  border: BorderKind | null;
  decor: readonly DecorLayer[];
  clouds: boolean;
  /** Shapes on the horizon, coloured `color` and hazed toward `top`, or null. */
  horizon: { kind: HorizonKind; color: number; top: number } | null;
  ambience: AmbienceKind | null;
  /** Painted lines down the middle of the paths (streets). */
  laneLines: boolean;
  /** Sunlight rippling over the ground. */
  caustics: boolean;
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
      pathHalfWidth: 0.85,
      pathWiggle: 1,
      pavement: null,
      patchAmount: 0.6,
      shade: 0.35,
      island: true,
    },
    detail: { kind: 'grass', metres: 3.5 },
    outside: { kind: 'sea', shallow: 0x46d3d6, deep: 0x1d6fb5 },
    border: null,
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
    horizon: { kind: 'hills', color: 0x5fae63, top: 0xcdeeff },
    ambience: null,
    laneLines: false,
    caustics: false,
  },
  // Bright, clear water: sand in sunlight, colourful coral, fog the colour of the sea.
  underwater: {
    sky: { top: 0x0d5d8c, horizon: 0x47b4c8 },
    fog: { near: 14, far: 64 },
    hemisphere: { sky: 0xe0fbff, ground: 0x6aa69a, intensity: 1.9 },
    sun: { color: 0xeafcff, intensity: 1.6 },
    ground: {
      base: rgb(0xeed9a0),
      baseDark: rgb(0xdcc48a),
      baseLight: rgb(0xf8e8b8),
      path: rgb(0xd2bb84),
      pathDark: rgb(0xc4ab72),
      shore: null,
      shoreWet: rgb(0xb89c66),
      pathCount: 0,
      pathHalfWidth: 0.85,
      pathWiggle: 1,
      pavement: null,
      patchAmount: 0.55,
      shade: 0.25,
      island: false,
    },
    detail: { kind: 'sand', metres: 4.5 },
    outside: { kind: 'plain', color: 0xd9c48c },
    border: 'reef',
    decor: [
      layer({ kind: 'seaweed', cell: 2.2, chance: 0.42, scale: [0.9, 1.9], cluster: 0.75, clusterSize: 7 }),
      layer({ kind: 'coralBit', cell: 3.2, chance: 0.3, scale: [0.9, 1.8], cluster: 0.8, clusterSize: 6 }),
      layer({ kind: 'shell', cell: 4, chance: 0.22, scale: [1, 1.8] }),
      layer({ kind: 'starfish', cell: 4.5, chance: 0.22, scale: [1, 1.7] }),
      layer({ kind: 'pebble', cell: 5, chance: 0.25, scale: [0.8, 1.8] }),
    ],
    clouds: false,
    horizon: { kind: 'reef', color: 0x2f7f8f, top: 0x47b4c8 },
    ambience: 'sea',
    laneLines: false,
    caustics: true,
  },
  // Warm afternoon light over quiet streets: weeds in the cracks, a soft dusty sky.
  city: {
    sky: { top: 0x7fb0d8, horizon: 0xf6dcb4 },
    fog: { near: 34, far: 115 },
    hemisphere: { sky: 0xfff4e4, ground: 0x6a6458, intensity: 1.6 },
    sun: { color: 0xffe8c8, intensity: 2.3 },
    ground: {
      base: rgb(0x9c9a94),
      baseDark: rgb(0x8c8a83),
      baseLight: rgb(0xaaa79f),
      path: rgb(0x6f7176),
      pathDark: rgb(0x64666b),
      shore: null,
      shoreWet: rgb(0x6d6b65),
      pathCount: 4,
      pathHalfWidth: 2.3,
      pathWiggle: 0,
      pavement: { light: rgb(0xe2d8c4), dark: rgb(0xcfc3ac), kerb: rgb(0xf4eee2), width: 1.8 },
      patchAmount: 0.3,
      shade: 0.22,
      island: false,
    },
    detail: { kind: 'concrete', metres: 7 },
    outside: { kind: 'plain', color: 0x8f8b82 },
    border: 'barrier',
    decor: [
      layer({ kind: 'weed', cell: 1.9, chance: 0.38, cluster: 0.6, clusterSize: 6, onPaths: true }),
      layer({ kind: 'grass', cell: 2.4, chance: 0.3, cluster: 0.85, clusterSize: 7, scale: [0.8, 1.3] }),
      layer({ kind: 'flower', cell: 3.2, chance: 0.14, cluster: 0.9, clusterSize: 6, scale: [0.8, 1.2] }),
      layer({ kind: 'rubble', cell: 4, chance: 0.28, scale: [0.8, 1.8], onPaths: true }),
      layer({ kind: 'brick', cell: 4.5, chance: 0.22, scale: [0.9, 1.4], onPaths: true }),
      layer({ kind: 'cone', cell: 9, chance: 0.14, scale: [1, 1.2], onPaths: true }),
    ],
    clouds: true,
    horizon: { kind: 'skyline', color: 0x9aa4b4, top: 0xf6dcb4 },
    ambience: 'wind',
    laneLines: true,
    caustics: false,
  },
};

/** How much of the world to draw (from the quality level). */
export type WorldDetail = {
  /** 0..1 share of the decoration. */
  decorDensity: number;
  /** Metres from the camera beyond which nothing is drawn (Infinity: everything). */
  drawDistance: number;
  /** 0..1 share of the ambience (bubbles, fish, leaves). */
  ambience: number;
  /** Sunlight rippling over the sea floor. */
  caustics: boolean;
};

export type WorldView = {
  readonly group: THREE.Group;
  readonly sun: THREE.DirectionalLight;
  /** Direction from the scene toward the sun (unit length). */
  readonly toSun: THREE.Vector3;
  /** Per frame: keeps the sky around the camera, moves clouds, water, fish and bubbles. */
  update(camera: THREE.Camera, time: number): void;
  setDetail(detail: WorldDetail): void;
  /** Numbers for the gallery and tests. */
  stats(): { obstacles: number; decor: number; instancedMeshes: number };
  dispose(): void;
};

/** Fog of a world as built (quality levels may bring `far` closer). */
export function worldFogRange(id: WorldId): { near: number; far: number } {
  return LOOKS[id].fog;
}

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

function horizonShapes(world: World, look: NonNullable<WorldLook['horizon']>, seed: number): THREE.Mesh {
  const rand = createRandom(seed + 77);
  const cx = (world.bounds.minX + world.bounds.maxX) / 2;
  const cz = (world.bounds.minZ + world.bounds.maxZ) / 2;
  const shapes: THREE.BufferGeometry[] = [];
  // Hazy colours, pre-mixed toward the horizon (these are drawn without fog).
  const haze = (hex: number, k: number): number =>
    new THREE.Color(hex).lerp(new THREE.Color(look.top), Math.min(0.92, k)).getHex();
  switch (look.kind) {
    case 'hills':
    case 'reef':
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + rand() * 0.6;
        const d = 230 + rand() * 120;
        const r = 25 + rand() * 30;
        const h = (look.kind === 'reef' ? 14 : 10) + rand() * 18;
        const k = (look.kind === 'reef' ? 0.35 : 0.45) + (d - 230) / 400;
        shapes.push(
          gradientPart(
            jitter(ico(1, 1), 0.12, i * 13 + 1),
            haze(look.kind === 'reef' ? 0x1f5f6f : 0xd9c58e, k),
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
      break;
    case 'skyline':
      // Blocks of flats far away, some with broken tops, all around.
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * Math.PI * 2 + rand() * 0.08;
        const d = 190 + rand() * 90;
        const w = 9 + rand() * 14;
        const h = 14 + rand() * 38;
        const k = 0.35 + (d - 190) / 260;
        const color = haze(look.color, k);
        const x = cx + Math.sin(a) * d;
        const z = cz + Math.cos(a) * d;
        shapes.push(part(box(w, h, w * 0.8), color, { at: [x, h / 2 - 1, z], rot: [0, a, 0] }));
        if (rand() < 0.5) {
          shapes.push(
            part(box(w * 0.45, h * 0.12, w * 0.5), color, {
              at: [x, h + h * 0.04, z],
              rot: [0, a, rand() * 0.4],
            }),
          );
        }
      }
      break;
  }
  const mesh = new THREE.Mesh(merge(shapes), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  mesh.name = 'horizon';
  return mesh;
}

function detailTexture(kind: DetailKind, seed: number): THREE.CanvasTexture {
  const size = kind === 'grass' ? 128 : 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grey = (v: number): string => `rgb(${String(v)},${String(v)},${String(v)})`;
  if (ctx !== null) {
    ctx.fillStyle = 'rgb(236,236,236)';
    ctx.fillRect(0, 0, size, size);
    const rand = createRandom(seed);
    switch (kind) {
      case 'grass':
        // Little strokes, like blades of grass, lighter and darker.
        for (let i = 0; i < 900; i++) {
          const x = rand() * size;
          const y = rand() * size;
          ctx.strokeStyle = grey(200 + Math.floor(rand() * 55));
          ctx.lineWidth = 1 + rand();
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + (rand() - 0.5) * 2, y - 2 - rand() * 3);
          ctx.stroke();
        }
        break;
      case 'sand':
        // Ripples left by the current, and grains.
        for (let row = 0; row < 9; row++) {
          const y0 = (row / 9) * size;
          ctx.strokeStyle = grey(row % 2 === 0 ? 255 : 212);
          ctx.lineWidth = row % 2 === 0 ? 4 : 3;
          ctx.beginPath();
          for (let x = 0; x <= size; x += 4) {
            // Whole waves across the tile, so it repeats without a seam.
            const y = y0 + Math.sin((x / size) * Math.PI * 4 + row * 1.3) * 5;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        for (let i = 0; i < 1400; i++) {
          ctx.fillStyle = grey(205 + Math.floor(rand() * 50));
          ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
        }
        break;
      case 'concrete':
        // Grit, a few cracks wandering across, and slab seams.
        for (let i = 0; i < 2600; i++) {
          ctx.fillStyle = grey(210 + Math.floor(rand() * 45));
          ctx.fillRect(rand() * size, rand() * size, 2, 2);
        }
        ctx.strokeStyle = grey(150);
        for (let c = 0; c < 5; c++) {
          let x = rand() * size;
          let y = rand() * size;
          let a = rand() * Math.PI * 2;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let k = 0; k < 9; k++) {
            a += (rand() - 0.5) * 1.2;
            x += Math.cos(a) * 9;
            y += Math.sin(a) * 9;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.strokeStyle = grey(222);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(1, 1, size - 2, size - 2);
        break;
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
  metres: number,
  mods: readonly ShaderMod[],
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
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / metres, pos.getZ(i) / metres);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, map: texture });
  if (mods.length > 0) installShaderMods(material, mods);
  const mesh = new THREE.Mesh(geometry, material);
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

/** Dashed white lines down the middle of each street, skipping anything standing on it. */
function laneLines(world: World, field: ReturnType<typeof createGroundField>): THREE.Mesh | null {
  const dashes: THREE.BufferGeometry[] = [];
  for (const path of field.paths) {
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i];
      const b = path[i + 1];
      if (a === undefined || b === undefined) continue;
      const x = (a.x + b.x) / 2;
      const z = (a.z + b.z) / 2;
      const cx = (world.bounds.minX + world.bounds.maxX) / 2;
      const cz = (world.bounds.minZ + world.bounds.maxZ) / 2;
      if (Math.hypot(x - cx, z - cz) < CLEARING_RADIUS + 2) continue;
      if (x < world.bounds.minX + 1 || x > world.bounds.maxX - 1) continue;
      if (z < world.bounds.minZ + 1 || z > world.bounds.maxZ - 1) continue;
      const blocked = world.obstacles.some((o) =>
        o.kind === 'circle'
          ? Math.hypot(o.x - x, o.z - z) < o.radius + 0.8
          : Math.abs(o.x - x) < o.halfWidth + 0.8 && Math.abs(o.z - z) < o.halfDepth + 0.8,
      );
      if (blocked) continue;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      dashes.push(part(box(0.16, 0.02, 1.1), 0xfaf4e0, { at: [x, 0.012, z], rot: [0, yaw, 0] }));
    }
  }
  if (dashes.length === 0) return null;
  const mesh = new THREE.Mesh(
    merge(dashes),
    new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  mesh.receiveShadow = true;
  mesh.name = 'lanes';
  return mesh;
}

/** The edge of the play area, all the way round: reef rocks or road barriers. */
function borderRing(world: World, kind: BorderKind, seed: number): THREE.InstancedMesh {
  const model = BORDER_MODELS[kind];
  const b = world.bounds;
  const out = 1.2;
  const places: { x: number; z: number; yaw: number; s: number }[] = [];
  const side = (x0: number, z0: number, x1: number, z1: number, yaw: number): void => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / model.spacing));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const h = hash01(i, Math.round(x0 + z0), seed);
      places.push({
        x: x0 + (x1 - x0) * t,
        z: z0 + (z1 - z0) * t,
        yaw: yaw + (h - 0.5) * 0.3,
        s: 0.85 + h * 0.4,
      });
    }
  };
  side(b.minX - out, b.minZ - out, b.maxX + out, b.minZ - out, 0);
  side(b.maxX + out, b.minZ - out, b.maxX + out, b.maxZ + out, Math.PI / 2);
  side(b.maxX + out, b.maxZ + out, b.minX - out, b.maxZ + out, Math.PI);
  side(b.minX - out, b.maxZ + out, b.minX - out, b.minZ - out, -Math.PI / 2);
  const mesh = new THREE.InstancedMesh(
    model.build(),
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: model.flat }),
    places.length,
  );
  places.forEach((p, i) => {
    const sy = kind === 'reef' ? p.s : 1;
    setInstance(
      mesh,
      i,
      { x: p.x, z: p.z, yaw: p.yaw, sx: kind === 'reef' ? p.s : 1, sy, sz: kind === 'reef' ? p.s : 1 },
      0,
    );
  });
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  mesh.name = `border:${kind}`;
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
  const time: TimeUniform = { value: 0 };
  const causticStrength = { value: look.caustics ? 0.26 : 0 };

  const sky = skyDome(look);
  group.add(sky);
  const cloudMesh = look.clouds ? clouds(salt) : null;
  if (cloudMesh !== null) group.add(cloudMesh);
  if (look.horizon !== null) group.add(horizonShapes(world, look.horizon, salt));

  group.add(
    new THREE.HemisphereLight(look.hemisphere.sky, look.hemisphere.ground, look.hemisphere.intensity),
  );
  const sun = new THREE.DirectionalLight(look.sun.color, look.sun.intensity);
  const toSun = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();
  group.add(sun, sun.target);

  const texture = detailTexture(look.detail.kind, salt);
  group.add(
    groundMesh(
      world,
      field,
      texture,
      look.detail.metres,
      look.caustics ? [causticsMod(time, causticStrength)] : [],
    ),
  );
  if (look.outside.kind === 'sea') group.add(sea(world, look.outside));
  else group.add(plain(world, look.outside.color));
  if (look.laneLines) {
    const lanes = laneLines(world, field);
    if (lanes !== null) group.add(lanes);
  }
  if (look.border !== null) group.add(borderRing(world, look.border, salt));

  const culled: { set: CulledInstances; decor: boolean }[] = [];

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
    const mods: ShaderMod[] = [cutoutMod(cutout)];
    if (model.palette !== null) mods.push(tintMaskMod());
    if (model.sway > 0) mods.push(swayMod(time, model.sway));
    installShaderMods(material, mods);
    const mesh = new THREE.InstancedMesh(model.build(), material, transforms.length);
    mesh.name = `obstacles:${id}`;
    const keep = new Float32Array(transforms.length);
    let reach = 1;
    transforms.forEach((t, i) => {
      setInstance(mesh, i, t, MODEL_FRAMES[id].shape === 'box' ? 0 : -0.05);
      const h = hash01(Math.round(t.x * 100), Math.round(t.z * 100), 5);
      const v = 0.86 + h * 0.24;
      const palette = model.palette;
      if (palette !== null && palette.length > 0) {
        const pick = hash01(Math.round(t.x * 10), Math.round(t.z * 10), 13);
        tmpColor.setHex(palette[Math.floor(pick * palette.length) % palette.length] ?? 0xffffff);
        tmpColor.multiplyScalar(0.92 + h * 0.12);
      } else {
        tmpColor.setRGB(v, v, v);
      }
      mesh.setColorAt(i, tmpColor);
      keep[i] = 0;
      reach = Math.max(reach, t.sx * 3, t.sz * 3, t.sy);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    culled.push({ set: cullInstances(mesh, keep, Math.min(12, reach)), decor: false });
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
  for (const [kind, items] of byKind) {
    for (const meshDef of DECOR_MODELS[kind].meshes) {
      const material = new THREE.MeshLambertMaterial({
        vertexColors: true,
        flatShading: kind === 'pebble' || kind === 'rubble' || kind === 'brick',
      });
      const sway = meshDef.sway ?? 0;
      if (sway > 0) installShaderMods(material, [swayMod(time, sway)]);
      const mesh = new THREE.InstancedMesh(meshDef.build(), material, items.length);
      mesh.name = `decor:${kind}`;
      const keep = new Float32Array(items.length);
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
        keep[i] = hash01(Math.round(item.x * 37), Math.round(item.z * 37), 19);
      });
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
      culled.push({ set: cullInstances(mesh, keep, 1), decor: true });
      instancedMeshes++;
    }
  }

  const ambience: Ambience | null =
    look.ambience === null ? null : createAmbience(look.ambience, world, salt);
  if (ambience !== null) group.add(ambience.group);

  let detail: WorldDetail = { decorDensity: 1, drawDistance: Infinity, ambience: 1, caustics: true };

  return {
    group,
    sun,
    toSun,
    update(camera, t) {
      time.value = t;
      sky.position.copy(camera.position);
      if (cloudMesh !== null) cloudMesh.rotation.y = t * 0.004;
      for (const c of culled) {
        c.set.refresh(
          camera.position.x,
          camera.position.z,
          detail.drawDistance,
          c.decor ? detail.decorDensity : 1,
        );
      }
      ambience?.update(t, camera);
    },
    setDetail(next) {
      detail = next;
      causticStrength.value = look.caustics && next.caustics ? 0.26 : 0;
      ambience?.setAmount(next.ambience);
    },
    stats: () => ({ obstacles: world.obstacles.length, decor: decor.length, instancedMeshes }),
    dispose() {
      ambience?.dispose();
      // Decor meshes may share materials: dispose each once.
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
