// Offline sculpting tools. Each character is one indexed, skinned surface
// with one material. Only the generated GLBs are needed by the player.
import * as T from 'three';

export const tau = 2 * Math.PI;
export const V = (...p) => new T.Vector3(...p);
export const C = (hex) => new T.Color(hex);
export const clamp = (n) => Math.min(1, Math.max(0, n));

// Each piece occupies a different U tile according to surface finish. Hero.shader
// uses the integral part for the response and the local UV for grain on the skin.
export const finish = { plain: 0, scales: 1, fur: 2, weave: 3, gold: 4, glint: 5, glass: 6, sail: 7 };

// Each of the five independently tintable regions has a full set of surface
// finishes. Keep a margin at either end of the tile for half-precision UVs.
function region(id) {
  return Object.fromEntries(Object.entries(finish).map(([key, surface]) => [key, 8 * id + surface]));
}
export const main = region(1),
  accent = region(2),
  trim = region(3),
  iris = region(4);
export const line = (count, sample) => Array.from({ length: count + 1 }, (_, i) => sample(i / count));

const pos = [],
  idx = [],
  col = [],
  uv = [],
  binds = [],
  weights = [],
  blink = [];
const joins = new Map();

export function dye(paint, t, point, u, tile) {
  if (typeof paint === 'function') return paint(t, point, u, tile);
  if (!Array.isArray(paint)) return C(paint);
  const f = clamp(t) * (paint.length - 1);
  const index = Math.min(paint.length - 2, Math.floor(f));
  return C(paint[index]).lerp(C(paint[index + 1]), f - index);
}

function add(p, bone, color, u, v, textile) {
  pos.push(p.x, p.y, p.z);
  col.push(clamp(color.r), clamp(color.g), clamp(color.b));
  uv.push(textile + 0.125 + 0.75 * u, 1 - v);
  const [a, b, w] = typeof bone === 'function' ? bone(p) : [bone, 0, 0];
  binds.push(a, b, 0, 0);
  weights.push(1 - w, w, 0, 0);
  blink.push(0, 0, 0);
}

// A surface can have several color bands. At a boundary, give each band its
// own UV tile but keep the same underlying position, normal and weave phase.
export function patch(bone, paint, nx, ny, map, textile = finish.plain, reverse = false) {
  const band = typeof textile === 'function' ? (j) => textile((j + 0.5) / ny) : () => textile;
  function ring(j, tile, seam = false) {
    const first = pos.length / 3;
    const v = j / ny;
    for (let i = 0; i <= nx; ++i) {
      const u = i / nx,
        p = map(u, v);
      add(p, bone, dye(paint, v, p, u, tile), u, v, tile);
      const d = first + i,
        b = d - nx - 1;
      if (seam) joins.set(d, b);
      if (!i || !j || seam) continue;
      const a = b - 1,
        c = d - 1;
      if (reverse) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  let tile = band(0);
  ring(0, tile);
  for (let j = 1; j <= ny; ++j) {
    ring(j, tile);
    if (j < ny) {
      const next = band(j);
      if (tile !== next) ring(j, next, true);
      tile = next;
    }
  }
}

export function puff(bone, paint, center, size, rot = [], n = 12, taper = 0, textile = finish.plain) {
  const turn = new T.Quaternion().setFromEuler(new T.Euler(...rot));
  const origin = V(...center);
  patch(
    bone,
    paint,
    n,
    Math.round(n * 0.62),
    (u, v) => {
      const azimuth = tau * (u - 0.5);
      const latitude = Math.PI * (v - 0.5);
      const h = Math.sin(latitude),
        span = Math.cos(latitude) * (1 + h * taper);
      return V(size[0] * span * Math.sin(azimuth), size[1] * h, size[2] * span * Math.cos(azimuth))
        .applyQuaternion(turn)
        .add(origin);
    },
    textile,
  );
}

// Tapered cross-sections parallel transported along a path. A second radius
// flattens a ribbon or tail across its shorter axis.
export function horn(bone, paint, knots, n = 10, textile = finish.plain, startAxis = [1, 0, 0]) {
  const centers = knots.map(([x, y, z]) => V(x, y, z));
  let axis = V(...startAxis);
  const frames = centers.map((center, i) => {
    const t = centers[Math.min(i + 1, centers.length - 1)]
      .clone()
      .sub(centers[Math.max(i - 1, 0)])
      .normalize();
    if (Math.abs(t.dot(axis)) > 0.96) axis = Math.abs(t.y) > 0.9 ? V(0, 0, 1) : V(0, 1, 0);
    const across = t.clone().cross(axis).normalize();
    axis = across.clone().cross(t).normalize();
    const [, , , r, q = r] = knots[i];
    return { center, side: axis.clone().multiplyScalar(r), across: across.multiplyScalar(q) };
  });
  const surface = (u, v) => {
    const { center, side, across } = frames[Math.round(v * (knots.length - 1))];
    return center
      .clone()
      .addScaledVector(side, Math.cos(u * tau))
      .addScaledVector(across, Math.sin(u * tau));
  };
  patch(bone, paint, n, knots.length - 1, surface, textile);
}

// Attach a hand-modelled facial expression to any set of pieces in the shared
// skin. Displacements are authored in bind space, so expressions follow the head.
export function expression(draw, closed) {
  const start = pos.length;
  draw();
  for (let i = start; i < pos.length; i += 3) {
    const p = V().fromArray(pos, i);
    const delta = closed(p).sub(p);
    delta.toArray(blink, i);
  }
}

export function plate(bone, paint, outline, z, thick, bevel, textile = finish.plain) {
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
  const g = new T.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  g.translate(0, 0, z - thick / 2);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const p = V().fromBufferAttribute(a, i);
    const u = (p.x - min.x) / (max.x - min.x);
    const v = (p.y - min.y) / (max.y - min.y);
    idx.push(pos.length / 3);
    add(p, bone, dye(paint, v, p, u), u, v, textile);
  }
}

// Sample the whole assembled costume from a Fibonacci sphere. Project each
// triangle into a small depth map, then estimate how open each vertex's outer
// hemisphere is. Near contacts matter more than a limb far away in the bind pose.
// The depth maps cover a 2/scale metre square centred at height y; strength is the
// darkest a fully enclosed vertex gets.
function bakeOcclusion(g, { y: middle = 0.79, scale = 0.435, strength = 0.86 } = {}) {
  const { position, normal, color } = g.attributes;
  const n = position.count,
    res = 320;
  const X = new Float32Array(n),
    Y = new Float32Array(n),
    Z = new Float32Array(n);
  const weight = new Float32Array(n),
    visibility = new Float32Array(n);
  const depth = new Float32Array(res * res);
  // Keep the animated lids and eyes out of the bake, otherwise opening their
  // sockets would leave dark circles on the face even at full blink.
  const tris = [];
  for (let i = 0; i < g.index.count; i += 3) {
    const a = g.index.getX(i);
    if (blink[a * 3] || blink[a * 3 + 1] || blink[a * 3 + 2]) continue;
    tris.push(a, g.index.getX(i + 1), g.index.getX(i + 2));
  }
  const p = V(),
    up = V(0, 1, 0);
  const views = 32;
  for (let k = 0; k < views; k++) {
    const h = 1 - (2 * (k + 0.5)) / views,
      span = Math.sqrt(1 - h * h),
      angle = k * 2.399963;
    const dir = V(Math.sin(angle) * span, h, Math.cos(angle) * span);
    const xAxis = V().crossVectors(dir, up).normalize();
    const yAxis = V().crossVectors(dir, xAxis);
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(position, i);
      p.y -= middle;
      X[i] = (p.dot(xAxis) * scale + 0.5) * res;
      Y[i] = (p.dot(yAxis) * scale + 0.5) * res;
      Z[i] = p.dot(dir);
    }
    depth.fill(-2);
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i],
        b = tris[i + 1],
        c = tris[i + 2];
      const ax = X[a],
        ay = Y[a],
        bx = X[b] - ax,
        by = Y[b] - ay,
        cx = X[c] - ax,
        cy = Y[c] - ay;
      const det = bx * cy - cx * by;
      if (det < 0.0001) continue;
      const bottom = Math.ceil(Math.min(ay, Y[b], Y[c])),
        top = Math.max(ay, Y[b], Y[c]);
      const left = Math.ceil(Math.min(ax, X[b], X[c])),
        right = Math.max(ax, X[b], X[c]);
      for (let y = bottom; y <= top; y++)
        for (let x = left; x <= right; x++) {
          const u = ((x - ax) * cy - (y - ay) * cx) / det,
            v = ((y - ay) * bx - (x - ax) * by) / det;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const d = Z[a] * (1 - u - v) + Z[b] * u + Z[c] * v;
          const pixel = y * res + x;
          if (d > depth[pixel]) depth[pixel] = d;
        }
    }
    for (let i = 0; i < n; i++) {
      const w = p.fromBufferAttribute(normal, i).dot(dir);
      if (w <= 0) continue;
      const gap = depth[Math.round(Y[i]) * res + Math.round(X[i])] - Z[i];
      const shade = clamp((gap - 0.007) / 0.013) * (1 - 0.66 * clamp(gap / 0.36));
      weight[i] += w;
      visibility[i] += w * (1 - shade);
    }
  }
  for (let i = 0; i < n; i++) {
    const finishId = Math.floor(uv[i * 2]) % 8;
    const amount = finishId === finish.glint || finishId === finish.glass ? 0 : strength;
    const occlusion = amount * (1 - visibility[i] / Math.max(0.0001, weight[i]));
    color.setXYZ(
      i,
      color.getX(i) * (1 - occlusion),
      color.getY(i) * (1 - occlusion * 0.95),
      color.getZ(i) * (1 - occlusion * 0.78),
    );
  }
}

export function sculpt(frame) {
  const g = new T.BufferGeometry();
  for (const [key, ar, num] of [
    ['position', pos, 3],
    ['color', col, 3],
    ['uv', uv, 2],
    ['skinWeight', weights, 4],
    ['skinIndex', binds, 4],
  ])
    g.setAttribute(
      key,
      new (key === 'skinIndex' ? T.Uint16BufferAttribute : T.Float32BufferAttribute)(ar, num),
    );
  const tris = [];
  const a = V(),
    b = V(),
    c = V();
  for (let i = 0; i < idx.length; i += 3) {
    a.fromArray(pos, idx[i] * 3);
    b.fromArray(pos, idx[i + 1] * 3);
    c.fromArray(pos, idx[i + 2] * 3);
    if (b.sub(a).cross(c.sub(a)).lengthSq() > 1e-18) tris.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  // Accumulate area-weighted lighting normals using the continuous surface.
  // Then restore the split triangles for the shader. The seam vertices inherit
  // the combined normal in the shared-position pass below.
  g.setIndex(tris.map((i) => joins.get(i) ?? i));
  g.computeVertexNormals();
  joins.clear();
  g.setIndex(tris);
  const normals = g.attributes.normal;
  const groups = new Map();
  for (let i = 0; i < normals.count; i++) {
    const k = pos
      .slice(i * 3, i * 3 + 3)
      .map((value) => Math.round(value * 1e5))
      .join();
    if (!groups.has(k)) groups.set(k, { n: V(), list: [] });
    const group = groups.get(k);
    group.n.add(V().fromBufferAttribute(normals, i));
    group.list.push(i);
  }
  for (const { n, list } of groups.values()) {
    if (n.lengthSq() < 1e-9) n.set(0, 1, 0);
    n.normalize();
    for (const i of list) normals.setXYZ(i, ...n);
  }
  const eyes = new T.Float32BufferAttribute(blink, 3);
  eyes.name = 'Blink';
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [eyes];
  bakeOcclusion(g, frame);
  // Buffer attributes own copies by this point. Clear the workspace between
  // costumes when generating the entire collection in one process.
  for (const values of [pos, idx, col, uv, binds, weights, blink]) values.length = 0;
  return g;
}
