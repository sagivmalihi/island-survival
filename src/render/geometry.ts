/**
 * Helpers to build low-poly models from primitives with their colour baked into vertex
 * colours, merged into one geometry per moving part. One merged geometry (and one material)
 * per part keeps draw calls low: a whole tree species or a character's head is one draw.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hashInts } from './hash';

export type V3 = readonly [number, number, number];

export type Place = {
  at?: V3;
  /** Euler angles (x, y, z), radians. */
  rot?: V3;
  scale?: V3 | number;
};

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();

/** Keeps only position and normal, non-indexed, so every part merges with every other. */
function normalise(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geometry.index === null ? geometry : geometry.toNonIndexed();
  if (g !== geometry) geometry.dispose();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  }
  if (!g.hasAttribute('normal')) g.computeVertexNormals();
  return g;
}

function placed(geometry: THREE.BufferGeometry, place: Place): THREE.BufferGeometry {
  const g = normalise(geometry);
  const [px, py, pz] = place.at ?? [0, 0, 0];
  const [rx, ry, rz] = place.rot ?? [0, 0, 0];
  const s = place.scale ?? 1;
  const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
  tmpQuat.setFromEuler(tmpEuler.set(rx, ry, rz));
  tmpMatrix.compose(tmpPos.set(px, py, pz), tmpQuat, tmpScale.set(sx, sy, sz));
  g.applyMatrix4(tmpMatrix);
  return g;
}

function paint(g: THREE.BufferGeometry, colorAt: (y: number, x: number, z: number) => THREE.Color): void {
  const pos = g.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = colorAt(pos.getY(i), pos.getX(i), pos.getZ(i));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** A primitive in one flat colour, moved/rotated/scaled into place. */
export function part(geometry: THREE.BufferGeometry, color: number, place: Place = {}): THREE.BufferGeometry {
  const g = placed(geometry, place);
  const c = new THREE.Color(color);
  paint(g, () => c);
  return g;
}

/**
 * A primitive coloured by height: `bottom` at y <= y0, `top` at y >= y1 (after placing).
 * Gives tree crowns and rocks a little depth without textures.
 */
export function gradientPart(
  geometry: THREE.BufferGeometry,
  bottom: number,
  top: number,
  y0: number,
  y1: number,
  place: Place = {},
): THREE.BufferGeometry {
  const g = placed(geometry, place);
  const a = new THREE.Color(bottom);
  const b = new THREE.Color(top);
  const out = new THREE.Color();
  paint(g, (y) => out.lerpColors(a, b, Math.min(1, Math.max(0, (y - y0) / (y1 - y0 || 1)))));
  return g;
}

/**
 * Moves every vertex by up to `amount` in a direction hashed from its position, so shared
 * corners move together and the surface stays closed. Turns an icosahedron into a rock.
 */
export function jitter(geometry: THREE.BufferGeometry, amount: number, seed: number): THREE.BufferGeometry {
  const pos = geometry.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const h = hashInts(Math.round(x * 1000), Math.round(y * 1000), Math.round(z * 1000) + seed);
    const dx = ((h & 0xff) / 255 - 0.5) * 2 * amount;
    const dy = (((h >>> 8) & 0xff) / 255 - 0.5) * 2 * amount;
    const dz = (((h >>> 16) & 0xff) / 255 - 0.5) * 2 * amount;
    pos.setXYZ(i, x + dx, y + dy, z + dz);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Marks a part as taking its instance's colour (see tintMaskMod in cutout.ts): build it in
 * light colours, and each instance paints it. Parts merged with it that are not marked keep
 * their own colour.
 */
export function tinted(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = geometry.getAttribute('position').count;
  geometry.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
  return geometry;
}

/** Merges coloured parts into one geometry and frees the parts. */
export function merge(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Parts not marked `tinted` get a zero tint, so every part has the same attributes.
  if (parts.some((p) => p.hasAttribute('tint'))) {
    for (const p of parts) {
      if (!p.hasAttribute('tint')) {
        const n = p.getAttribute('position').count;
        p.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(n), 1));
      }
    }
  }
  // mergeGeometries returns null when attributes differ, which part() rules out.
  const merged = mergeGeometries([...parts], false) as THREE.BufferGeometry | null;
  for (const p of parts) p.dispose();
  const result = merged ?? new THREE.BufferGeometry();
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

export const sphere = (r: number, w = 14, h = 10): THREE.BufferGeometry => new THREE.SphereGeometry(r, w, h);
export const ico = (r: number, detail = 1): THREE.BufferGeometry => new THREE.IcosahedronGeometry(r, detail);
export const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);
export const cyl = (rTop: number, rBottom: number, h: number, seg = 10): THREE.BufferGeometry =>
  new THREE.CylinderGeometry(rTop, rBottom, h, seg);
export const cone = (r: number, h: number, seg = 10): THREE.BufferGeometry =>
  new THREE.ConeGeometry(r, h, seg);
export const capsule = (r: number, length: number, seg = 10): THREE.BufferGeometry =>
  new THREE.CapsuleGeometry(r, length, 3, seg);
export const torus = (r: number, tube: number, arc = Math.PI * 2, seg = 16): THREE.BufferGeometry =>
  new THREE.TorusGeometry(r, tube, 6, seg, arc);
