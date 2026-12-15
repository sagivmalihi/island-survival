// Run in an empty directory for IslandDragon.glb or pass --fox for its second costume.
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import fs from 'node:fs';
import { foxFace, foxTail } from './fox.js';
const fox = process.argv.includes('--fox');
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const V = (...p) => new T.Vector3(...p),
  C = (x) => new T.Color(x),
  TAU = Math.PI * 2,
  mix = T.MathUtils.clamp;
const pos = [],
  idx = [],
  col = [],
  bones = [],
  binds = [],
  weights = [],
  rest = [];
function joint(n, p, parent) {
  const b = new T.Bone();
  b.name = n;
  b.position.set(...p);
  if (parent !== undefined) {
    b.position.sub(rest[parent]);
    bones[parent].add(b);
  }
  rest.push(V(...p));
  bones.push(b);
  return bones.length - 1;
}
const hips = joint('Root', [0, 0.395, 0]),
  spine = joint('Chest', [0, 0.51, 0], hips),
  head = joint('Hood', [0, 0.798, 0.026], spine),
  tail = joint('Tail', [0, 0.383, -0.14], hips),
  tip = joint('Tip', [0.026, 0.292, -0.495], tail);
function bake(g, b, color, shade = 1) {
  const a = g.attributes.position,
    offset = pos.length / 3,
    base = C(color);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  for (let k = 0; k < a.count; k++) {
    let p = V().fromBufferAttribute(a, k),
      t = (p.y - min.y) / Math.max(max.y - min.y, 0.0001);
    let c = base.clone().multiplyScalar(1 - 0.265 * shade * (1 - t) ** 1.35);
    if (b === head && p.z < -0.27 && Math.abs(p.x) < 0.12) c.multiplyScalar(0.93);
    pos.push(...p);
    col.push(c.r, c.g, c.b);
    let [b1, b2, w] = typeof b === 'function' ? b(p) : [b, 0, 0];
    binds.push(b1, b2, 0, 0);
    weights.push(1 - w, w, 0, 0);
  }
  for (const n of g.index?.array ?? Array.from({ length: a.count }, (_, i) => i)) idx.push(offset + n);
}
function puff(b, c, at, rad, rot = [0, 0, 0], n = 12, taper = 0) {
  let g = new T.SphereGeometry(1, n, Math.round(n * 0.64)),
    a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const s = 1 + taper * a.getY(i);
    a.setX(i, a.getX(i) * s);
    a.setZ(i, a.getZ(i) * s);
  }
  g.scale(...rad)
    .applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)))
    .translate(...at);
  bake(g, b, c);
}
function horn(b, c, points, N = 10) {
  let xyz = [],
    indices = [],
    centers = points.map((p) => V(...p.slice(0, 3))),
    axis = V(0.986, 0.101, 0.08);
  for (let j = 0; j < points.length; j++) {
    const [, , , r, q = r] = points[j];
    const tang = centers[Math.min(j + 1, points.length - 1)]
      .clone()
      .sub(centers[Math.max(0, j - 1)])
      .normalize();
    if (Math.abs(tang.dot(axis)) > 0.98) axis = V(0, 1, 0);
    let v = tang.clone().cross(axis).normalize();
    axis = v.clone().cross(tang).normalize();
    for (let i = 0; i < N; i++) {
      const angle = (i * TAU) / N;
      xyz.push(
        ...centers[j]
          .clone()
          .addScaledVector(axis, r * Math.cos(angle))
          .addScaledVector(v, q * Math.sin(angle)),
      );
      if (j) {
        let a = (j - 1) * N + i,
          b = (j - 1) * N + ((i + 1) % N);
        indices.push(a, b, a + N, b, b + N, a + N);
      }
    }
  }
  let g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setIndex(indices);
  bake(g, b, c);
}
function plate(b, c, outline, z, thick, bevel, turn = 0) {
  let shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
  let g = new T.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  g.translate(0, 0, -thick / 2)
    .rotateY(turn)
    .translate(0, 0, z);
  bake(g, b, c);
}
const green = fox ? '#fa7828' : '#89d34a',
  jade = fox ? '#e7612b' : '#51b85c',
  dark = fox ? '#834229' : '#286f4d',
  lime = fox ? '#613441' : '#a7df54',
  yellow = fox ? '#fff2ce' : '#ffe794',
  orange = '#ff8225',
  eye = '#2a1933',
  ivory = '#fff3c9',
  scarf = '#0c8491';
const body = (p) => [hips, spine, mix((p.y - 0.435) * 4.8, 0, 1)];
puff(body, green, [0, 0.566, 0], [0.301, 0.335, 0.25], [], 24, -0.16);
puff(body, yellow, [0, 0.529, 0.117], [0.232, 0.264, 0.161], [], 20, -0.12);
puff(head, green, [0, 1.055, 0.026], [0.425, 0.374, 0.372], [], 32, -0.08);
if (fox) foxFace({ head, puff, horn, plate });
else {
  puff(head, lime, [0, 0.952, 0.307], [0.298, 0.156, 0.157], [], 22);
  horn(
    head,
    '#3a552c',
    Array.from({ length: 17 }, (_, k) => {
      let t = k / 8 - 1,
        x = t * 0.078,
        y = 0.902 + 0.024 * t * t;
      return [
        x,
        y,
        0.307 + 0.157 * Math.sqrt(1 - (x / 0.298) ** 2 - ((y - 0.952) / 0.156) ** 2) - 0.002,
        0.009 - 0.005 * t ** 8,
      ];
    }),
    8,
  );
}
const sides = [];
for (const s of [-1, 1]) {
  const side = s > 0 ? 'L' : 'R',
    leg = joint('Thigh' + side, [s * 0.148, 0.379, 0.009], hips),
    calf = joint('Shin' + side, [s * 0.151, 0.244, 0.036], leg),
    foot = joint('Foot' + side, [s * 0.155, 0.12, 0.016], calf),
    arm = joint('Arm' + side, [s * 0.24, 0.691, 0], spine),
    wing = joint('Wing' + side, [s * 0.15, 0.639, -0.165], spine);
  sides.push({ s, leg, calf, foot, arm, wing });
  puff(leg, jade, [s * 0.15, 0.285, 0], [0.122, 0.159, 0.123], [], 14);
  puff(calf, green, [s * 0.15, 0.198, 0.012], [0.114, 0.128, 0.104], [], 14);
  puff(foot, fox ? lime : green, [s * 0.156, 0.111, 0.06], [0.135, 0.1, 0.163], [-0.03, s * 0.14, 0], 16);
  puff(foot, ivory, [s * 0.156, 0.047, 0.06], [0.132, 0.046, 0.148], [0, s * 0.14, 0], 14);
  puff(foot, '#d98747', [s * 0.156, 0.011, 0.035], [0.054, 0.014, 0.05], [], 10);
  for (let i = -1; i < 2; i++)
    puff(
      foot,
      '#de9762',
      [s * 0.156 + i * 0.047, 0.016, 0.11 - Math.abs(i) * 0.016],
      [0.019, 0.017, 0.022],
      [],
      8,
    );
  puff(arm, green, [s * 0.318, 0.56, 0.021], [0.096, 0.187, 0.1], [-0.25, 0, s * 0.39], 16);
  puff(arm, lime, [s * 0.37, 0.434, 0.068], [0.099, 0.115, 0.107], [-0.21, 0, s * 0.29], 14);
  puff(arm, fox ? lime : green, [s * 0.337, 0.46, 0.14], [0.046, 0.063, 0.05], [], 10);
  // The two eyes sit on a curve around the muzzle.
  puff(head, eye, [s * 0.213, 1.103, 0.32], [0.058, 0.086, 0.039], [0, s * 0.48, 0], 18);
  puff(
    head,
    '#fffdfa',
    [s * 0.222 - 0.009, 1.131, 0.349 - (s < 0 ? 0.007 : 0)],
    [0.018, 0.022, 0.012],
    [0, s * 0.48, 0],
    10,
  );
  puff(head, '#b07e60', [s * 0.231, 1.067, 0.344], [0.013, 0.012, 0.009], [], 8);
  puff(head, '#ff9a77', [s * 0.304, 1.009, 0.28], [0.054, 0.027, 0.015], [0, s * 0.785, 0], 12);
  if (!fox) puff(head, '#669839', [s * 0.085, 1.009, 0.447], [0.017, 0.012, 0.009], [-0.25, s * 0.1, 0], 10);
  puff(head, dark, [s * 0.204, 1.23, 0.281], [0.044, 0.014, 0.018], [0, s * 0.49, -s * 0.14], 10);
  if (fox) continue;
  for (let i = 0; i < 3; i++)
    puff(
      head,
      '#cbef68',
      [s * (0.353 - i * 0.009), 1.105 + i * 0.033, 0.214 - i * 0.012],
      [0.018 - i * 0.002, 0.019 - i * 0.002, 0.015],
      [],
      8,
    );
  horn(
    head,
    ivory,
    [
      [s * 0.215, 1.309, 0.015, 0.077],
      [s * 0.248, 1.378, 0.008, 0.066],
      [s * 0.273, 1.434, -0.01, 0.051],
      [s * 0.291, 1.483, -0.035, 0.032],
      [s * 0.302, 1.516, -0.064, 0.013],
      [s * 0.303, 1.521, -0.072, 0],
    ],
    14,
  );
  const points = [
    [0.154, 0.583],
    [0.222, 0.712],
    [0.298, 0.77],
    [0.4, 0.785],
    [0.504, 0.754],
    [0.588, 0.69],
    [0.5, 0.663],
    [0.445, 0.621],
    [0.423, 0.55],
    [0.381, 0.577],
    [0.326, 0.574],
    [0.275, 0.531],
    [0.251, 0.49],
  ];
  plate(
    wing,
    '#9b58c7',
    points.map(([x, y]) => [s * x, y]),
    -0.19,
    0.023,
    0.011,
    s * 0.27,
  );
  const edge = (points, c, r) =>
    horn(
      wing,
      c,
      points.map(([x, y], i) => [s * x * 0.964, y, -0.19 - 0.267 * x, i === points.length - 1 ? 0.003 : r]),
      8,
    );
  edge(points.slice(0, 6), '#652998', 0.027);
  edge(
    [
      [0.207, 0.658],
      [0.31, 0.683],
      [0.374, 0.641],
      [0.425, 0.56],
    ],
    '#7138a6',
    0.012,
  );
  edge(
    [
      [0.191, 0.618],
      [0.245, 0.571],
      [0.253, 0.49],
    ],
    '#7138a6',
    0.009,
  );
}
// A sea-green scarf and its enamel sun clasp
puff(spine, scarf, [0, 0.77, 0], [0.285, 0.09, 0.257], [-0.135, 0, 0.074], 20);
puff(spine, '#36beba', [0, 0.798, 0.008], [0.287, 0.075, 0.25], [-0.13, 0, -0.11], 18);
puff(spine, orange, [0.002, 0.705, 0.24], [0.084, 0.084, 0.026], [], 16);
plate(
  spine,
  '#fff391',
  Array.from({ length: 10 }, (_, i) => {
    let r = i % 2 ? 0.03 : 0.056;
    return [Math.sin((TAU * i) / 10) * r, 0.708 + Math.cos((TAU * i) / 10) * r];
  }),
  0.269,
  0.005,
  0.003,
);
const tailBind = (p) => [tail, tip, mix((-0.36 - p.z) * 3.2, 0, 1)];
if (fox) foxTail({ tailBind, horn, wingJoints: sides, puff });
else {
  for (let i = 0; i < 6; i++) {
    let a = -0.43 + i * 0.483,
      r = [0.093, 0.11, 0.109, 0.092, 0.079, 0.064][i];
    puff(
      head,
      i % 2 ? orange : '#ff9c2a',
      [0, 1.055 + 0.375 * Math.cos(a), 0.026 - 0.372 * Math.sin(a)],
      [r * 0.62, r * 1.03, r * 0.81],
      [-a, 0, 0],
      12,
      -0.37,
    );
  }

  horn(
    tailBind,
    jade,
    [
      [0, 0.399, -0.12, 0.152],
      [0.002, 0.365, -0.225, 0.136],
      [0.01, 0.326, -0.34, 0.111],
      [0.02, 0.306, -0.445, 0.09],
      [0.046, 0.3, -0.537, 0.068],
      [0.084, 0.32, -0.631, 0.05],
      [0.145, 0.37, -0.711, 0.029],
      [0.18, 0.417, -0.751, 0.011],
    ],
    16,
  );
  for (let i = 0; i < 3; i++)
    puff(
      tailBind,
      orange,
      [
        [0.005, 0.466, -0.273],
        [0.017, 0.395, -0.414],
        [0.048, 0.369, -0.546],
      ][i],
      [0.032, 0.068 - i * 0.009, 0.048],
      [-0.54, 0, 0],
      10,
      -0.38,
    );
  horn(
    tip,
    orange,
    [
      [0.128, 0.352, -0.686, 0.019],
      [0.159, 0.386, -0.732, 0.077],
      [0.199, 0.431, -0.763, 0.066],
      [0.236, 0.48, -0.78, 0.034],
      [0.25, 0.52, -0.79, 0],
    ],
    12,
  );
}
// Export one draw call with a single indexed, vertex-coloured skin.
const g = new T.BufferGeometry();
for (let [key, ar, num] of [
  ['position', pos, 3],
  ['color', col, 3],
  ['skinWeight', weights, 4],
  ['skinIndex', binds, 4],
])
  g.setAttribute(
    key,
    new (key === 'skinIndex' ? T.Uint16BufferAttribute : T.Float32BufferAttribute)(ar, num),
  );
g.setIndex(idx);
g.computeVertexNormals();
const normals = g.attributes.normal;
const groups = new Map();
for (let i = 0; i < normals.count; i++) {
  const k = pos
    .slice(i * 3, i * 3 + 3)
    .map((v) => Math.round(v * 1e5))
    .join();
  if (!groups.has(k)) groups.set(k, { n: V(), list: [] });
  let b = groups.get(k);
  b.n.add(V().fromBufferAttribute(normals, i));
  b.list.push(i);
}
for (let { n, list } of groups.values()) {
  if (n.lengthSq() < 1e-9) n.set(0, 1, 0);
  for (let i of list) normals.setXYZ(i, ...n.normalize());
}
const skin = new T.SkinnedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }));
skin.name = fox ? 'IslandFox' : 'IslandDragon';
skin.material.name = 'DyedFelt';
skin.add(bones[hips]);
skin.updateMatrixWorld(true);
skin.bind(new T.Skeleton(bones));
const clips = [];
for (let run of [false, true]) {
  const tracks = [],
    duration = run ? 0.62 : 2.5,
    times = Array.from({ length: 25 }, (_, i) => (duration * i) / 24);
  const frames = (fn) => times.flatMap((t, i) => fn((i * TAU) / 24));
  const rot = (b, f) =>
    tracks.push(
      new T.QuaternionKeyframeTrack(
        bones[b].name + '.quaternion',
        times,
        frames((t) => new T.Quaternion().setFromEuler(new T.Euler(...f(t))).toArray()),
      ),
    );
  tracks.push(
    new T.VectorKeyframeTrack(
      'Root.position',
      times,
      frames((t) => [0, 0.395 + (run ? 0.03 - 0.007 * Math.cos(2 * t) - 0.01 * Math.sin(2 * t) : 0.003), 0]),
    ),
  );
  if (!run)
    tracks.push(
      new T.VectorKeyframeTrack(
        'Chest.position',
        times,
        frames((t) => [0, 0.115 + 0.009 * Math.sin(t), 0]),
      ),
    );
  rot(spine, (t) =>
    run ? [0.2, 0.14 * Math.sin(t), -0.041 * Math.sin(t)] : [0.027 * Math.sin(t), 0.052 * Math.cos(t), 0],
  );
  rot(head, (t) =>
    run
      ? [-0.14 + 0.047 * Math.sin(2 * t), -0.067 * Math.sin(t), 0.047 * Math.cos(t)]
      : [-0.035 * Math.cos(t), 0.17 * Math.sin(t), 0.082 * Math.sin(t + 0.4)],
  );
  rot(tail, (t) => [0.11 * Math.cos(t), 0.3 * Math.sin(t), 0]);
  rot(tip, (t) => [0.16 * Math.sin(t), 0.275 * Math.sin(t - 0.9), 0]);
  for (const { s, leg, calf, foot, arm, wing } of sides) {
    rot(wing, (t) => [0, s * (0.12 + 0.17 * Math.sin((run ? 2 : 1) * t)), s * 0.058 * Math.cos(t)]);
    rot(arm, (t) =>
      run ? [s * 0.91 * Math.sin(t) - 0.31, 0, s * 0.28] : [0.056 * Math.cos(t), 0, s * 0.05],
    );
    if (run) {
      rot(leg, (t) => [-0.33 - s * 0.79 * Math.sin(t), 0, 0]);
      rot(calf, (t) => [0.54 - 0.49 * s * Math.sin(t + 0.97), 0, 0]);
      rot(foot, (t) => [0.055 + 0.32 * s * Math.sin(t - 0.35), 0, 0]);
    }
  }
  clips.push(new T.AnimationClip(run ? 'Scamper' : 'Idle', duration, tracks));
}
const out = await new GLTFExporter().parseAsync(skin, { binary: true, animations: clips });
fs.writeFileSync(skin.name + '.glb', Buffer.from(out));
