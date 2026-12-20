// A bunny kit, the old cast's bunny on four legs: a lilac-pink coat with a deeper lilac
// saddle over a high round rump, a cream-pink belly, chest and muzzle, very long ears
// with a pink lining, a small pink nose over two small front teeth, big purple eyes and a
// soft blush, a round white pom-pom tail. Round body, big head, short forelegs, long
// strong hind legs on big hind feet. It hops. See ANIMALS.md and species/wolf.js.
import * as T from 'three';
import { C, V, tau, patch, puff, horn, main, accent, trim, finish } from '../skin.js';
import { loft, on, decal, eye, nose, ruff, leg, paw, chain, mix, smooth } from '../quadruped.js';

// The old bunny's palette (git show main:docs/native/bunny.js), pinker and deeper,
// because the game's light lifts mid-tones. Shade with colour, never grey.
const coat = { deep: '#a05ab6', saddle: '#bf78ca', flank: '#dc9cdc', light: '#f2bae8' };
const cream = { white: '#fff4f7', shade: '#f3d6ec', cool: '#e6c4ec' };
const sock = { base: '#f8dbe9', toe: '#fff2f6' };
const pink = { dark: '#d0507e', mid: '#ff8fae', light: '#ffc6d2' };
const blushColour = '#ff8fb5';

// The trunk: a deeper lilac saddle and spine over the back and the high rump (what the
// camera behind sees), lighter lilac-pink flanks, a cream-pink belly and chest.
function body(p, { theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(cream.white, cream.shade, smooth(2.9, 2.1, up) * 0.5 + smooth(0.0, -0.3, p.z) * 0.2);
  const saddle = smooth(1.4, 0.5, up) * (0.65 + 0.35 * smooth(0.2, -0.2, p.z));
  const spine = smooth(0.38, 0.06, up) * smooth(0.3, 0.05, p.z);
  return mix(coat.light, coat.flank, smooth(2.1, 1.2, up))
    .lerp(C(coat.saddle), saddle)
    .lerp(C(coat.deep), spine * 0.7);
}

// Where the blush sits (left side; mirrored), set once the eyes are placed.
let blushAt = V(0.12, 0.6, 0.45);

// The head: lilac-pink with a deeper cap, a cream lower face, a soft pink blush on each
// cheek below the eye.
function face(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  const blush = Math.exp(-(V(Math.abs(p.x), p.y, p.z).distanceToSquared(blushAt) / 0.0028));
  if (pale)
    return mix(cream.white, cream.shade, smooth(1.4, 2.6, up) * 0.4).lerp(C(blushColour), blush * 0.6);
  const cap = smooth(0.95, 0.15, up) * smooth(7, 3.5, a);
  return mix(coat.light, coat.flank, smooth(1.6, 0.7, up))
    .lerp(C(coat.saddle), cap * 0.7)
    .lerp(C(blushColour), blush * 0.65);
}

// Legs: the trunk's coat where they leave the body, a pale inside to the hind legs, then
// pale socks that fade in over a ragged edge.
const ragged = (u) => Math.abs(((u * 7) % 1) - 0.5) * 2;
function limb(p, { t, u, pale }) {
  if (pale) return mix(sock.base, sock.toe, smooth(3.4, 4, t));
  const fore = p.z > 0,
    at = fore ? 2.6 : 2.3;
  const inside = fore ? 0 : smooth(0.13, 0.08, Math.abs(p.x)) * smooth(1.2, 1.8, t);
  return body(p, { theta: Math.atan2(Math.abs(p.x) * 1.3, p.y - 0.44), pale: false })
    .lerp(C(coat.flank), smooth(1.2, 2.2, t) * 0.5)
    .lerp(C(cream.white), fore ? 0.75 * smooth(0.27, 0.34, p.z) * smooth(0.22, 0.36, p.y) : inside * 0.8)
    .lerp(C(sock.base), smooth(at - 0.5, at - 0.05, t + 0.22 * ragged(u)));
}

// A long rabbit ear on its own joint: narrow where it leaves the skull, widest a little
// below the middle, a rounded tip; cupped, the pink lining facing forward and a little
// out, the lilac back darkening toward the tip with a pale rim. One surface in two bands
// (lining, coat) that share their edge, so there is no seam and no gap. Built as the left
// ear and mirrored by s.
function longEar(bind, s, [bx, by, bz], { len, wide, thick, cup, lean, twist, bend }) {
  const q = new T.Quaternion().setFromEuler(new T.Euler(-lean[1], 0, -lean[0]));
  const turn = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), twist);
  const width = (v) =>
    v < 0.72
      ? wide * (0.5 + 0.5 * Math.sin((Math.PI / 2) * Math.min(1, v / 0.45)) - 0.06 * smooth(0.45, 0.72, v))
      : wide * 0.94 * Math.sqrt(Math.max(0, 1 - ((v - 0.72) / 0.28) ** 2));
  const point = (a, v) => {
    const w = width(v),
      c = Math.cos(a);
    const t = thick * (1 - 0.45 * v) * (v > 0.97 ? 0.3 : 1);
    const hollow = cup * Math.sin(Math.PI * Math.min(1, v / 0.9)) ** 0.7;
    const local = V(w * c, -0.05 + (len + 0.05) * v, t * Math.sin(a) - hollow * (1 - c * c));
    local.applyQuaternion(turn);
    local.x += bend[0] * v * v;
    local.z -= bend[1] * v * v;
    return local
      .applyQuaternion(q)
      .add(V(bx, by, bz))
      .multiply(V(s, 1, 1));
  };
  // a runs round the section: 0 the outer rim, PI/2 the front (lining), PI the inner rim.
  const rim = 0.42;
  const front = (u) => rim + (Math.PI - 2 * rim) * u,
    back = (u) => Math.PI - rim + (Math.PI + 2 * rim) * u;
  patch(
    bind,
    (v, p, u) => {
      const edge = Math.abs(Math.cos(front(u)));
      return mix(pink.light, pink.mid, smooth(0.1, 0.55, v) * (1 - 0.7 * edge) * smooth(1, 0.8, v));
    },
    12,
    20,
    (u, v) => point(front(u), v),
    finish.fur,
    s > 0,
  );
  patch(
    bind,
    (v, p, u) => {
      const rimness = smooth(0.8, 0.98, Math.abs(Math.cos(back(u))));
      return mix(coat.flank, coat.saddle, smooth(0.0, 0.5, v) * 0.6)
        .lerp(C(coat.deep), smooth(0.68, 0.98, v) * 0.75)
        .lerp(C(cream.white), rimness * 0.6 * (1 - smooth(0.8, 0.98, v)));
    },
    16,
    20,
    (u, v) => point(back(u), v),
    main.fur,
    s > 0,
  );
}

// A cotton-ball tail: a round puff with soft lumps, bound to the Tail joint alone so it
// flicks as one piece and hides with the stock tail.
function pompom(bind, [y, z], r) {
  patch(
    bind,
    (v, p) => mix(cream.shade, cream.white, 0.35 + 0.65 * smooth(y - r, y + r * 0.4, p.y)),
    26,
    16,
    (u, v) => {
      const a = tau * u,
        b = Math.PI * (v - 0.5);
      const k =
        r *
        (1 +
          0.09 * Math.cos(6 * a + 1.3 * b) * Math.cos(5 * b) * Math.cos(b) ** 2 +
          0.04 * Math.sin(9 * b + 2 * a));
      return V(k * Math.cos(b) * Math.sin(a), y + k * Math.sin(b), z + k * Math.cos(b) * Math.cos(a) * 0.92);
    },
    accent.fur,
  );
}

// The whisker pads: two round cream puffs side by side under the nose, the bunny's
// muzzle. pad(x, y) is the point on the left pad's surface in front of (x, y).
const padC = [0.034, 0.608, 0.535],
  padR = [0.052, 0.042, 0.046];
function padPoint(x, y, out = 0) {
  const dx = (Math.abs(x) - padC[0]) / padR[0],
    dy = (y - padC[1]) / padR[1];
  const f = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
  const p = V(x, y, padC[2] + padR[2] * f);
  const n = V((Math.sign(x) * dx) / padR[0], dy / padR[1], f / padR[2]).normalize();
  return p.addScaledVector(n, out);
}

// The trunk's skin. The kit's r.flesh splits the spine with planes that bisect the bones;
// with almost no neck the Neck plane lies nearly flat and reaches back over the top of the
// back, so the back kinked when the neck moved. Here the spine splits on upright planes
// across the body (Root, Chest, then Neck and Hood just under the skull), and the skin over
// each shoulder and haunch is shared with that leg's upper bone as in r.flesh.
function trunkWeights(r) {
  const { j, p, legs } = r;
  const at = (z) => V(0, 0.45, z);
  const spine = chain(
    [
      [j.Root, at(-0.7)],
      [j.Root, at(p('Root').z)],
      [j.Chest, at(p('Chest').z)],
      [j.Neck, at(0.26)],
      [j.Hood, at(0.33)],
    ],
    at(0.5),
    [0.001, 0.15, 0.04, 0.03],
  );
  return (q) => {
    const [a, b, t] = spine(q);
    let f = 0,
      leg = null;
    for (const l of legs) {
      const d = q.clone().sub(l.hip);
      const g =
        (l.fore ? 0.6 : 0.75) *
        smooth(0, 0.07, l.s * q.x) *
        smooth(-0.03, -0.16, d.y) *
        Math.exp(-((d.z / (l.fore ? 0.13 : 0.16)) ** 2));
      if (g > f) [f, leg] = [g, l];
    }
    if (!leg) return [a, b, t];
    const w = new Map();
    const put = (i, x) => w.set(i, (w.get(i) ?? 0) + x);
    put(a, (1 - t) * (1 - f));
    put(b, t * (1 - f));
    put(j[leg.names[0]], f);
    const [[i1, w1], [i2, w2] = [0, 0]] = [...w].sort((x, y) => y[1] - x[1]);
    return [i1, i2, w2 / (w1 + w2)];
  };
}

// A bump from 0 to 1 and back over [c - w, c + w], exactly 0 outside it.
const bump = (t, c, w) => (Math.abs(t - c) < w ? Math.sin((Math.PI * (t - c + w)) / (2 * w)) ** 2 : 0);

const fur = { tile: main.fur, n: 6, k: 5 };
const earBase = [0.075, 0.83, 0.33];

export default {
  name: 'Bunny',
  skeleton: {
    hip: [0.47, -0.24],
    chest: [0.42, 0.05],
    neck: [0.5, 0.22],
    head: [0.66, 0.22],
    tail: [0.57, -0.455],
    tip: [0.6, -0.54],
    ear: earBase,
    hind: { x: 0.15, hip: [0.47, -0.24], thigh: 0.23, shin: 0.27, hock: [0.21, -0.38], toe: -0.21 },
    fore: { x: 0.115, shoulder: [0.4, 0.21], arm: 0.2, fore: 0.2, wrist: [0.085, 0.27], toe: 0.34 },
    withers: [0.6, 0.1],
    saddle: 0.75,
    crown: { top: [0.85, 0.33], bridge: [0.74, 0.5] },
    rump: 0.65,
  },
  sculpt(r) {
    const { j } = r;
    const flesh = trunkWeights(r);
    // Rump to the back of the skull: a high round rump over broad haunches, the back
    // sloping down to the shoulders, a round belly, a deep chest, almost no neck.
    const trunk = loft(
      flesh,
      [
        [0.47, -0.505, 0, 0, 0, 2.3],
        [0.47, -0.493, 0.12, 0.13, 0.13, 2.3],
        [0.46, -0.465, 0.2, 0.21, 0.21, 2.3],
        [0.4525, -0.415, 0.245, 0.2725, 0.2725, 2.3],
        [0.45, -0.34, 0.27, 0.31, 0.31, 2.3],
        [0.45, -0.25, 0.27, 0.315, 0.315, 2.25],
        [0.4525, -0.15, 0.25, 0.2875, 0.2875, 2.15],
        [0.4475, -0.05, 0.23, 0.2475, 0.2475, 2.05],
        [0.425, 0.05, 0.215, 0.225, 0.225, 1.9],
        [0.4025, 0.15, 0.205, 0.2125, 0.2125, 1.75],
        [0.4025, 0.235, 0.185, 0.1925, 0.1925, 1.7],
        [0.43, 0.29, 0.165, 0.16, 0.16, 1.75],
        [0.505, 0.325, 0.135, 0.095, 0.095, 1.85],
        [0.58, 0.34, 0.09, 0.04, 0.04, 1.95],
        [0.58, 0.345, 0, 0, 0, 2.0],
      ],
      body,
      {
        per: 4,
        around: 30,
        keel: 0.25,
        upright: 0.35,
        swell: [{ at: [0.3, -0.28], size: [0.17, 0.18], out: 0.045, down: 0.04 }],
      },
    );
    // Head: a round skull, full cheeks and a blunt face; the whisker pads make the muzzle.
    const skull = loft(
      j.Hood,
      [
        [0.66, 0.2, 0, 0, 0, 2.0],
        [0.665, 0.215, 0.1, 0.09, 0.085, 2.0],
        [0.67, 0.25, 0.165, 0.15, 0.13, 2.0],
        [0.672, 0.3, 0.195, 0.175, 0.15, 2.0],
        [0.67, 0.35, 0.2, 0.18, 0.158, 1.95],
        [0.664, 0.4, 0.19, 0.17, 0.158, 1.9],
        [0.656, 0.44, 0.17, 0.15, 0.15, 1.75],
        [0.648, 0.475, 0.145, 0.125, 0.135, 1.65],
        [0.644, 0.505, 0.118, 0.1, 0.115, 1.55],
        [0.642, 0.53, 0.088, 0.075, 0.088, 1.5],
        [0.642, 0.548, 0.05, 0.045, 0.05, 1.45],
        [0.642, 0.556, 0, 0, 0, 1.45],
      ],
      face,
      { per: 4, around: 32, square: 2.1 },
    );
    const face3 = on(skull),
      chest = on(trunk);
    for (const s of [1, -1]) {
      const at = decal(skull, 6.0, s * 0.85);
      if (s > 0) blushAt = at(-0.025, -0.08, 0);
      eye(j.Hood, at, {
        r: 0.055,
        wide: 0.9,
        color: '#a860f2',
        rim: '#5e2580',
        ring: '#2c1240',
        lash: '#2a1838',
        brow: coat.saddle,
        tilt: 0.08,
      });
      longEar(r.ear(s), s, earBase, {
        len: 0.46,
        wide: 0.068,
        thick: 0.022,
        cup: 0.035,
        lean: [0.2, 0.1],
        twist: 0.35,
        bend: [0.02, 0.05],
      });
      // Whisker pad.
      puff(j.Hood, [cream.white, cream.shade], [s * padC[0], padC[1], padC[2]], padR, [], 16, 0, accent.fur);
      // Cheek fluff: two broad locks sweeping back and out below the ear line.
      ruff(
        j.Hood,
        (v) => mix(coat.flank, cream.white, 0.15 + 0.6 * v),
        3,
        (k) => {
          const { p, n } = face3(3.6 - 0.7 * k, s * (1.55 + 0.6 * k), -0.01);
          const out = V(s, 0.1 - 0.9 * k, 0).normalize();
          return {
            root: p,
            tip: p
              .clone()
              .addScaledVector(out, 0.065)
              .add(V(0, 0, -0.045))
              .addScaledVector(n, 0.012),
            normal: V(0, 0.1, 0.8).addScaledVector(n, 0.5).normalize(),
            width: 0.1,
            lift: 0.06,
          };
        },
        fur,
      );
    }
    // The nose on top of the pads, the bunny's Y below it, and two small front teeth
    // peeking out under the pads.
    nose(j.Hood, [0, 0.652, 0.574], 0.022, [pink.dark, pink.mid, pink.light]);
    const lip = '#3c1d3a';
    horn(
      j.Hood,
      lip,
      [0.636, 0.622, 0.605].map((y, i) => [
        0,
        y,
        padPoint(0.0, y, 0.003).z + 0.002,
        i === 2 ? 0.001 : 0.0028,
      ]),
      5,
      finish.plain,
    );
    for (const s of [1, -1]) {
      horn(
        j.Hood,
        lip,
        [
          [0.0, 0.604],
          [0.018, 0.584],
          [0.04, 0.576],
          [0.062, 0.584],
          [0.078, 0.6],
          [0.084, 0.612],
        ].map(([x, y], i, all) => [
          ...padPoint(s * x, y, 0.002).toArray(),
          0.0028 * Math.sin((Math.PI * (i + 0.5)) / all.length) + 0.0008,
        ]),
        5,
        finish.plain,
      );
      puff(
        j.Hood,
        ['#ece4de', '#ffffff'],
        [s * 0.0115, 0.566, padC[2] + 0.018],
        [0.0105, 0.016, 0.006],
        [0.25, 0, 0],
        10,
        0,
        finish.glass,
      );
    }
    // Chest ruff: broad cream locks falling from the throat over the chest.
    ruff(
      flesh,
      (v) => mix(cream.white, cream.shade, v * 0.4),
      4,
      (k) => {
        const { p, n } = chest(10.3 - 0.5 * Math.abs(k - 0.5), Math.PI - (k - 0.5) * 1.3, 0);
        return {
          root: p,
          tip: p
            .clone()
            .addScaledVector(n, 0.02)
            .add(V(0, -0.08, 0.0)),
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
              [0, 0.04, 0.046, 0, 0.05],
              [1, 0.052, 0.06, 0, 0.03],
              [1.6, 0.055, 0.064, 0],
              [2, 0.052, 0.058, -0.005],
              [2.5, 0.05, 0.053, 0],
              [3, 0.05, 0.052, 0],
              [3.5, 0.051, 0.053, 0],
              [4, 0.052, 0.054, 0],
            ]
          : [
              [0, 0.03, 0.035, 0, 0.08],
              [1, 0.06, 0.066, 0.01, 0.05],
              [1.6, 0.068, 0.074, 0.0, 0.035],
              [2, 0.066, 0.072, 0, 0.03],
              [2.5, 0.066, 0.07, 0, 0.015],
              [3, 0.066, 0.066, 0],
              [3.5, 0.07, 0.062, 0],
              [4, 0.076, 0.058, 0],
            ],
        { sock: l.fore ? 2.6 : 2.3, top: 0.03, n: 10, tiles: [main.fur, trim.fur] },
      );
      paw(
        l,
        l.fore
          ? {
              len: 0.105,
              wide: 0.1,
              high: 0.062,
              color: [sock.base, sock.toe],
              claw: '#e8c6d2',
              pad: ['#f0b6c6', '#e59bb2'],
              tile: trim.fur,
            }
          : {
              len: 0.29,
              wide: 0.16,
              high: 0.105,
              color: [sock.base, sock.toe],
              claw: '#e8c6d2',
              pad: ['#f0b6c6', '#e59bb2'],
              tile: trim.fur,
            },
      );
    }
    // The pom-pom: a white cotton ball on the back of the rump.
    pompom(j.Tail, [0.57, -0.53], 0.12);
  },
  motion: {
    carry: { scamper: -0.15, leap: -0.45, swim: -0.4 },
    // A hop: the hind feet land together (LH 0, RH 0.04), the forefeet one after the
    // other (LF 0.42, RF 0.5). Cycle 0.3 s at 4.5 m/s: a 1.35 m bound; each paw is down
    // for 0.2 of it, a 0.27 m stance.
    scamper: {
      kind: 'hop',
      cycle: 0.3,
      duty: 0.2,
      lift: [0.1, 0.09],
      reach: [-0.02, 0.08],
      bob: 0.008,
      tail: 0.25,
    },
    // A hop with a Gallop must still land LF and RH at 0 in Scamper (verify.js (h)); the
    // hop cannot, so the sprint plays the hop faster.
    gallop: false,
    swim: { duration: 0.8, fold: [0.9, 0.4] },
    // The rabbit's own motion on top of the kit's clips.
    pose(clip, t, frame, r) {
      const c = (phase) => Math.cos(tau * (t - phase));
      if (clip === 'Idle')
        // Ear flicks (the right ear at 0.27, the left at 0.7) and a sniff: the head
        // bobs quickly for a moment. Zero at t = 0, the bind pose.
        return {
          EarR: [-0.5 * bump(t, 0.27, 0.07), -0.3 * bump(t, 0.27, 0.07), 0],
          EarL: [-0.5 * bump(t, 0.7, 0.07), 0.3 * bump(t, 0.7, 0.07), 0],
          Hood: [0.04 * bump(t, 0.47, 0.12) * Math.sin(tau * 8 * t), 0, 0],
        };
      if (clip === 'Scamper') {
        // The bound: gathered (back rounded) as the hind feet land at 0, stretched out
        // and nose-down as the forefeet land (0.42 to 0.5); the hips rise through the
        // flight. The ears stream back and bounce a beat behind the body.
        frame.root[1] += 0.04 * c(0.3);
        const pitch = 0.12 * c(0.5),
          flex = 0.08 * c(-0.02);
        const ears = -0.45 - 0.15 * c(0.62);
        return {
          Root: [pitch - flex, 0, 0],
          Chest: [2 * flex, 0, 0],
          Neck: [-0.6 * pitch, 0, 0],
          EarL: [ears, 0.04, 0],
          EarR: [ears, -0.04, 0],
          Tail: [0.15 * c(0.3), 0, 0],
        };
      }
      if (clip === 'Leap') {
        // The hind legs stretch out behind through the flight, toes pointing back, then
        // swing under for the landing; the ears sweep flat back. Each hind leg blends from
        // the kit's pose to one with the hock 0.15 m below and 0.38 m behind the hip and the
        // paw turned 2 rad back (rel is measured after the paw turns about its toe).
        const trail = smooth(0.08, 0.3, t) * smooth(0.86, 0.62, t);
        for (const l of r.legs.filter((leg) => !leg.fore)) {
          const g = frame.legs[l.id],
            fold = 2.0;
          const pivot = l.toe.clone().sub(r.p(l.parent));
          const a = l.ankle
            .clone()
            .sub(r.p(l.parent))
            .sub(pivot)
            .applyAxisAngle(V(1, 0, 0), fold)
            .add(pivot);
          const hock = l.hip
            .clone()
            .sub(r.p(l.parent))
            .add(V(0, -0.15, -0.38));
          g.rel = [0, 1].map((k) => g.rel[k] + ([hock.y - a.y, hock.z - a.z][k] - g.rel[k]) * trail);
          g.fold += (fold - g.fold) * trail;
        }
        const sweep = -0.6 * smooth(0.05, 0.25, t) * (1 - 0.6 * smooth(0.75, 1, t));
        return { EarL: [sweep, 0.06, 0], EarR: [sweep, -0.06, 0] };
      }
      if (clip === 'Swim')
        // A quick paddle with the ears up out of the water.
        return { EarL: [0.22, 0, 0], EarR: [0.22, 0, 0] };
      return {};
    },
  },
};
