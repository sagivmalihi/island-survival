// Run in an empty directory for IslandDragon.glb or pass --fox for its second costume.
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import fs from 'node:fs';
import { foxCoat, foxFace, foxTail } from './fox.js';
import { V, C, tau as TAU, clamp, patch, puff, horn, plate, expression, finish, sculpt } from './skin.js';
const fox = process.argv.includes('--fox');
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

const bones = [],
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

const sides = [];
for (const s of [-1, 1]) {
  const side = s > 0 ? 'L' : 'R',
    leg = joint('Thigh' + side, [s * 0.148, 0.379, 0.009], hips),
    calf = joint('Shin' + side, [s * 0.151, 0.244, 0.036], leg),
    foot = joint('Foot' + side, [s * 0.155, 0.12, 0.016], calf),
    arm = joint('Arm' + side, [s * 0.24, 0.691, 0], spine),
    wing = joint('Wing' + side, [s * 0.15, 0.639, -0.165], spine);
  sides.push({ s, leg, calf, foot, arm, wing });
}

// Both costumes use the same joints, pose library and muzzle-to-eye line.
const body = (p) => [hips, spine, clamp((p.y - 0.435) * 4.8)];
const tailBind = (p) => [tail, tip, clamp((-0.36 - p.z) * 3.2)];
const hide = fox ? finish.fur : finish.scales;
const coat = fox
  ? ['#b43329', '#f26522', '#ff8d34', '#ffa240']
  : ['#118068', '#38b573', '#79d650', '#b6eb65'];
const belly = fox ? ['#f4ab66', '#ffdfaa', '#fff0cc'] : ['#ec9840', '#ffcc55', '#ffe99a'];
const ivory = ['#dc8942', '#ffe2a6', '#fff8da'];
const cocoa = ['#35152a', '#512339', '#823635'];
const ocean = ['#075965', '#029a9b', '#37d0c2'];
const gold = ['#b64719', '#ee8521', '#ffc94d', '#ffe378'];
const sidesOfHead = 0.422;
const headY = 1.071,
  headZ = 0.027;
const height = 0.351,
  depth = 0.369,
  taper = -0.102;
const shape = (y) => {
  const h = (y - headY) / height;
  return (1 + taper * h) * Math.sqrt(clamp(1 - h * h));
};
const cheek = (x, y) => headZ + depth * Math.sqrt(clamp(shape(y) ** 2 - (x / sidesOfHead) ** 2));
const line = (count, fn) => Array.from({ length: count + 1 }, (_, i) => fn(i / count));
const ink = '#35172d';

puff(body, coat, [0, 0.538, -0.003], [0.286, 0.311, 0.234], [], 26, -0.19, hide);
if (fox) {
  puff(body, belly, [0, 0.5, 0.128], [0.219, 0.252, 0.143], [], 24, -0.09, finish.fur);
} else {
  // Rolled edges on the belly plates. Sample close to each curved seam so
  // there are no coplanar details to flicker at grazing angles.
  const ribs = Array.from({ length: 4 }, (_, i) => 0.342 + 0.068 * i);
  const rows = [
    0.248,
    0.257,
    0.279,
    0.306,
    ...ribs.flatMap((y) => [-0.016, -0.007, 0, 0.005, 0.014, 0.033].map((dy) => y + dy)),
    0.624,
    0.661,
    0.705,
    0.739,
    0.752,
  ];
  const plateY = (v) => rows[Math.round(v * (rows.length - 1))];
  const seam = (v) => Math.min(...ribs.map((y) => Math.abs(y - plateY(v))));
  patch(
    body,
    (v, p) => {
      const dye = C('#f7a63e').lerp(C('#ffe99a'), clamp((p.y - 0.25) * 2.2));
      return dye.lerp(C('#b44d1e'), 0.67 * clamp(1 - seam(v) / 0.007));
    },
    28,
    rows.length - 1,
    (u, v) => {
      const a = (u - 0.5) * TAU;
      const y = plateY(v),
        h = (y - 0.5) / 0.252;
      const r = (1 - 0.09 * h) * Math.sqrt(clamp(1 - h * h));
      const x = 0.219 * r * Math.sin(a);
      const depth = 0.143 - 0.006 * clamp(1 - seam(v) / 0.018);
      return V(x, y + 0.025 * (x / 0.219) ** 2, 0.128 + depth * r * Math.cos(a));
    },
  );
}

for (const { s, leg, calf, foot, arm } of sides) {
  const legWeight = (p) => [leg, calf, clamp((0.292 - p.y) * 11)];
  horn(
    legWeight,
    coat,
    [
      [s * 0.153, 0.097, 0.021, 0],
      [s * 0.153, 0.117, 0.017, 0.072],
      [s * 0.152, 0.17, 0.013, 0.104, 0.106],
      [s * 0.152, 0.224, 0.008, 0.11, 0.11],
      [s * 0.151, 0.281, 0.01, 0.119, 0.124],
      [s * 0.15, 0.333, 0.005, 0.122, 0.116],
      [s * 0.15, 0.391, 0.013, 0.104, 0.107],
      [s * 0.149, 0.44, 0.012, 0.047, 0.053],
      [s * 0.148, 0.446, 0.013, 0],
    ],
    16,
    hide,
  );

  // Broad, flat soles. Separate toe pads stay readable when viewed behind a runner.
  const x = s * 0.151;
  const shoe = fox ? cocoa : ['#18695b', '#51bb61', '#91d851'];
  puff(foot, shoe, [x, 0.109, 0.048], [0.137, 0.104, 0.169], [-0.12, s * 0.12, 0], 18, -0.066);
  horn(
    foot,
    fox ? ['#3e1728', '#67243a'] : ['#f6c477', '#ffe5ae', '#fff2c9'],
    [
      [x, -0.004, 0.051, 0],
      [x, -0.003, 0.051, 0.091, 0.11],
      [x, 0.002, 0.051, 0.111, 0.139],
      [x, 0.014, 0.051, 0.124, 0.15],
      [x, 0.034, 0.051, 0.132, 0.16],
      [x, 0.052, 0.051, 0.126, 0.152],
      [x, 0.069, 0.051, 0.104, 0.134],
      [x, 0.088, 0.051, 0],
    ],
    18,
    finish.plain,
    [1, 0, -s * 0.12],
  );
  const pad = fox ? ['#ff8169', '#dc5763'] : ['#bf4c32', '#933724'];
  puff(foot, pad, [x, 0.001, 0.017], [0.062, 0.011, 0.055], [], 12);
  for (let i = -1; i <= 1; i++) {
    const h = Math.abs(i);
    const px = x + s * 0.018 + i * 0.071;
    const z = 0.17 - h * 0.022;
    puff(foot, shoe, [px, 0.071, z], [0.054, 0.064, 0.068], [-0.04, i * 0.19, 0], 12);
    puff(foot, pad, [x + i * 0.049, 0.003, 0.117 - h * 0.017], [0.022, 0.014, 0.027], [], 8);
    if (!fox)
      puff(
        foot,
        ivory,
        [px + i * 0.008, 0.06, z + 0.052],
        [0.031, 0.028, 0.035],
        [0.27, i * 0.23, 0],
        10,
        -0.18,
      );
  }

  // One continuous curve from shoulder to paw. A shorter, darker cuff for the fox.
  horn(
    arm,
    fox
      ? ['#ec5f22', '#ff822d', '#ee5324', '#663040', '#3c1929']
      : ['#50b95f', '#77d549', '#67ca4f', '#a5e654', '#59bb52'],
    [
      [s * 0.23, 0.721, -0.003, 0],
      [s * 0.254, 0.702, 0, 0.067, 0.069],
      [s * 0.29, 0.66, 0.001, 0.091, 0.09],
      [s * 0.318, 0.601, 0.008, 0.096, 0.096],
      [s * 0.349, 0.54, 0.018, 0.093, 0.09],
      [s * 0.367, 0.493, 0.039, 0.093, 0.094],
      [s * 0.379, 0.454, 0.058, 0.101, 0.103],
      [s * 0.38, 0.416, 0.076, 0.094, 0.094],
      [s * 0.378, 0.382, 0.084, 0.067, 0.062],
      [s * 0.376, 0.354, 0.09, 0],
    ],
    16,
    hide,
  );
  const paw = fox ? cocoa : ['#62b348', '#87d846', '#adea58'];
  puff(arm, paw, [s * 0.34, 0.446, 0.14], [0.047, 0.065, 0.049], [-0.48, 0, s * 0.25], 12);
  for (let i = -1; i <= 1; i++) {
    puff(
      arm,
      paw,
      [s * (0.39 + i * 0.044), 0.397, 0.125 - Math.abs(i) * 0.016],
      [0.034, 0.048, 0.039],
      [-0.37, 0, s * 0.1],
      10,
    );
  }
  if (!fox)
    for (let i = 0; i < 3; i++)
      puff(
        arm,
        '#bbeb5d',
        [s * (0.429 + i * 0.007), 0.574 - i * 0.027, 0.018 + i * 0.008],
        [0.014, 0.018, 0.019],
        [],
        8,
      );
}

// A warm face and cooler back separate the turn of the head from a plain ball.
puff(
  head,
  fox
    ? foxCoat
    : (t, p) => {
        const warm = clamp((p.z - headZ) * 1.92 + 0.47);
        const underside = C('#149768').lerp(C('#73ca3c'), warm);
        const top = C('#58bf62').lerp(C('#acec56'), warm);
        return underside.lerp(top, clamp(0.04 + 0.95 * t + 0.074 * Math.cos(p.x * 13 + p.y * 10)));
      },
  [0, headY, headZ],
  [sidesOfHead, height, depth],
  [],
  fox ? 72 : 44,
  taper,
  hide,
);

// Curved iris, warm eyelid and a pair of sculpted catchlights. Blinking folds
// the eye into the face, leaving the upper lash as a gently curved crease.
function eyes(s) {
  const cx = 0.187 * s,
    cy = 1.119;
  const localX = (x) => (x - cx) / 0.081;
  const lid = (x) => cy + 0.098 * Math.sqrt(clamp(1 - localX(x) ** 2)) + 0.003;
  const closed = (x) => cy - 0.014 + 0.023 * (1 - localX(x) ** 2);
  const iris = fox ? '#ff9e2d' : '#22c5c2';
  const arc = [
    [0, 0, 0.034],
    [0.031, 0.048, 0.033],
    [0.043, 0.057, 0.031],
    [0.047, 0.06, 0.029],
    [0.058, 0.071, 0.025],
    [0.062, 0.075, 0.022],
    [0.066, 0.079, 0.019],
    [0.068, 0.081, 0.018],
    [0.075, 0.092, 0.012],
    [0.078, 0.096, 0.009],
    [0.081, 0.099, 0.004],
    [0.085, 0.102, -0.006],
  ];
  expression(
    () => {
      patch(
        head,
        (v, p) => {
          const t = (cy - p.y) / 0.095;
          const i = Math.round(v * (arc.length - 1));
          if (i <= 2) return C('#140c21').lerp(C('#19132d'), clamp(0.34 - t));
          if (i <= 4) return C(fox ? '#59233a' : '#0b3850').lerp(C(iris), clamp(t * 1.52 + 0.19));
          if (i <= 6) return C('#1c1328').lerp(C(iris), clamp(t * 0.17));
          if (i <= 8) return C('#d09787').lerp(C('#fff8dc'), clamp(0.74 + t));
          return C(ink);
        },
        28,
        arc.length - 1,
        (u, v) => {
          const [rx, ry, h] = arc[Math.round(v * (arc.length - 1))];
          const inside = Math.max(0, 1 - v * 1.35);
          const x = cx + Math.sin(u * TAU) * rx - 0.009 * s * inside;
          const y = cy + Math.cos(u * TAU) * ry + 0.009 * inside;
          return V(x, y, cheek(x, y) + h);
        },
        finish.glass,
      );
      for (const [dx, dy, r] of [
        [-0.02, 0.033, 0.021],
        [0.015, 0.053, 0.008],
        [0.019, -0.039, 0.006],
      ]) {
        const x = cx + dx,
          y = cy + dy;
        puff(
          head,
          '#fffdf3',
          [x, y, cheek(x, y) + 0.033],
          [r, r * 1.04, r * 0.5],
          [-0.18, s * 0.47, 0],
          10,
          0,
          finish.glint,
        );
      }
    },
    (p) => {
      const y = closed(p.x) + 0.04 * (p.y - cy);
      return V(p.x, y, cheek(p.x, y) - 0.009);
    },
  );
  expression(
    () => {
      patch(head, ink, 20, 3, (u, v) => {
        const x = cx + 0.08 * (u * 2 - 1);
        const y = lid(x) + (v - 0.5) * (0.004 + 0.015 * Math.sin(Math.PI * u));
        return V(x, y, cheek(x, y) + 0.005);
      });
    },
    (p) => {
      const y = closed(p.x) + p.y - lid(p.x);
      return V(p.x, y, cheek(p.x, y) + 0.006);
    },
  );
  const brow = fox ? '#813126' : '#246b49';
  expression(
    () =>
      horn(
        head,
        brow,
        line(10, (t) => {
          const x = s * (0.13 + 0.113 * t),
            y = 1.254 + 0.017 * Math.sin(t * Math.PI) - 0.005 * t;
          return [x, y, cheek(x, y) + 0.002, 0.015 * Math.pow(Math.sin(t * Math.PI), 0.55)];
        }),
        8,
      ),
    (p) => V(p.x, p.y - 0.012, cheek(p.x, p.y - 0.012) + p.z - cheek(p.x, p.y)),
  );

  // Cheek paint hugs the surface, with tiny cream freckles sitting on top.
  puff(
    head,
    ['#ee5b4a', '#ff9475'],
    [s * 0.304, 1.022, cheek(0.304, 1.022) - 0.006],
    [0.066, 0.031, 0.015],
    [0, s * 0.726, 0],
    16,
  );
  for (const [dx, dy] of [
    [-0.016, 0.006],
    [0.006, 0.009],
    [0.019, -0.003],
  ]) {
    const x = (0.304 + dx) * s,
      y = 1.022 + dy;
    puff(head, '#ffe4ad', [x, y, cheek(x, y) + 0.011], [0.006, 0.006, 0.005], [], 7);
  }
}
eyes(-1);
eyes(1);

function dragonFace() {
  const muzzle = (x, y) =>
    0.305 + 0.173 * Math.sqrt(clamp(1 - (x / 0.278) ** 2 - ((y - 0.953) / 0.143) ** 2));
  puff(head, ['#87bf35', '#b7e959', '#aee448'], [0, 0.953, 0.305], [0.278, 0.143, 0.173], [], 30);
  function smile(u, v) {
    const t = 2 * u - 1;
    const x = 0.127 * t;
    const y = 0.919 + 0.019 * t * t - (1 - t * t) * (0.057 - 0.049 * v);
    return V(x, y, muzzle(x, y) + 0.003);
  }
  patch(head, ['#60263a', '#34132c'], 24, 5, smile);
  patch(head, ['#ee4c55', '#ff9b7c'], 16, 3, (u, v) => {
    const t = 2 * u - 1;
    const p = smile(0.5 + 0.305 * t, v * 0.52 * (1 - t * t));
    p.z += 0.0015;
    return p;
  });
  for (const s of [-1, 1]) {
    puff(
      head,
      '#478438',
      [s * 0.084, 1.015, muzzle(0.084, 1.015) - 0.004],
      [0.018, 0.013, 0.011],
      [-0.55, s * 0.19, -s * 0.31],
      12,
    );
    puff(
      head,
      '#264b36',
      [s * 0.085, 1.018, muzzle(0.085, 1.018) + 0.001],
      [0.012, 0.008, 0.008],
      [-0.47, s * 0.14, -s * 0.31],
      10,
    );
    puff(
      head,
      '#508635',
      [s * 0.126, 0.938, muzzle(0.126, 0.938)],
      [0.013, 0.011, 0.006],
      [0, s * 0.22, 0],
      9,
    );

    // Swept ivory horns, ringed at the base, and a soft pair of ear fins.
    horn(
      head,
      ['#ba551d', '#ffc36b', '#ffe8a7', '#fffae0'],
      [
        [s * 0.206, 1.293, 0.005, 0.09],
        [s * 0.232, 1.343, -0.007, 0.083],
        [s * 0.267, 1.405, -0.023, 0.071],
        [s * 0.292, 1.46, -0.052, 0.053],
        [s * 0.308, 1.51, -0.088, 0.031],
        [s * 0.31, 1.536, -0.121, 0.012],
        [s * 0.31, 1.54, -0.134, 0],
      ],
      18,
    );
    for (let j = 0; j < 2; j++) {
      const t = j * 0.021;
      puff(
        head,
        gold,
        [s * (0.246 + t * 0.5), 1.366 + t, -0.013 - t * 0.31],
        [0.084 - j * 0.006, 0.012, 0.084 - j * 0.006],
        [-0.34, 0, -s * 0.51],
        16,
        0,
        finish.gold,
      );
    }
    patch(
      head,
      (t, p, u) => {
        const leaf = C('#158656').lerp(C('#b9ed53'), t);
        const lining = C('#e66434').lerp(C('#ffce61'), t);
        const opening = Math.sin(t * Math.PI) ** 0.51 * Math.cos(u * TAU);
        return leaf.lerp(lining, clamp((opening - 0.45) * 8));
      },
      18,
      11,
      (u, t) => {
        const h = Math.sin(Math.PI * (0.29 + 0.71 * t));
        const a = u * TAU;
        const x = s * (0.332 + 0.235 * t);
        const y = 1.082 + 0.147 * t * t + 0.096 * h ** 0.78 * Math.sin(a);
        const z = 0.004 - 0.176 * t * t + 0.061 * h * Math.cos(a) - 0.015 * h * Math.cos(a * 3);
        return V(x, y, z);
      },
      finish.scales,
      s > 0,
    );
    // Bright scale clusters wrap around the temples and the back of the head.
    for (const [angle, y, r, tone] of [
      [0.883, 1.16, 0.021, 0],
      [0.975, 1.204, 0.031, 0],
      [1.113, 1.169, 0.017, 1],
      [1.74, 1.25, 0.028, 1],
      [1.869, 1.206, 0.018, 1],
      [2.14, 1.092, 0.045, 1],
      [2.34, 1.157, 0.031, 0],
      [2.32, 1.042, 0.021, 0],
      [2.58, 1.256, 0.027, 0],
      [2.61, 0.972, 0.031, 1],
      [2.835, 1.065, 0.034, 0],
      [2.68, 1.126, 0.021, 1],
      [2.823, 1.19, 0.014, 0],
    ]) {
      patch(
        head,
        (v, p) => {
          const leaf = tone ? C('#117755') : C('#8ecf35');
          return leaf.lerp(C(tone ? '#36b763' : '#e9f77d'), clamp(0.54 + ((p.y - y) / r) * 0.44));
        },
        10,
        3,
        (u, v) => {
          const a = u * TAU;
          const up = Math.cos(a),
            across = Math.sin(a);
          const b = angle + (r * v * (across * (1 + 0.27 * up) + 0.18 * up)) / 0.41;
          const row = y + r * v * up * 1.24;
          const radius = shape(row);
          const lift = 0.003 + 0.005 * (1 - v * v);
          return V(
            s * (sidesOfHead * radius + lift) * Math.sin(b),
            row,
            headZ + (depth * radius + lift) * Math.cos(b),
          );
        },
        finish.plain,
        s < 0,
      );
    }
  }
  // The forelock is small so it leaves room for two surprised eyebrows.
  // Successive crests sweep back like overlapping mandarin slices.
  for (let i = 0; i < 7; i++) {
    const a = -0.535 + i * 0.453,
      ct = Math.cos(a),
      st = Math.sin(a);
    const h = [0.084, 0.132, 0.151, 0.153, 0.134, 0.097, 0.061][i];
    const width = 0.024 + 0.235 * h;
    const crest = (up, back, w) => [
      0,
      headY + (0.346 + up) * ct - back * st,
      headZ - (0.364 + up) * st - back * ct,
      width * w,
      0.115 * w,
    ];
    horn(
      head,
      ['#bd2519', '#ef4815', '#ff8021', '#ffda37'],
      [
        crest(-0.064, -0.016, 0.72),
        crest(-0.014, 0, 1),
        crest(h * 0.27, 0.023, 0.91),
        crest(h * 0.63, 0.061, 0.71),
        crest(h * 0.87, 0.098, 0.4),
        crest(h * 0.989, 0.122, 0.16),
        crest(h, 0.14, 0),
      ],
      14,
    );
  }
}
if (fox) foxFace(head);
else dragonFace();

// The wing skin bows between three flexible ribs. A panel is pleated into
// the arcing frame so there is a distinct scallop in every rear silhouette.
function sail({ s, wing }) {
  const root = V(0.158 * s, 0.633, -0.174);
  const ribs = [
    [V(0.357 * s, 0.955, -0.263), V(0.689 * s, 0.702, -0.349)],
    [V(0.383 * s, 0.81, -0.241), V(0.512 * s, 0.495, -0.355)],
    [V(0.289 * s, 0.711, -0.23), V(0.291 * s, 0.428, -0.286)],
  ];
  const rib = (k, t) => {
    const [control, tip] = ribs[k];
    return root
      .clone()
      .multiplyScalar((1 - t) ** 2)
      .addScaledVector(control, 2 * t * (1 - t))
      .addScaledVector(tip, t * t);
  };
  const panel = (k, t, v, back) => {
    const roll = Math.sin(v * Math.PI);
    const f = t * (1 - 0.158 * roll * t ** 2);
    const p = rib(k, f).lerp(rib(k + 1, f), v);
    p.z -= roll * Math.sin(t * Math.PI) * 0.046 + (back ? 0.004 : -0.004);
    return p;
  };
  for (let k = 0; k < 2; k++) {
    for (const back of [false, true]) {
      patch(
        wing,
        (v, p, u) => {
          const velvet = C(k ? '#7935bc' : '#8d3dc4').lerp(C('#ef81de'), u * u);
          return velvet.multiplyScalar(0.56 + 0.44 * Math.sin(v * Math.PI));
        },
        12,
        7,
        (t, v) => panel(k, t, v, back),
        finish.sail,
        back ? s < 0 : s > 0,
      );
    }
    horn(
      wing,
      ['#ffbe6b', '#f98cc5', '#ef9ee3', '#ffbb6d'],
      line(14, (v) => [...panel(k, 1, v, false), 0.009]),
      7,
    );
    for (let i = 0; i < 3; i++) {
      const p = panel(k, 0.78 + 0.019 * i, 0.3 + 0.19 * i, true);
      puff(wing, '#deadfb', p.toArray(), [0.009, 0.014, 0.008], [-0.42, s * 0.31, s * 0.51], 7);
    }
  }
  for (let k = 0; k < ribs.length; k++) {
    const size = k ? 0.018 : 0.032;
    const ridge = ['#472384', '#7243c6', '#8447c7', '#c565e0'];
    horn(
      wing,
      ridge,
      line(14, (t) => [...rib(k, t), size * (1.13 - 0.66 * t)]),
      9,
    );
    const p = rib(k, 1);
    puff(wing, gold, p.toArray(), k ? [0.017, 0.02, 0.017] : [0.023, 0.026, 0.023], [], 9, 0, finish.gold);
  }
}

function dragonTail() {
  horn(
    tailBind,
    ['#13856a', '#2bb777', '#65ce56', '#bef264'],
    [
      [0, 0.4, -0.11, 0.15],
      [0, 0.368, -0.192, 0.15],
      [0.012, 0.327, -0.286, 0.131],
      [0.021, 0.306, -0.399, 0.106],
      [0.041, 0.297, -0.489, 0.088],
      [0.072, 0.307, -0.578, 0.069],
      [0.123, 0.343, -0.661, 0.052],
      [0.179, 0.397, -0.728, 0.031],
      [0.213, 0.422, -0.751, 0.012],
    ],
    18,
    finish.scales,
  );
  for (const [x, y, z, h] of [
    [0.006, 0.452, -0.275, 0.102],
    [0.022, 0.397, -0.405, 0.083],
    [0.053, 0.365, -0.531, 0.074],
    [0.114, 0.379, -0.637, 0.064],
  ]) {
    horn(
      tailBind,
      ['#dc4118', '#ff8227', '#ffdc49'],
      [
        [x, y - 0.052, z + 0.016, 0.042, 0.053],
        [x, y, z, 0.041, 0.068],
        [x, y + h * 0.6, z - 0.016, 0.031, 0.046],
        [x, y + h, z - 0.046, 0.013, 0.015],
        [x, y + h * 0.98, z - 0.068, 0],
      ],
      10,
    );
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const p = [
        [0.013 + s * 0.122, 0.34, -0.304],
        [0.021 + s * 0.101, 0.304, -0.407],
        [0.039 + s * 0.085, 0.304, -0.508],
        [0.083 + s * 0.063, 0.328, -0.597],
      ][i];
      puff(tailBind, '#c8ee59', p, [0.012, 0.024 - i * 0.002, 0.027 - i * 0.002], [], 8);
    }
  // A coral leaf tip glows yellow at the center without a light source.
  horn(
    tip,
    ['#cd3915', '#ff6d11', '#ff9d17', '#ffe34c'],
    [
      [0.137, 0.361, -0.697, 0.025],
      [0.178, 0.391, -0.732, 0.062],
      [0.209, 0.425, -0.756, 0.093, 0.085],
      [0.248, 0.478, -0.782, 0.084, 0.073],
      [0.268, 0.533, -0.791, 0.054, 0.057],
      [0.275, 0.575, -0.79, 0.031, 0.024],
      [0.271, 0.621, -0.774, 0],
    ],
    14,
  );
  for (const s of [-1, 1]) {
    horn(
      tip,
      ['#f34a1e', '#ff8c23', '#ffcd47'],
      [
        [0.164, 0.37, -0.712, 0.022],
        [0.197 + s * 0.019, 0.405, -0.765, 0.043],
        [0.246 + s * 0.062, 0.431, -0.807, 0.039],
        [0.258 + s * 0.079, 0.489, -0.841, 0.022],
        [0.263 + s * 0.075, 0.531, -0.835, 0],
      ],
      10,
    );
  }
  horn(
    tip,
    ['#fea218', '#ffdc28', '#fff28a'],
    [
      [0.18, 0.387, -0.773, 0],
      [0.214, 0.415, -0.811, 0.041, 0.031],
      [0.237, 0.451, -0.839, 0.047, 0.028],
      [0.253, 0.493, -0.853, 0.032, 0.021],
      [0.269, 0.535, -0.85, 0.014, 0.014],
      [0.264, 0.578, -0.82, 0],
    ],
    12,
  );
}

if (fox) foxTail(tailBind, sides);
else {
  for (const side of sides) sail(side);
  dragonTail();
}

// A wrap with a gold selvage, a trailing knot, and a sun medallion.
// The reverse clasp sits above the tail at the center of the play camera.
for (const top of [false, true]) {
  const fold = (u, v) => {
    const a = u * TAU,
      b = v * TAU;
    const x = (0.229 + 0.077 * Math.cos(b)) * Math.sin(a);
    const y = (top ? 0.761 : 0.698) + (top ? -0.026 : 0.018) * Math.sin(a) + 0.057 * Math.sin(b);
    const z = ((top ? 0.192 : 0.184) + 0.076 * Math.cos(b)) * Math.cos(a);
    return V(x, y, z);
  };
  patch(
    spine,
    (v) => {
      const tint = top ? C('#078490') : C('#035668');
      return tint.lerp(C(top ? '#5bd7bd' : '#13a7ab'), 0.52 + 0.45 * Math.sin(v * TAU));
    },
    36,
    12,
    fold,
    finish.weave,
  );
  if (!top)
    horn(
      spine,
      '#ffc552',
      line(42, (t) => [...fold(t, -0.102), 0.006]),
      6,
    );
}
puff(spine, gold, [0, 0.656, 0.254], [0.083, 0.083, 0.025], [], 16, 0, finish.gold);
puff(spine, ['#ae3b17', '#f27b1d'], [0, 0.657, 0.274], [0.069, 0.069, 0.016], [], 16);
function emblem(center, z, scale) {
  plate(
    spine,
    ['#ffcd40', '#fff9a5'],
    Array.from({ length: 10 }, (_, i) => {
      const r = (i % 2 ? 0.515 : 1) * scale;
      return [r * Math.sin((i * TAU) / 10), center + r * Math.cos((i * TAU) / 10)];
    }),
    z,
    0.007,
    0.003,
    finish.gold,
  );
}
emblem(0.656, 0.291, 0.053);
puff(spine, ocean, [0, 0.616, -0.227], [0.136, 0.128, 0.053], [], 18, 0, finish.weave);
puff(spine, gold, [0, 0.615, -0.271], [0.086, 0.086, 0.018], [], 18, 0, finish.gold);
puff(spine, ['#ea6513', '#b44317'], [0, 0.615, -0.279], [0.071, 0.071, 0.018], [], 18);
emblem(0.615, -0.299, 0.052);

const g = sculpt();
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
