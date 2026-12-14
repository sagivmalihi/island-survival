/**
 * Where the non-colliding decoration goes (grass tufts, flowers, mushrooms, bushes,
 * pebbles...). Pure and deterministic: a jittered grid whose every cell is decided by a hash
 * of the cell and the world, so the same GameState always grows the same meadow, and nothing
 * moves between frames. Decoration never overlaps an obstacle, so it never hides one.
 */
import type { Obstacle, World } from '../sim';
import type { GroundField } from './ground';
import { hash01, smoothstep, valueNoise } from './hash';

export type DecorKind =
  | 'grass'
  | 'flower'
  | 'mushroom'
  | 'bush'
  | 'pebble'
  | 'seaweed'
  | 'shell'
  | 'starfish'
  | 'coralBit'
  | 'rubble'
  | 'weed'
  | 'brick'
  | 'cone';

export type DecorLayer = {
  kind: DecorKind;
  /** Grid cell size in metres; at most one item per cell. */
  cell: number;
  /** 0..1 chance that a cell gets an item (before clustering). */
  chance: number;
  /** Uniform scale range of an item. */
  scale: readonly [number, number];
  /** Space kept around obstacles, beyond their footprint, in metres. */
  clearance: number;
  /** 0 = spread evenly; 1 = grouped into patches (meadows, mushroom rings). */
  cluster: number;
  /** Size of the patches in metres when clustered. */
  clusterSize: number;
  /** May it grow on paths and the clearing? */
  onPaths: boolean;
  /** May it grow on shore sand? */
  onShore: boolean;
};

export type DecorItem = {
  kind: DecorKind;
  x: number;
  z: number;
  /** Rotation around the vertical axis, radians. */
  yaw: number;
  scale: number;
  /** 0..1, used to pick a colour variant. */
  tint: number;
};

/** Bucket grid over obstacles, so "is this spot free?" does not scan every obstacle. */
type ObstacleIndex = { near(x: number, z: number): readonly Obstacle[] };

const INDEX_CELL = 6;

function indexObstacles(obstacles: readonly Obstacle[]): ObstacleIndex {
  const buckets = new Map<string, Obstacle[]>();
  const key = (cx: number, cz: number): string => `${cx},${cz}`;
  for (const o of obstacles) {
    const r = o.kind === 'circle' ? o.radius : Math.hypot(o.halfWidth, o.halfDepth);
    const c0 = Math.floor((o.x - r - 2) / INDEX_CELL);
    const c1 = Math.floor((o.x + r + 2) / INDEX_CELL);
    const r0 = Math.floor((o.z - r - 2) / INDEX_CELL);
    const r1 = Math.floor((o.z + r + 2) / INDEX_CELL);
    for (let cz = r0; cz <= r1; cz++) {
      for (let cx = c0; cx <= c1; cx++) {
        const k = key(cx, cz);
        const list = buckets.get(k);
        if (list === undefined) buckets.set(k, [o]);
        else list.push(o);
      }
    }
  }
  const empty: Obstacle[] = [];
  return {
    near: (x, z) => buckets.get(key(Math.floor(x / INDEX_CELL), Math.floor(z / INDEX_CELL))) ?? empty,
  };
}

/** True if (x, z) is inside the obstacle's footprint grown by `margin`. */
export function insideObstacle(o: Obstacle, x: number, z: number, margin: number): boolean {
  if (o.kind === 'circle') return Math.hypot(x - o.x, z - o.z) < o.radius + margin;
  return Math.abs(x - o.x) < o.halfWidth + margin && Math.abs(z - o.z) < o.halfDepth + margin;
}

export function placeDecor(world: World, ground: GroundField, layers: readonly DecorLayer[]): DecorItem[] {
  const b = world.bounds;
  const index = indexObstacles(world.obstacles);
  const items: DecorItem[] = [];
  layers.forEach((layer, li) => {
    const salt = ground.salt + (li + 1) * 7919;
    const c0 = Math.floor(b.minX / layer.cell);
    const c1 = Math.ceil(b.maxX / layer.cell);
    const r0 = Math.floor(b.minZ / layer.cell);
    const r1 = Math.ceil(b.maxZ / layer.cell);
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) {
        const x = (c + 0.1 + hash01(c, r, salt) * 0.8) * layer.cell;
        const z = (r + 0.1 + hash01(c, r, salt + 1) * 0.8) * layer.cell;
        const n = valueNoise(x / layer.clusterSize, z / layer.clusterSize, salt + 2);
        const chance = layer.chance * (1 - layer.cluster + layer.cluster * 2.4 * smoothstep(0.42, 0.78, n));
        if (hash01(c, r, salt + 3) >= chance) continue;
        if (x < b.minX + 0.3 || x > b.maxX - 0.3 || z < b.minZ + 0.3 || z > b.maxZ - 0.3) continue;
        if (!layer.onPaths && ground.pathAmount(x, z) > 0.2) continue;
        if (!layer.onShore && ground.shoreAmount(x, z) > 0.3) continue;
        if (index.near(x, z).some((o) => insideObstacle(o, x, z, layer.clearance))) continue;
        const s = hash01(c, r, salt + 4);
        items.push({
          kind: layer.kind,
          x,
          z,
          yaw: hash01(c, r, salt + 5) * Math.PI * 2,
          scale: layer.scale[0] + (layer.scale[1] - layer.scale[0]) * s,
          tint: hash01(c, r, salt + 6),
        });
      }
    }
  });
  return items;
}
