/**
 * The ground of a world as pure maths: height, colour, earth paths, the sandy shore and the
 * shade under trees, all derived deterministically from the World (no randomness at draw
 * time). worldView.ts turns this into a vertex-coloured mesh. Unit-tested.
 */
import type { Bounds, Obstacle, World } from '../sim';
import { clamp, fbm, hashInts, smoothstep, valueNoise } from './hash';

/** An sRGB colour with channels in 0..1. */
export type Rgb = readonly [number, number, number];

export type GroundStyle = {
  /** Main surface (grass, sea-floor sand, concrete). */
  base: Rgb;
  baseDark: Rgb;
  baseLight: Rgb;
  /** Paths and patches (earth, darker sand, asphalt). */
  path: Rgb;
  pathDark: Rgb;
  /** Sand band along the edge, or null for no shore. */
  shore: Rgb | null;
  /** Wet sand where the ground meets the water. */
  shoreWet: Rgb;
  /** Paths from the central clearing out to the edge. */
  pathCount: number;
  /** Half width of a path, metres. */
  pathHalfWidth: number;
  /** 0 = straight paths, 1 = winding ones. */
  pathWiggle: number;
  /**
   * Pavement around box obstacles (buildings), with a kerb at its edge, or null. `width` is
   * how far it reaches out from the obstacle, metres.
   */
  pavement: { light: Rgb; dark: Rgb; kerb: Rgb; width: number } | null;
  /** 0..1: how much of the open ground is bare patches. */
  patchAmount: number;
  /** 0..1: how much darker the ground is right under a tree crown or rock. */
  shade: number;
  /** True when the ground slopes down into water beyond the bounds (an island). */
  island: boolean;
};

/** Half width of an earth path, in metres (the default style). */
export const PATH_HALF_WIDTH = 0.85;
/** Radius of the bare clearing where players spawn. */
export const CLEARING_RADIUS = 3.2;
/** Height of the sea surface. Below 0 so the ground slopes into it just past the bounds. */
export const WATER_LEVEL = -0.16;
/** Width of the sandy shore inside the bounds (before noise). */
const SHORE_WIDTH = 3.2;
/** Slope of the ground beyond the bounds (metres down per metre out). */
const SHORE_SLOPE = 0.55;
/** Size of a cell in the shade grid. */
const SHADE_CELL = 0.5;

export type PathPoint = { x: number; z: number };

export type GroundField = {
  readonly salt: number;
  readonly paths: readonly (readonly PathPoint[])[];
  /** Ground height (y) in metres: 0 inside the bounds, sloping into the water outside them. */
  heightAt(x: number, z: number): number;
  /** 0..1: how much this point is on an earth path or the central clearing. */
  pathAmount(x: number, z: number): number;
  /** 0..1: how much this point is shore sand. */
  shoreAmount(x: number, z: number): number;
  /** 0..1: shade from nearby trees and rocks. */
  shadeAt(x: number, z: number): number;
  /** Final ground colour (sRGB 0..1). */
  colorAt(x: number, z: number): Rgb;
};

/** A stable number that identifies a world's layout, used to vary decoration between worlds. */
export function worldSalt(world: World): number {
  let h = hashInts(
    Math.round(world.bounds.minX * 10),
    Math.round(world.bounds.maxZ * 10),
    world.obstacles.length,
  );
  for (const o of world.obstacles.slice(0, 64)) {
    h = hashInts(h, Math.round(o.x * 100), Math.round(o.z * 100));
  }
  return h;
}

/** Signed distance to the edge of the bounds: positive inside, negative outside. */
export function edgeDistance(b: Bounds, x: number, z: number): number {
  return Math.min(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z);
}

/** Distance outside the bounds (0 inside), with rounded corners, so the coast curves. */
export function outsideDistance(b: Bounds, x: number, z: number): number {
  const dx = Math.max(b.minX - x, 0, x - b.maxX);
  const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
  return Math.hypot(dx, dz);
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Winding (or straight) paths from the central clearing out to the edge, as polylines. */
export function makePaths(b: Bounds, count: number, salt: number, wiggle = 1): PathPoint[][] {
  const paths: PathPoint[][] = [];
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const reach = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  for (let i = 0; i < count; i++) {
    const jitter = (valueNoise(i * 3.7, 1.3, salt) - 0.5) * 1.2 * wiggle;
    const angle = (i / count) * Math.PI * 2 + jitter + 0.4 * wiggle;
    const dirX = Math.sin(angle);
    const dirZ = Math.cos(angle);
    const amp = (2.5 + valueNoise(i, 7.1, salt) * 3) * wiggle;
    const freq = 0.08 + valueNoise(i, 3.3, salt) * 0.06;
    const phase = valueNoise(i, 9.9, salt) * Math.PI * 2;
    const points: PathPoint[] = [];
    for (let r = CLEARING_RADIUS - 0.5; r <= reach; r += 2) {
      const side = Math.sin(r * freq + phase) * amp * smoothstep(CLEARING_RADIUS, CLEARING_RADIUS + 8, r);
      const x = cx + dirX * r - dirZ * side;
      const z = cz + dirZ * r + dirX * side;
      points.push({ x, z });
      if (edgeDistance(b, x, z) < -1) break;
    }
    paths.push(points);
  }
  return paths;
}

function distanceToPolyline(points: readonly PathPoint[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const c = points[i + 1];
    if (a === undefined || c === undefined) continue;
    const abx = c.x - a.x;
    const abz = c.z - a.z;
    const len2 = abx * abx + abz * abz;
    const t = len2 === 0 ? 0 : clamp(((x - a.x) * abx + (z - a.z) * abz) / len2, 0, 1);
    const dx = a.x + abx * t - x;
    const dz = a.z + abz * t - z;
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** How far an obstacle's shade reaches, and how dark it is at the centre. */
function shadeStamp(o: Obstacle): { radius: number; strength: number } {
  if (o.kind === 'circle') {
    // A tree's radius is its trunk: its crown throws a wide soft shade. Bushes a small one.
    const crown = o.look === 'tree' || o.look === 'pine';
    return { radius: crown ? o.radius * 3 + 0.7 : o.radius * 1.4, strength: crown ? 1 : 0.6 };
  }
  return { radius: Math.max(o.halfWidth, o.halfDepth) * 1.3 + 0.4, strength: 0.7 };
}

type Grid = { sample(x: number, z: number): number };

/** A coarse grid over the bounds, each cell the strongest stamp of any obstacle on it. */
function stampGrid(
  world: World,
  stamp: (o: Obstacle) => { radius: number; value(x: number, z: number): number } | null,
): Grid {
  const b = world.bounds;
  const cols = Math.max(1, Math.ceil((b.maxX - b.minX) / SHADE_CELL) + 1);
  const rows = Math.max(1, Math.ceil((b.maxZ - b.minZ) / SHADE_CELL) + 1);
  const grid = new Float32Array(cols * rows);
  for (const o of world.obstacles) {
    const s = stamp(o);
    if (s === null || !Number.isFinite(o.x) || !Number.isFinite(o.z)) continue;
    const radius = s.radius;
    const c0 = Math.max(0, Math.floor((o.x - radius - b.minX) / SHADE_CELL));
    const c1 = Math.min(cols - 1, Math.ceil((o.x + radius - b.minX) / SHADE_CELL));
    const r0 = Math.max(0, Math.floor((o.z - radius - b.minZ) / SHADE_CELL));
    const r1 = Math.min(rows - 1, Math.ceil((o.z + radius - b.minZ) / SHADE_CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const v = s.value(b.minX + c * SHADE_CELL, b.minZ + r * SHADE_CELL);
        const i = r * cols + c;
        if (v > (grid[i] ?? 0)) grid[i] = v;
      }
    }
  }
  return {
    sample(x, z) {
      const c = Math.round((x - b.minX) / SHADE_CELL);
      const r = Math.round((z - b.minZ) / SHADE_CELL);
      if (c < 0 || r < 0 || c >= cols || r >= rows) return 0;
      return grid[r * cols + c] ?? 0;
    },
  };
}

function buildShadeGrid(world: World): Grid {
  return stampGrid(world, (o) => {
    const { radius, strength } = shadeStamp(o);
    return {
      radius,
      value: (x, z) => (1 - smoothstep(radius * 0.45, radius, Math.hypot(x - o.x, z - o.z))) * strength,
    };
  });
}

/** 1 on the pavement around box obstacles, fading to 0 at `width` from their walls. */
function buildPavementGrid(world: World, width: number): Grid {
  return stampGrid(world, (o) => {
    if (o.kind !== 'box') return null;
    return {
      radius: Math.hypot(o.halfWidth, o.halfDepth) + width + 1,
      value: (x, z) => {
        const dx = Math.max(0, Math.abs(x - o.x) - o.halfWidth);
        const dz = Math.max(0, Math.abs(z - o.z) - o.halfDepth);
        return 1 - smoothstep(width - 0.3, width + 0.3, Math.hypot(dx, dz));
      },
    };
  });
}

export function createGroundField(world: World, style: GroundStyle): GroundField {
  const b = world.bounds;
  const salt = worldSalt(world);
  const paths = makePaths(b, style.pathCount, salt, style.pathWiggle);
  const shade = buildShadeGrid(world);
  const pavement = style.pavement === null ? null : buildPavementGrid(world, style.pavement.width);
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;

  const heightAt = (x: number, z: number): number => {
    const out = style.island ? outsideDistance(b, x, z) : 0;
    return out > 0 ? -out * SHORE_SLOPE : 0;
  };

  const pathAmount = (x: number, z: number): number => {
    let d = Math.hypot(x - cx, z - cz) - CLEARING_RADIUS;
    for (const p of paths) d = Math.min(d, distanceToPolyline(p, x, z) - style.pathHalfWidth);
    // Ragged edges, so paths look worn rather than drawn with a ruler.
    const ragged =
      (valueNoise(x * 0.9, z * 0.9, salt + 11) - 0.5) * 0.7 * Math.min(1, style.pathWiggle + 0.3);
    return 1 - smoothstep(-0.25, 0.35, d + ragged);
  };

  const shoreAmount = (x: number, z: number): number => {
    if (style.shore === null) return 0;
    const width = SHORE_WIDTH + (fbm(x * 0.12, z * 0.12, salt + 23, 2) - 0.5) * 3;
    return 1 - smoothstep(width - 0.8, width + 0.4, edgeDistance(b, x, z));
  };

  const colorAt = (x: number, z: number): Rgb => {
    const tone = fbm(x * 0.07, z * 0.07, salt + 5, 3);
    let c =
      tone < 0.5 ? mix(style.baseDark, style.base, tone * 2) : mix(style.base, style.baseLight, tone * 2 - 1);
    const threshold = 0.74 - style.patchAmount * 0.18;
    const patch =
      style.patchAmount <= 0
        ? 0
        : smoothstep(threshold, threshold + 0.05, fbm(x * 0.05, z * 0.05, salt + 41, 3));
    const fleck = valueNoise(x * 1.7, z * 1.7, salt + 3);
    const earth = mix(style.pathDark, style.path, fleck);
    c = mix(c, earth, Math.max(pathAmount(x, z), patch * 0.85));
    if (style.pavement !== null && pavement !== null) {
      // Paving slabs round the buildings, a light kerb along their edge.
      const p = pavement.sample(x, z);
      if (p > 0) {
        const slab = valueNoise(Math.floor(x / 1.2) * 7.3, Math.floor(z / 1.2) * 3.1, salt + 17);
        const paved = mix(style.pavement.dark, style.pavement.light, slab);
        const kerb = 1 - Math.min(1, Math.abs(p - 0.5) / 0.22);
        c = mix(mix(c, paved, smoothstep(0.35, 0.6, p)), style.pavement.kerb, Math.max(0, kerb) * 0.9);
      }
    }
    const shore = shoreAmount(x, z);
    if (style.shore !== null && shore > 0) {
      const wet = smoothstep(0.2, -0.9, edgeDistance(b, x, z));
      c = mix(c, mix(style.shore, style.shoreWet, wet), shore);
    }
    const s = shade.sample(x, z) * style.shade * (1 - shore);
    return [c[0] * (1 - s), c[1] * (1 - s * 0.8), c[2] * (1 - s * 0.6)];
  };

  return {
    salt,
    paths,
    heightAt,
    pathAmount,
    shoreAmount,
    shadeAt: (x, z) => shade.sample(x, z),
    colorAt,
  };
}
