/**
 * Thinning instanced meshes for cheaper quality levels: only the instances within a draw
 * distance of the camera are drawn, and of the decoration only a share (`density`). Which
 * ones survive thinning is fixed per instance (a hashed `keep` value), so lowering the
 * density removes items without the rest jumping around. The selection is pure and
 * unit-tested; CulledInstances copies the chosen ones to the front of the mesh's buffers.
 */
import type * as THREE from 'three';

/**
 * Writes into `out` the indices of the instances to draw: `keep[i] < density` and within
 * `radius` of (cx, cz). Returns how many. `radius` may be Infinity.
 */
export function selectInstances(
  xs: Float32Array,
  zs: Float32Array,
  keep: Float32Array,
  cx: number,
  cz: number,
  radius: number,
  density: number,
  out: Uint32Array,
): number {
  const r2 = radius * radius;
  const all = !Number.isFinite(radius);
  let n = 0;
  for (let i = 0; i < xs.length; i++) {
    if ((keep[i] ?? 0) >= density) continue;
    if (!all) {
      const dx = (xs[i] ?? 0) - cx;
      const dz = (zs[i] ?? 0) - cz;
      if (dx * dx + dz * dz > r2) continue;
    }
    out[n++] = i;
  }
  return n;
}

/** How far the camera may move before the selection is redone, metres. */
export const RESELECT_DISTANCE = 3;

export type CulledInstances = {
  readonly mesh: THREE.InstancedMesh;
  /** Redo the selection if the camera moved enough or the settings changed. */
  refresh(cx: number, cz: number, radius: number, density: number): void;
};

/**
 * Wraps an instanced mesh whose matrices (and colours) are all set: remembers them, and on
 * refresh draws only the selected ones. `keep` gives each instance its 0..1 survival value.
 * `margin` is added to the radius (big obstacles reach further than their centre).
 */
export function cullInstances(
  mesh: THREE.InstancedMesh,
  keep: Float32Array,
  margin: number,
): CulledInstances {
  const total = mesh.count;
  const matrices = new Float32Array(mesh.instanceMatrix.array.slice(0, total * 16));
  const colors =
    mesh.instanceColor === null ? null : new Float32Array(mesh.instanceColor.array.slice(0, total * 3));
  const xs = new Float32Array(total);
  const zs = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    xs[i] = matrices[i * 16 + 12] ?? 0;
    zs[i] = matrices[i * 16 + 14] ?? 0;
  }
  const chosen = new Uint32Array(total);
  let last: { x: number; z: number; radius: number; density: number } | null = null;
  return {
    mesh,
    refresh(cx, cz, radius, density) {
      if (
        last !== null &&
        last.radius === radius &&
        last.density === density &&
        (!Number.isFinite(radius) || Math.hypot(cx - last.x, cz - last.z) < RESELECT_DISTANCE)
      ) {
        return;
      }
      last = { x: cx, z: cz, radius, density };
      const n = selectInstances(xs, zs, keep, cx, cz, radius + margin, density, chosen);
      const m = mesh.instanceMatrix.array as Float32Array;
      const c = mesh.instanceColor?.array as Float32Array | undefined;
      for (let k = 0; k < n; k++) {
        const i = chosen[k] ?? 0;
        m.set(matrices.subarray(i * 16, i * 16 + 16), k * 16);
        if (c !== undefined && colors !== null) c.set(colors.subarray(i * 3, i * 3 + 3), k * 3);
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
      if (n > 0) mesh.computeBoundingSphere();
    },
  };
}
