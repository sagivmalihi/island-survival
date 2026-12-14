/**
 * World <-> corner-map coordinates. Pure, unit-tested (tests/ui/mapMath.test.ts).
 *
 * The map is north-up and never rotates. "North" is -z: seen from above with y up, x runs to
 * the right and z runs down the screen, so the map is the 3D world seen from the sky, not a
 * mirror image of it. A character facing 0 (+z) points down on the map.
 */
import type { Bounds, Vec2 } from '../sim';

/** A map drawn in a `width` x `height` box (CSS or canvas pixels), `padding` pixels in from the edge. */
export type MapLayout = {
  bounds: Bounds;
  width: number;
  height: number;
  padding: number;
};

export type MapPoint = { x: number; y: number };

type Fit = { scale: number; offsetX: number; offsetY: number };

/** Uniform scale (pixels per metre) and offsets that fit the bounds in the box, centred. */
function fit(layout: MapLayout): Fit {
  const { bounds, width, height, padding } = layout;
  const spanX = Math.max(1e-9, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1e-9, bounds.maxZ - bounds.minZ);
  const innerW = Math.max(0, width - 2 * padding);
  const innerH = Math.max(0, height - 2 * padding);
  const scale = Math.min(innerW / spanX, innerH / spanZ);
  return {
    scale,
    offsetX: padding + (innerW - spanX * scale) / 2,
    offsetY: padding + (innerH - spanZ * scale) / 2,
  };
}

/** Pixels per metre on this map. */
export function mapScale(layout: MapLayout): number {
  return fit(layout).scale;
}

/** Where world point `p` is drawn on the map. */
export function worldToMap(layout: MapLayout, p: Vec2): MapPoint {
  const f = fit(layout);
  return {
    x: f.offsetX + (p.x - layout.bounds.minX) * f.scale,
    y: f.offsetY + (p.z - layout.bounds.minZ) * f.scale,
  };
}

/**
 * The world point under map point `m`: the exact inverse of worldToMap. The result may lie
 * outside the playable area (a tap on the map's frame); check it with isInsideBounds or
 * clampToBounds before using it as a teleport target.
 */
export function mapToWorld(layout: MapLayout, m: MapPoint): Vec2 {
  const f = fit(layout);
  if (f.scale === 0) return { x: layout.bounds.minX, z: layout.bounds.minZ };
  return {
    x: layout.bounds.minX + (m.x - f.offsetX) / f.scale,
    z: layout.bounds.minZ + (m.y - f.offsetY) / f.scale,
  };
}

/**
 * The teleport target under map point `m`: the world point there, or null if `m` is outside
 * the playable area (the map's frame or the sea around it), where a tap does nothing.
 */
export function mapTarget(layout: MapLayout, m: MapPoint): Vec2 | null {
  const p = mapToWorld(layout, m);
  return isInsideBounds(layout.bounds, p) ? p : null;
}

export function isInsideBounds(bounds: Bounds, p: Vec2): boolean {
  return p.x >= bounds.minX && p.x <= bounds.maxX && p.z >= bounds.minZ && p.z <= bounds.maxZ;
}

export function clampToBounds(bounds: Bounds, p: Vec2): Vec2 {
  return {
    x: Math.min(Math.max(p.x, bounds.minX), bounds.maxX),
    z: Math.min(Math.max(p.z, bounds.minZ), bounds.maxZ),
  };
}

/**
 * Canvas rotation (radians, clockwise) for an arrow drawn pointing up, so that it points the
 * way a character with this `facing` looks. Forward is (sin f, cos f) in (x, z), which is
 * (sin f, cos f) in map (x, y) too.
 */
export function mapHeading(facing: number): number {
  return Math.PI - facing;
}
