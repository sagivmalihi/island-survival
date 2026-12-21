// An axolotl, the old cast's axolotl on four legs: bubblegum pink with a paler belly, a
// slightly deeper stripe down the back, three feathery coral-red gills on each side of a
// very wide flat head, big blue eyes set wide, a wide gentle smile and a soft blush. A
// long low body on short legs splayed to the sides with small stubby fingers, and a long
// tail with a tall see-through fin along its top and bottom. Smooth skin: the old
// axolotl's plain finish on the coat regions, its sail finish (light through it) on the
// gills and the fin. The low animal of the cast: it makes up for height with width,
// length, colour and its gill crown.
import { C, V, tau, patch, puff, horn, main, accent, trim, finish } from '../skin.js';
import { Euler, Quaternion } from 'three';
import { loft, on, decal, eye, smile, leg, chain, ease, mix, smooth } from '../quadruped.js';

// The old axolotl's palette (git show main:docs/native/axolotl.js), a touch deeper
// because the game's light lifts mid-tones. Shade with colour, never grey.
const pink = { deep: '#c8386c', back: '#e2557f', flank: '#f7809c', light: '#ff9db1' };
const belly = { pale: '#ffd8cb', shade: '#ffaeb0', warm: '#ffa0a8' };
const coral = { dark: '#cc1d48', base: '#ec3358', mid: '#ff5d70', tip: '#ffa585' };
const blush = '#ff2d5a';

// The trunk: a deeper pink stripe down the spine, pink flanks, a pale belly.
function body(p, { theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(belly.pale, belly.shade, smooth(2.6, 2.0, up) * 0.6);
  const stripe = smooth(0.42, 0.1, up);
  return mix(pink.light, pink.flank, smooth(1.9, 1.1, up))
    .lerp(C(pink.back), smooth(1.0, 0.45, up) * 0.8)
    .lerp(C(pink.deep), stripe * 0.85);
}

// The head: pink above with a deeper cap, pale throat and chin, a soft blush on each
// cheek below and behind the eye.
const cheeks = [V(0.192, 0.345, 0.56), V(-0.192, 0.345, 0.56)];
function face(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(belly.pale, belly.shade, smooth(2.4, 1.9, up) * 0.5);
  let c = mix(pink.light, pink.flank, smooth(1.8, 1.1, up))
    .lerp(C(pink.back), smooth(0.9, 0.2, up) * smooth(7.5, 4, a) * 0.6)
    .lerp(C('#ffb9c6'), smooth(6.5, 8.5, a) * smooth(0.5, 1.4, up) * 0.6);
  for (const k of cheeks) c = c.lerp(C(blush), 0.8 * Math.exp(-((p.distanceTo(k) / 0.042) ** 2)));
  return c;
}

// The tail: pink above, pale below, a deep line along the top.
function tailCoat(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(belly.pale, belly.shade, 0.3 + 0.3 * smooth(2, 6, a));
  return mix(pink.light, pink.flank, smooth(1.6, 0.9, up))
    .lerp(C(pink.back), smooth(0.9, 0.35, up) * 0.8)
    .lerp(C(pink.deep), smooth(0.4, 0.1, up) * 0.6 * smooth(6, 2, a));
}

// The legs: the trunk's colour where they leave the body, then flank pink.
function limb(p, { t }) {
  return body(p, { theta: Math.atan2(Math.abs(p.x) * 1.2, p.y - 0.27), pale: false }).lerp(
    C(pink.flank),
    smooth(1, 2.2, t) * 0.6,
  );
}

// One feathery gill: a coral stalk from `root` along `dir` (bending by `curl`), with
// leaf-like filaments on both sides lying in the plane facing `face`, so a child sees a
// fern from the front and from behind. Bound by `bind` (the gill joint beyond the root).
function gill([head, joint], root, dir, len, { face: N = V(0, -0.4, 1), curl = V(0, 0, 0), lobes = 7 } = {}) {
  const d = dir.clone().normalize();
  // The head holds the root; past it the gill's own joint carries it.
  const bind = (q) => {
    const w = smooth(0.01, 0.06, q.distanceTo(root));
    return w <= 0 ? [head, 0, 0] : [head, joint, w];
  };
  const point = (t) =>
    root
      .clone()
      .addScaledVector(d, len * t)
      .addScaledVector(curl, t * t);
  const tangent = (t) =>
    point(Math.min(1, t + 0.01))
      .sub(point(Math.max(0, t - 0.01)))
      .normalize();
  horn(
    bind,
    [coral.base, coral.mid, coral.mid],
    Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      const r = 0.015 * (1 - 0.55 * t) * (i === 8 ? 0.4 : 1);
      return [...point(t).toArray(), r, r];
    }),
    10,
    trim.sail,
  );
  for (let i = 0; i < lobes; i++) {
    const t = 0.06 + (0.9 * i) / (lobes - 1);
    const base = point(t),
      along = tangent(t);
    const plane = N.clone()
      .sub(along.clone().multiplyScalar(N.dot(along)))
      .normalize();
    const side = plane.clone().cross(along).normalize();
    const size = 0.055 + 0.03 * Math.sin(Math.PI * (0.15 + 0.7 * (i / (lobes - 1))));
    for (const k of [1, -1]) {
      const out = side.clone().multiplyScalar(k).multiplyScalar(0.8).addScaledVector(along, 0.6).normalize();
      horn(
        bind,
        [coral.base, coral.mid, coral.tip],
        Array.from({ length: 6 }, (_, j) => {
          const s = j / 5;
          const q = base
            .clone()
            .addScaledVector(out, size * s)
            .addScaledVector(along, 0.012 * s * s);
          const w = 0.016 * Math.sin(Math.PI * Math.min(0.92, 0.12 + s)) + 0.002;
          return [...q.toArray(), 0.004 + 0.002 * (1 - s), w * (j === 5 ? 0.3 : 1)];
        }),
        5,
        trim.sail,
        plane.toArray(),
      );
    }
  }
}

// A see-through fin along the tail's top (dir 1) or bottom (dir -1): a thin lens rising
// from inside the tail to its edge, `height(v)` above the tail's line `line(z)`. Pink at
// the root, pale in the middle, a deeper pink rim along the edge that the camera behind
// sees as a line along the tail.
function fin(bind, line, from, to, height, dir) {
  const rise = (u) => Math.sin(u * Math.PI) ** 2; // 0 at the root, 1 at the edge
  patch(
    bind,
    (v, p, u) =>
      mix(pink.flank, '#ffc4cf', smooth(0.05, 0.6, rise(u))).lerp(
        C(pink.back),
        smooth(0.86, 1, rise(u)) * 0.8,
      ),
    10,
    30,
    (u, v) => {
      const z = from + (to - from) * v;
      const h = height(v) + 0.02;
      const a = u * tau;
      const c = line(z) + dir * (h / 2 - 0.02);
      return V(0.009 * Math.sin(a) * smooth(0.02, 0.05, h) * dir, c - dir * (h / 2) * Math.cos(a), z);
    },
    main.sail,
    true,
  );
}

// A small hand flat on the ground: a soft palm and stubby fingers fanned forward and
// out, their tips a little off the ground so the pad is the palm.
function hand(l, fingers) {
  const x = l.toe.x,
    z = l.ankle.z + 0.012,
    s = l.s;
  const w = l.weight;
  puff(w, [pink.flank, pink.light], [x, 0.02, z], [0.048, 0.02, 0.042], [], 12, -0.2, main.plain);
  for (let i = 0; i < fingers; i++) {
    const f = i / (fingers - 1);
    const ang = s * (-0.55 + 1.35 * f);
    const dir = V(Math.sin(ang), 0, Math.cos(ang));
    const len = 0.05 + 0.012 * Math.sin(Math.PI * f);
    const start = V(x, 0.024, z).addScaledVector(dir, 0.03);
    horn(
      w,
      [pink.flank, pink.light, '#ffc0c8'],
      Array.from({ length: 5 }, (_, j) => {
        const t = j / 4;
        const p = start
          .clone()
          .addScaledVector(dir, len * t)
          .add(V(0, 0.004 * Math.sin(Math.PI * t) - 0.004 * t, 0));
        const r = 0.0125 * (1 - 0.2 * t) * (j === 4 ? 0.55 : 1);
        return [...p.toArray(), r, r * 0.85];
      }),
      7,
      main.plain,
      [0, 1, 0],
    );
  }
}

// The gills: [joint, root, direction, length, curl] for the upper, middle and lower stalk
// on the left (mirrored on the right). Each sways on its own joint at its root, and all
// three on the gill crown joint (EarL/EarR) that the kit's clips tilt back at speed.
const gills = [
  ['GillA', [0.205, 0.43, 0.3], [0.7, 0.75, -0.3], 0.2, [0.02, 0, -0.04]],
  ['GillB', [0.235, 0.37, 0.31], [1, 0.18, -0.32], 0.22, [0, 0.05, -0.04]],
  ['GillC', [0.225, 0.3, 0.32], [1, -0.32, -0.28], 0.19, [0, 0.06, -0.03]],
];

// Motion. A sprawling salamander walk: the shoulders and hips swing opposite ways, so the
// spine bends side to side and each girdle carries its stance leg back; the bend runs on
// down the tail. LF and RH land at t = 0 (the left shoulder and the right hip forward),
// RF and LH at 0.5. Cycle 0.26 s at 4.5 m/s: 1.17 m a cycle, each paw planted 0.35 m.
const wave = (t, phase = 0) => Math.cos(tau * (t - phase));
const sine = (t, k = 1, phase = 0) => Math.sin(tau * (k * t - phase));
const still = { root: 0, chest: 0, neck: 0, head: 0, tail: 0, tip: 0 };
// The gills' own sway (yaw, + sweeps a left gill back), per gill: amplitude and phase.
const gillLife = (clip, t) => {
  const back = { Idle: 0, Scamper: 0.3, Leap: 0.35, Swim: 0.55 }[clip] ?? 0;
  const amp = { Idle: 0.12, Scamper: 0.1, Leap: 0.08, Swim: 0.16 }[clip] ?? 0;
  const k = clip === 'Scamper' ? 2 : clip === 'Idle' ? 2 : 1;
  const out = {};
  gills.forEach(([name], i) => {
    const sway = amp * sine(t, k, 0.12 * i);
    const flap = clip === 'Leap' ? back * smooth(0.05, 0.4, t) : back;
    out[name + 'L'] = [0.4 * sway, flap + sway, 0];
    out[name + 'R'] = [0.4 * sway, -flap - sway, 0];
  });
  return out;
};

const frac = (x) => x - Math.floor(x);
const turn = (x, y, z) => new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ'));
// Scamper: when each paw lands (LF and RH at 0, RF and LH at 0.5) and how long it stays.
const landing = { LF: 0, RH: 0, RF: 0.5, LH: 0.5 },
  duty = 0.3;
// Leap: each pair's offset from its bind position [t, out, up, forward, paw roll]: planted
// in the crouch, pushing off, spread wide like a starfish over the top, then reaching
// down for the ground.
const leapFore = ease([
  [0, 0, 0, 0, 0],
  [0.14, 0.02, 0.05, -0.04, 0.1],
  [0.36, 0.13, 0.11, 0.07, 0.55],
  [0.72, 0.13, 0.1, 0.08, 0.55],
  [1, 0.03, 0.03, 0.05, 0.1],
]);
const leapHind = ease([
  [0, 0, 0, 0, 0],
  [0.14, 0.02, 0.04, -0.07, 0.1],
  [0.36, 0.13, 0.1, -0.06, 0.55],
  [0.72, 0.13, 0.09, -0.05, 0.55],
  [1, 0.03, 0.03, -0.02, 0.1],
]);

function pose(clip, t, frame, r) {
  const gl = gillLife(clip, t);
  if (clip === 'Scamper') {
    // Each paw swings forward on an arc out to the side, as a sprawling leg does.
    for (const l of r.legs) {
      const lam = frac(t - landing[l.id]);
      if (lam < duty) continue;
      const g = frame.legs[l.id];
      g.W = g.W.clone().add(V(l.s * 0.06 * Math.sin((Math.PI * (lam - duty)) / (1 - duty)) ** 2, 0, 0));
    }
    const c = wave(t);
    return {
      Root: [0, 0.15 * c, 0],
      Chest: [0, -0.33 * c, 0],
      Neck: [0, 0.09 * c, 0],
      Hood: [0, 0.06 * c, 0],
      Tail: [0, 0.2 * wave(t, 0.1), 0],
      Tip: [0, 0.3 * wave(t, 0.22), 0],
      TailEnd: [0, 0.35 * wave(t, 0.34), 0],
      ...gl,
    };
  }
  if (clip === 'Swim') {
    // The legs pressed back along the body, paws turned back, fluttering a little.
    for (const l of r.legs) {
      const f = 0.012 * sine(t, 1, l.fore ? 0 : 0.3);
      frame.legs[l.id] = l.fore
        ? { W: V(l.s * 0.3, 0.2 + f, -0.05), Q: turn(0.1, l.s * (Math.PI - 0.35), 0) }
        : { W: V(l.s * 0.28, 0.19 + f, -0.49), Q: turn(0.1, l.s * (Math.PI - 0.25), 0) };
    }
    return { TailEnd: [0, 0.6 * sine(t, 1, 0.45), 0], ...gl };
  }
  if (clip === 'Leap') {
    for (const l of r.legs) {
      const [out, up, fwd, roll] = (l.fore ? leapFore : leapHind)(t);
      frame.legs[l.id] = { W: l.ankle.clone().add(V(l.s * out, up, fwd)), Q: turn(0, 0, l.s * roll) };
    }
    return { TailEnd: [0.25 * smooth(0.1, 0.5, t), 0, 0], ...gl };
  }
  if (clip === 'Idle') return { TailEnd: [0, 0.28 * sine(t, 1, 0.25) * sine(t, 1, 0) * 2, 0], ...gl };
  return gl;
}

export default {
  name: 'Axolotl',
  skeleton: {
    hip: [0.26, -0.27],
    chest: [0.27, 0.05],
    neck: [0.3, 0.2],
    head: [0.33, 0.26],
    tail: [0.26, -0.48],
    tip: [0.24, -0.8],
    ear: [0.2, 0.37, 0.31], // the gill crown (EarL/EarR): the kit's clips tilt it back
    hind: { x: 0.29, hip: [0.22, -0.27], thigh: 0.14, shin: 0.13, hock: [0.06, -0.24], toe: -0.165 },
    fore: { x: 0.29, shoulder: [0.23, 0.17], arm: 0.13, fore: 0.13, wrist: [0.06, 0.2], toe: 0.275 },
    withers: [0.42, 0.02],
    saddle: 0.72,
    // The head is flat, so the classic head's eye-to-crown height cannot fit both: the hat
    // rests a little above the skull on the gill crown, the glasses sit low on the snout.
    crown: { top: [0.5, 0.35], bridge: [0.403, 0.62] },
    rump: 0.6,
    blend: [0.2, 0.08, 0.05], // a long soft bend between the hips and the shoulders
    joints: [
      ...gills.map(([name, root]) => [name + '*', 'Ear*', root]),
      ['TailEnd', 'Tip', [0, 0.222, -1.06]],
    ],
  },
  sculpt(r) {
    const { j, p } = r;
    // Tail base to the back of the head: a long, low, round-shouldered body.
    loft(
      r.flesh,
      [
        [0.255, -0.56, 0, 0, 0, 2.0],
        [0.255, -0.545, 0.08, 0.07, 0.07, 2.0],
        [0.258, -0.5, 0.135, 0.105, 0.1, 2.0],
        [0.262, -0.42, 0.175, 0.13, 0.125, 2.0],
        [0.266, -0.31, 0.195, 0.143, 0.142, 2.05],
        [0.27, -0.19, 0.198, 0.146, 0.152, 2.05],
        [0.272, -0.06, 0.205, 0.15, 0.158, 2.05],
        [0.275, 0.06, 0.205, 0.15, 0.155, 2.05],
        [0.28, 0.16, 0.198, 0.146, 0.145, 2.05],
        [0.29, 0.23, 0.18, 0.125, 0.122, 2.0],
        [0.3, 0.29, 0.15, 0.1, 0.1, 2.0],
        [0.31, 0.33, 0.09, 0.06, 0.06, 2.0],
        [0.312, 0.345, 0, 0, 0, 2.0],
      ],
      body,
      {
        per: 4,
        around: 30,
        tiles: [main.plain, accent.plain],
        swell: [
          { at: [0.17, -0.27], size: [0.09, 0.11], out: 0.012, down: 0.006 },
          { at: [0.18, 0.17], size: [0.09, 0.1], out: 0.01, down: 0.006 },
        ],
      },
    );
    // The head: very wide and flat, widest at the gills, a broad rounded snout.
    const skull = loft(
      j.Hood,
      [
        [0.33, 0.235, 0, 0, 0, 1.9],
        [0.334, 0.25, 0.15, 0.095, 0.09, 1.9],
        [0.338, 0.285, 0.222, 0.12, 0.112, 1.95],
        [0.34, 0.335, 0.252, 0.128, 0.118, 2.0],
        [0.339, 0.395, 0.262, 0.13, 0.12, 2.0],
        [0.336, 0.455, 0.256, 0.126, 0.116, 2.0],
        [0.332, 0.51, 0.238, 0.114, 0.106, 2.0],
        [0.327, 0.556, 0.205, 0.096, 0.092, 2.0],
        [0.322, 0.592, 0.158, 0.072, 0.072, 2.0],
        [0.32, 0.616, 0.095, 0.045, 0.046, 2.0],
        [0.32, 0.626, 0, 0, 0, 2.0],
      ],
      face,
      { per: 4, around: 36, square: 2.4, tiles: [main.plain, accent.plain] },
    );
    for (const s of [1, -1]) {
      eye(j.Hood, decal(skull, 6.6, s * 0.85), {
        r: 0.042,
        wide: 0.95,
        color: '#3fc6f5',
        rim: '#24317e',
        ring: '#1b2350',
        lash: '#3a1430',
        brow: pink.deep,
        tilt: 0.05,
      });
      smile(j.Hood, skull, s, [6.4, 10], (a) => 1.78 + 0.35 * smooth(6.4, 10, a), {
        up: 0.25,
        w: 0.006,
        color: '#8c2a4c',
      });
      // Nostrils: two small dark dots on top of the snout.
      puff(j.Hood, '#b23d63', [s * 0.05, 0.378, 0.605], [0.007, 0.005, 0.006], [], 7, 0, finish.plain);
      // The gills: three feathery stalks a side fanning up, out and down.
      for (const [name, root, dir, len, curl] of gills)
        gill(
          [j.Hood, j[name + (s > 0 ? 'L' : 'R')]],
          V(s * root[0], root[1], root[2]),
          V(s * dir[0], dir[1], dir[2]),
          len,
          {
            curl: V(s * curl[0], curl[1], curl[2]),
          },
        );
    }
    for (const l of r.legs) {
      leg(
        l,
        limb,
        [
          [0, 0.05, 0.055, 0, 0.17],
          [0.6, 0.056, 0.058, 0, 0.07],
          [1, 0.056, 0.056, 0, 0.01],
          [1.5, 0.054, 0.053, 0, -0.025],
          [2, 0.05, 0.049, 0, -0.03],
          [2.5, 0.044, 0.043, 0, -0.012],
          [3, 0.037, 0.037, 0],
          [4, 0.028, 0.028, 0],
        ],
        { sock: 9, top: 0.03, n: 10, tiles: [main.plain, main.plain] },
      );
      hand(l, l.fore ? 4 : 5);
    }
    // The tail: round at the base, flattening to a blade, with a tall fin above and a
    // lower one below.
    const tailLine = [
      [0.262, -0.4, 0, 0, 0, 1.9],
      [0.262, -0.43, 0.1, 0.095, 0.09, 1.9],
      [0.259, -0.5, 0.13, 0.112, 0.105, 1.9],
      [0.254, -0.6, 0.112, 0.104, 0.095, 1.9],
      [0.246, -0.72, 0.086, 0.09, 0.08, 1.9],
      [0.236, -0.85, 0.062, 0.074, 0.065, 1.9],
      [0.226, -0.98, 0.042, 0.056, 0.048, 1.9],
      [0.217, -1.1, 0.026, 0.038, 0.032, 1.9],
      [0.21, -1.2, 0.012, 0.02, 0.018, 1.9],
      [0.207, -1.25, 0, 0, 0, 1.9],
    ];
    // Three tail joints, so the bend runs down the tail.
    const swing = chain(
      [
        [j.Tail, p('Tail')],
        [j.Tip, p('Tip')],
        [j.TailEnd, p('TailEnd')],
      ],
      V(0, 0.205, -1.4),
      [0.09, 0.08],
    );
    const tl = loft(swing, tailLine, tailCoat, {
      per: 3,
      around: 22,
      back: true,
      tiles: [main.plain, accent.plain],
    });
    const top = on(tl);
    const at = (z, theta) => {
      // the knot index for z, by bisection on the centre line
      let lo = 0,
        hi = tailLine.length - 1;
      for (let i = 0; i < 30; i++) {
        const m = (lo + hi) / 2;
        if (tl.section(m, 0).z > z) lo = m;
        else hi = m;
      }
      return top(lo, theta).p;
    };
    // Both fins rise from the tail, stay tall along it and round off together past its
    // end into a paddle.
    const end = (v) => Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.6) / 0.4) ** 2));
    fin(
      swing,
      (z) => at(z, 0).y,
      -0.46,
      -1.34,
      (v) => 0.14 * smooth(0, 0.4, v) ** 0.8 * end(v),
      1,
    );
    fin(
      swing,
      (z) => at(z, Math.PI).y,
      -0.62,
      -1.34,
      (v) => 0.1 * smooth(0, 0.35, v) ** 0.8 * end(v),
      -1,
    );
  },
  motion: {
    carry: { scamper: 0, leap: -0.2, swim: -0.5 },
    scamper: {
      kind: 'sprawl',
      cycle: 0.26,
      duty: 0.3,
      lift: [0.085, 0.075],
      fold: [
        [0.3, 0.5, 0],
        [0.3, 0.4, 0],
      ],
      reach: [-0.02, -0.03],
      bob: 0.008,
      lean: 0,
      neck: 0.04,
      head: -0.04,
      tail: 0,
      sway: still,
    },
    // No gallop: legs this short cannot plant far enough for a faster gait without foot
    // slide, so Scamper is its run and the water is where it is fast.
    gallop: false,
    // Swim: the tail and spine drive it (the legs are pressed back in pose()).
    swim: { sway: { root: 0.08, chest: -0.12, neck: 0.04, head: 0.02, tail: 0.45, tip: 0.6 } },
    pose,
  },
  ao: { y: 0.3, scale: 0.36 },
};
