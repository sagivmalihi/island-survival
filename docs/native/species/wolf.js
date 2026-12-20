// A wolf pup, the old cast's wolf on four legs: blue-grey coat with a darker blue saddle
// and spine, cream-white bib, muzzle and belly, navy points (ear backs, socks, tail tip),
// amber eyes, a navy nose. Big head with a flat face, forward eyes and a short thick
// muzzle, big ears, cheek and chest ruffs, thick legs on big paws, a full brush carried
// up. Friendly, never fierce. The reference animal for quadruped.js (see ANIMALS.md).
import { C, V, main, accent, trim, finish } from '../skin.js';
import { loft, on, decal, eye, nose, smile, ruff, ear, leg, paw, tail, mix, smooth } from '../quadruped.js';

// The old wolf's palette (git show main:docs/native/wolf.js), a touch deeper because the
// game's light lifts mid-tones. Shade with colour, never grey.
const coat = { deep: '#1b2552', saddle: '#2c3d74', flank: '#6178b5', light: '#8aa0d6' };
const cream = { white: '#fff6e4', shade: '#cbd5ef', cool: '#a9b8e0' };
const navy = { dark: '#141838', mid: '#26315c', light: '#3e5088' };
const lining = ['#a05c80', '#e89398', '#f6b897'];

// The trunk: a clearly darker saddle over the back with a deep stripe down the spine
// (what the camera behind sees), mid-blue flanks, a cream-white bib and belly.
function body(p, { theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(cream.white, cream.shade, smooth(2.9, 2.1, up) * 0.4 + smooth(0.05, -0.35, p.z) * 0.3);
  const saddle = smooth(1.45, 0.55, up) * (0.7 + 0.3 * smooth(0.36, 0.1, p.z));
  const spine = smooth(0.4, 0.08, up) * smooth(0.42, 0.28, p.z);
  return mix(coat.light, coat.flank, smooth(2.0, 1.2, up))
    .lerp(C(coat.saddle), saddle)
    .lerp(C(coat.deep), spine * 0.9);
}

// The head: blue-grey with a darker cap, cream-white muzzle and cheeks below.
function face(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(cream.white, cream.shade, smooth(1.6, 2.6, up) * 0.3 + smooth(3.5, 1.5, a) * 0.35);
  const cap = smooth(0.9, 0.15, up) * smooth(7, 4.5, a);
  return mix(coat.light, coat.flank, smooth(1.5, 0.6, up))
    .lerp(C(coat.saddle), cap * 0.75)
    .lerp(C(cream.cool), smooth(7, 9, a) * smooth(0.3, 0.9, up) * 0.45);
}

// The brush: coat on top, cream underneath, a navy tip all round.
function brush(p, { a, theta, pale }) {
  const tip = smooth(5.9, 7.0, a);
  if (pale) return mix(cream.white, cream.shade, smooth(3, 6, a) * 0.5).lerp(C(navy.mid), tip);
  return mix(coat.flank, coat.saddle, smooth(1.5, 0.3, Math.abs(theta))).lerp(C(navy.mid), tip);
}

// Ear backs: navy points with a wide pale rim, so the ears read from behind.
const earCoat = (v, p, u) =>
  mix(
    navy.mid,
    cream.shade,
    smooth(0.62, 0.86, Math.abs(Math.cos(u * 2 * Math.PI))) * (1 - smooth(0.66, 0.9, v)),
  ).lerp(C(navy.dark), smooth(0.78, 1, v));

// Legs: the trunk's coat where they leave the body, flank blue lower down, cream on the
// inside of the hind legs, then navy socks that fade in over a ragged edge. The front of
// the upper foreleg takes the colour of the bib behind it.
const ragged = (u) => Math.abs(((u * 7) % 1) - 0.5) * 2;
function limb(p, { t, u, pale }) {
  if (pale) return mix(navy.mid, navy.light, smooth(3.5, 4, t) * 0.6);
  const fore = p.z > 0,
    sock = fore ? 2.65 : 2.75;
  const inside = fore ? 0 : smooth(0.115, 0.07, Math.abs(p.x)) * smooth(1.1, 1.7, t);
  return body(p, { theta: Math.atan2(Math.abs(p.x) * 1.3, p.y - 0.55), pale: false })
    .lerp(C(coat.flank), smooth(1.2, 2.2, t) * 0.7)
    .lerp(C(cream.white), fore ? 0.8 * smooth(0.27, 0.34, p.z) * smooth(0.3, 0.45, p.y) : inside * 0.85)
    .lerp(C(navy.mid), smooth(sock - 0.5, sock - 0.05, t + 0.22 * ragged(u)));
}

const fur = { tile: main.fur, n: 6, k: 5 };

// Where the head sits: one offset moves the skull, ears, nose and Crown together.
const [hy, hz] = [-0.025, -0.03];
const head = ([y, z, ...rest]) => [y + hy, z + hz, ...rest];

export default {
  name: 'Wolf',
  skeleton: {
    hip: [0.6, -0.27],
    chest: [0.6, 0.02],
    neck: [0.7, 0.27],
    head: head([0.88, 0.42]),
    tail: [0.67, -0.46],
    tip: [0.93, -0.66],
    ear: [0.105, 1.0 + hy, 0.47 + hz],
    hind: { x: 0.125, hip: [0.6, -0.27], thigh: 0.26, shin: 0.28, hock: [0.17, -0.34], toe: -0.225 },
    fore: { x: 0.125, shoulder: [0.55, 0.24], arm: 0.24, fore: 0.27, wrist: [0.12, 0.27], toe: 0.355 },
    withers: [0.732, 0.15],
    saddle: 0.72,
    crown: { top: head([1.075, 0.5]), bridge: head([0.94, 0.66]) },
    rump: 0.7,
  },
  sculpt(r) {
    const { j } = r;
    // Rump to the back of the skull: a round rump, broad haunches, a slight dip behind
    // the withers, a tucked waist, a deep chest and a short thick neck.
    const trunk = loft(
      r.flesh,
      [
        [0.6, -0.52, 0, 0, 0, 2.4],
        [0.605, -0.505, 0.105, 0.065, 0.075, 2.4],
        [0.605, -0.47, 0.19, 0.09, 0.13, 2.4],
        [0.6, -0.39, 0.238, 0.105, 0.18, 2.35],
        [0.598, -0.28, 0.245, 0.108, 0.19, 2.3],
        [0.605, -0.16, 0.2, 0.1, 0.155, 2.3],
        [0.595, -0.04, 0.215, 0.118, 0.225, 2.15],
        [0.58, 0.08, 0.245, 0.15, 0.28, 2.0],
        [0.582, 0.17, 0.245, 0.152, 0.285, 1.85],
        [0.605, 0.26, 0.22, 0.138, 0.255, 1.75],
        [0.655, 0.325, 0.2, 0.122, 0.21, 1.75],
        [0.72, 0.355, 0.185, 0.112, 0.165, 1.8],
        [0.79, 0.385, 0.17, 0.102, 0.13, 1.9],
        [0.845, 0.41, 0.135, 0.085, 0.095, 2.0],
        [0.875, 0.435, 0.065, 0.045, 0.05, 2.0],
        [0.885, 0.45, 0, 0, 0, 2.0],
      ],
      body,
      {
        per: 4,
        around: 30,
        keel: 0.3,
        upright: 0.35,
        swell: [{ at: [0.45, -0.28], size: [0.17, 0.18], out: 0.03, down: 0.06 }],
      },
    );
    // Head: a round, wide skull with full cheeks, a flat face where the eyes sit and a
    // short thick muzzle. Cream rises up the cheeks.
    const skull = loft(
      j.Hood,
      [
        [0.905, 0.4, 0, 0, 0, 1.9],
        [0.91, 0.415, 0.098, 0.085, 0.082, 1.9],
        [0.912, 0.45, 0.165, 0.14, 0.138, 1.95],
        [0.91, 0.495, 0.2, 0.162, 0.165, 2.0],
        [0.902, 0.54, 0.212, 0.164, 0.175, 2.0],
        [0.893, 0.578, 0.2, 0.152, 0.172, 1.95],
        [0.882, 0.605, 0.168, 0.13, 0.158, 1.75],
        [0.873, 0.628, 0.135, 0.1, 0.132, 1.4],
        [0.866, 0.65, 0.118, 0.086, 0.11, 1.1],
        [0.861, 0.685, 0.11, 0.081, 0.1, 1.0],
        [0.86, 0.722, 0.102, 0.075, 0.09, 1.0],
        [0.861, 0.755, 0.082, 0.063, 0.074, 1.0],
        [0.863, 0.78, 0.053, 0.045, 0.049, 1.0],
        [0.865, 0.794, 0.024, 0.022, 0.024, 1.0],
        [0.866, 0.799, 0, 0, 0, 1.0],
      ].map(head),
      face,
      { per: 4, around: 32, square: 2.1 },
    );
    const face3 = on(skull),
      chest = on(trunk);
    for (const s of [1, -1]) {
      eye(j.Hood, decal(skull, 6.6, s * 0.95), {
        r: 0.048,
        wide: 0.92,
        color: '#ffb52e',
        rim: '#8a3c1c',
        ring: '#2a1530',
        lash: '#1a2048',
        brow: coat.saddle,
        tilt: 0.1,
      });
      ear(r.ear(s), s, [0.105, 1.0 + hy, 0.47 + hz], {
        height: 0.15,
        width: 0.088,
        depth: 0.025,
        lean: [0.22, 0.12],
        coat: earCoat,
        lining,
        tiles: [trim.fur, finish.fur],
      });
      smile(j.Hood, skull, s, [8.4, 13.7], (a) => 2.0 + 0.85 * smooth(9, 13.7, a), { up: 0.3, w: 0.006 });
      // Cheek ruff: broad locks sweeping back and out past the skull, so the head's
      // outline breaks from behind.
      ruff(
        j.Hood,
        (v) => mix(coat.light, cream.white, 0.2 + 0.5 * v),
        4,
        (k) => {
          const { p, n } = face3(4.1 - 0.5 * k, s * (1.35 + 0.9 * k), -0.01);
          const out = V(s, 0.35 - 1.0 * k, 0).normalize();
          return {
            root: p,
            tip: p
              .clone()
              .addScaledVector(out, 0.1)
              .add(V(0, 0, -0.035))
              .addScaledVector(n, 0.01),
            normal: V(0, 0.15, 1).addScaledVector(n, 0.35).normalize(),
            width: 0.1,
            lift: 0.05,
          };
        },
        fur,
      );
      // Haunch feathering: two locks falling over the back of the thigh.
      const hind = r.legs.find((l) => !l.fore && l.s === s);
      ruff(
        hind.weight,
        (v) => mix(coat.flank, coat.light, v * 0.6),
        2,
        (k) => {
          const root = hind.hip
            .clone()
            .lerp(hind.knee, 0.45 + 0.3 * k)
            .add(V(s * 0.06, 0, -0.095));
          return {
            root,
            tip: root.clone().add(V(s * 0.01, -0.12, -0.04)),
            normal: V(s, 0, -0.8).normalize(),
            width: 0.1,
          };
        },
        fur,
      );
    }
    // Darker fur on the crown, lying back between the ears, like the card's.
    ruff(
      j.Hood,
      (v) => mix(coat.saddle, coat.deep, v * 0.7),
      3,
      (k) => {
        const { p, n, along } = face3(4.8 - 0.6 * Math.abs(k - 0.5), (k - 0.5) * 0.6, 0);
        return {
          root: p,
          tip: p
            .clone()
            .addScaledVector(n, 0.012)
            .addScaledVector(along, -0.13)
            .add(V((k - 0.5) * 0.06, 0, 0)),
          normal: n,
          width: 0.095,
        };
      },
      fur,
    );
    nose(j.Hood, [0, 0.874 + hy, 0.79 + hz], 0.046, ['#130e23', '#242541', '#535078']);
    // Chest ruff: broad cream locks falling from the throat over the bib.
    ruff(
      r.flesh,
      (v) => mix(cream.white, cream.shade, v * 0.4),
      5,
      (k) => {
        const { p, n } = chest(11.2 - 0.6 * Math.abs(k - 0.5), Math.PI - (k - 0.5) * 1.6, 0);
        return {
          root: p,
          tip: p
            .clone()
            .addScaledVector(n, 0.025)
            .add(V(0, -0.12, 0.0)),
          normal: n,
          width: 0.13,
        };
      },
      { ...fur, tile: accent.fur },
    );
    for (const l of r.legs) {
      leg(
        l,
        limb,
        l.fore
          ? [
              [0, 0.04, 0.05, 0, 0.06],
              [1, 0.066, 0.074, 0, 0.03],
              [1.6, 0.074, 0.088, 0],
              [2, 0.067, 0.078, -0.005],
              [2.5, 0.06, 0.066, 0],
              [3, 0.058, 0.062, 0],
              [3.5, 0.06, 0.064, 0],
              [4, 0.064, 0.07, 0],
            ]
          : [
              [0, 0.03, 0.035, 0, 0.08],
              [1, 0.07, 0.075, 0.015, 0.05],
              [1.5, 0.094, 0.098, 0.005, 0.01],
              [2, 0.074, 0.084, 0.005],
              [2.5, 0.062, 0.074, -0.005],
              [3, 0.055, 0.06, -0.005],
              [3.5, 0.058, 0.062, 0],
              [4, 0.064, 0.07, 0],
            ],
        { sock: l.fore ? 2.65 : 2.75, top: 0.03, n: 10, tiles: [main.fur, trim.fur] },
      );
      paw(l, {
        len: 0.15,
        wide: 0.13,
        high: 0.08,
        color: [navy.mid, navy.light],
        claw: '#2a2540',
        pad: ['#65475b', '#3f2749'],
        tile: trim.fur,
      });
    }
    // The brush: full and thick (about the neck's width), carried up so the camera
    // behind sees its cream underside and navy tip; a few locks break its outline.
    const brushTail = on(
      tail(r, 'brush', brush, {
        path: [
          [0.62, -0.42],
          [0.69, -0.5],
          [0.78, -0.57],
          [0.88, -0.63],
          [0.97, -0.7],
          [1.03, -0.78],
        ],
        radius: 0.13,
      }),
    );
    ruff(
      r.tail,
      (v) => mix(coat.flank, coat.light, v * 0.5),
      4,
      (k, i) => {
        const { p, n, along } = brushTail(3 + 3.2 * k, (i % 2 ? -1 : 1) * 1.35, 0);
        return {
          root: p,
          tip: p.clone().addScaledVector(n, 0.03).addScaledVector(along, 0.14),
          normal: n,
          width: 0.11,
        };
      },
      fur,
    );
    ruff(
      r.tail,
      (v) => mix(navy.mid, navy.light, v * 0.6),
      3,
      (k) => {
        const { p, n, along } = brushTail(7.4, (k - 0.5) * 3, 0);
        return {
          root: p,
          tip: p.clone().addScaledVector(n, 0.015).addScaledVector(along, 0.1),
          normal: n,
          width: 0.1,
        };
      },
      { ...fur, tile: trim.fur },
    );
  },
  motion: {
    carry: { scamper: -0.55, gallop: -1.25, leap: -1.0, swim: -1.1 },
    scamper: { cycle: 0.34, duty: 0.3, lift: [0.12, 0.1], tail: 0.35 },
    gallop: { cycle: 0.32, duty: 0.21 },
    swim: { fold: [0.9, 0.45] },
  },
};
