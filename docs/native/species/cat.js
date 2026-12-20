// A kitten, the old cast's orange tabby on four legs: a bright ginger coat with deep rust
// mackerel stripes (an M on the forehead, lines over the crown and down the nape, a dark
// spine line, bands down the flanks and round the haunches, bars on the legs, rings on the
// tail), a cream muzzle, chest, belly and paws, a small pink nose, whiskers and big green
// eyes. A round head with fluffy cheeks and a short muzzle, big upright ears with a pale
// lining, a compact supple body on neat legs and small round paws, and the cat's signature
// from behind: a long slim striped tail carried straight up with a hook at the tip.
// See ANIMALS.md; species/wolf.js is its sibling.
import { Euler, Quaternion } from 'three';
import { C, V, main, accent, trim, finish, horn, puff, patch } from '../skin.js';
import {
  loft,
  on,
  decal,
  eye,
  nose,
  stripe,
  ruff,
  ear,
  leg,
  paw,
  mix,
  smooth,
  spline,
  ease,
  chain,
} from '../quadruped.js';

// The old tabby's palette (git show main:docs/native/tabby.js), a touch deeper because the
// game's light lifts mid-tones. Shade with colour: darker and redder on the back.
const coat = { deep: '#b4400c', saddle: '#d95f18', flank: '#f0862a', light: '#ffab46' };
const rust = { dark: '#8a280b', mid: '#a8390f' };
const cream = { white: '#fff4da', shade: '#fbcf98', warm: '#f6b66e' };
const lining = ['#b75b6c', '#ff9ca4', '#ffcbb4'];
const pink = ['#b23a4c', '#f86c7a', '#ffb9a8'];
const ink = '#4a1c22';
const tau = 2 * Math.PI;

// The trunk: ginger, deeper and redder over the back; a cream belly. The tabby stripes are
// painted on top (band, below).
function body(p, { theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(cream.white, cream.shade, smooth(2.9, 2.1, up) * 0.5 + smooth(0.0, -0.3, p.z) * 0.2);
  return mix(coat.light, coat.flank, smooth(2.1, 1.2, up)).lerp(C(coat.saddle), smooth(1.35, 0.45, up) * 0.8);
}

// The head: ginger with a deeper cap; cream on the muzzle, the chin and the lower cheeks.
function face(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(cream.white, '#f8b264', smooth(1.8, 2.8, up) * 0.8 + smooth(4, 2, a) * 0.3);
  const cap = smooth(0.9, 0.2, up) * smooth(7.5, 4, a);
  return mix(coat.light, coat.flank, smooth(1.6, 0.7, up))
    .lerp(C(coat.saddle), cap * 0.6)
    .lerp(C(cream.warm), smooth(7, 9, a) * smooth(0.4, 1.0, up) * 0.4);
}

// Ear backs: deep ginger points (trim) with a paler rim, so the ears read from behind.
const earCoat = (v, p, u) =>
  mix(
    coat.deep,
    coat.light,
    smooth(0.62, 0.9, Math.abs(Math.cos(u * tau))) * (1 - smooth(0.6, 0.9, v)) * 0.8,
  ).lerp(C(rust.dark), smooth(0.75, 1, v) * 0.7);

// Legs: the trunk's coat where they leave the body, ginger lower down with cream on the
// inside of the hind legs, then cream paws fading in over a ragged edge.
const ragged = (u) => Math.abs(((u * 7) % 1) - 0.5) * 2;
function limb(p, { t, u, pale }) {
  if (pale) return mix(cream.white, cream.shade, smooth(3.4, 4, t) * 0.4);
  const fore = p.z > 0,
    sock = fore ? 3.15 : 3.2;
  const inside = fore ? 0 : smooth(0.1, 0.06, Math.abs(p.x)) * smooth(1.1, 1.7, t);
  return body(p, { theta: Math.atan2(Math.abs(p.x) * 1.3, p.y - 0.48), pale: false })
    .lerp(C(coat.flank), smooth(1.2, 2.2, t) * 0.7)
    .lerp(C(cream.white), inside * 0.85)
    .lerp(C(cream.white), smooth(sock - 0.45, sock - 0.05, t + 0.2 * ragged(u)));
}

// The tail: ginger with rust rings, the last part a deep rust tip (trim).
function tailCoat(v, p, u, tile) {
  if (tile === trim.fur) return mix(rust.mid, rust.dark, smooth(0.9, 1, v));
  const ring = smooth(0.35, 0.75, Math.cos(tau * (v * 7.2 - 0.15))) * smooth(0.04, 0.12, v);
  return mix(coat.flank, coat.saddle, 0.3).lerp(C(rust.dark), ring * 0.9);
}

// A tabby stroke: deep rust at its middle, a little lighter at its edges.
const ink2 = (v) => mix(rust.mid, rust.dark, 1 - Math.abs(v - 0.5) * 2);

// A tabby stripe across a loft: it runs round the body from the spine down the side s,
// through (a(u), theta(u)) for u from 0 to 1, w(u) metres wide along the body, floating h
// above the skin. Its v runs along the body like the coat's, so the fur grain matches.
// Painted in the coat region: the studio's coat dye keeps it as a darker shade.
function band(bind, body, s, a, theta, w, { h = 0.002, n = 10 } = {}) {
  const S = body.section,
    e = 1e-3;
  patch(
    bind,
    (v) => ink2(v),
    n,
    2,
    (u, v) => {
      const A = a(u),
        T = s * theta(u);
      const da = S(A + e, T).distanceTo(S(A - e, T)) / (2 * e);
      const q = A + ((v - 0.5) * w(u)) / da;
      const nrm = S(q + e, T)
        .sub(S(q - e, T))
        .cross(S(q, T + e).sub(S(q, T - e)))
        .normalize();
      const at = S(q, T);
      if (nrm.dot(at.clone().sub(S(q, T + Math.PI))) < 0) nrm.negate();
      return at.addScaledVector(nrm, h);
    },
    main.fur,
    s > 0,
  );
}

// Tabby bars round a leg: part rings over its outside and front at chain positions t (0
// inside the body, 1 hip or shoulder, 2 knee or elbow, 3 hock or wrist), each `width` of
// the chain long. The leg's centre line and section are rebuilt as quadruped.leg builds
// them (top 0.03), and the bars take the leg's own weights.
function bars(l, profile, rows, { n = 10, half = 1.55, lift = 0.003 } = {}) {
  const up = l.hip.clone().sub(l.knee).normalize();
  const path = spline(
    [l.hip.clone().addScaledVector(up, 0.03), l.hip, l.knee, l.ankle, V(l.toe.x, 0.035, l.toe.z - 0.045)].map(
      (p) => p.toArray(),
    ),
  );
  const shape = ease(profile);
  const centre = (t) => {
    const a = V(...path(Math.max(0, t - 0.02))),
      b = V(...path(Math.min(4, t + 0.02)));
    const d = b.sub(a).normalize();
    const [w, h, shift, inward = 0] = shape(t);
    const p = V(...path(t))
      .addScaledVector(V(0, d.z, -d.y), shift)
      .add(V(-l.s * inward, 0, 0));
    const side = V(1, 0, 0).addScaledVector(d, -d.x).normalize();
    return { p, side, across: d.clone().cross(side).normalize(), w, h };
  };
  // The outside of the leg, turned a little toward its front.
  const mid = l.s > 0 ? 0.45 : Math.PI - 0.45;
  for (const [t0, width] of rows)
    patch(
      l.weight,
      (v) => ink2(v),
      n,
      2,
      (u, v) => {
        const { p, side, across, w, h } = centre(t0 + (v - 0.5) * width);
        const phi = mid + (u - 0.5) * 2 * half * l.s;
        // Pinch the ends so each bar tapers to a point round the leg.
        const k = Math.sin(Math.PI * (0.04 + 0.92 * u)) ** 0.4;
        return p
          .lerp(centre(t0).p, 1 - k)
          .addScaledVector(side, (w + lift) * Math.cos(phi))
          .addScaledVector(across, (h + lift) * Math.sin(phi));
      },
      main.fur,
      l.s < 0,
    );
}

const fur = { tile: main.fur, n: 6, k: 5 };

// Where the head sits and how big it is: everything on the head is written in one frame
// and placed by H (points), head ([y, z] pairs) and knot (skull rows), scaled by hs about
// the Hood joint and moved by [hy, hz], so the skull, face, ears and Crown stay together.
const hs = 1.13,
  [hy, hz] = [-0.02, 0.01];
const H = (x, y, z) => V(x * hs, 0.74 + (y - 0.74) * hs + hy, 0.3 + (z - 0.3) * hs + hz);
const head = ([y, z]) => {
  const p = H(0, y, z);
  return [p.y, p.z];
};
const knot = ([y, z, w, top, bottom, ...rest]) => [...head([y, z]), w * hs, top * hs, bottom * hs, ...rest];

const foreLeg = [
  [0, 0.04, 0.05, 0, 0.05],
  [1, 0.06, 0.068, 0, 0.025],
  [1.6, 0.064, 0.076, 0],
  [2, 0.059, 0.068, -0.004],
  [2.5, 0.054, 0.06, 0],
  [3, 0.052, 0.055, 0],
  [3.5, 0.054, 0.057, 0],
  [4, 0.057, 0.06, 0],
];
const hindLeg = [
  [0, 0.03, 0.035, 0, 0.07],
  [1, 0.062, 0.068, 0.012, 0.04],
  [1.5, 0.082, 0.088, 0.005, 0.01],
  [2, 0.065, 0.075, 0.004],
  [2.5, 0.056, 0.066, -0.004],
  [3, 0.05, 0.054, -0.004],
  [3.5, 0.052, 0.056, 0],
  [4, 0.056, 0.06, 0],
];

// The tail's centre line, base to hook: up from the rump, then hooking to the cat's left
// and a little forward. Three joints bend it: Tail at the base, Tip half way up, and Curl
// (the cat's own joint, under Tip) where the hook starts.
const tailLine = [
  [0, 0.585, -0.38],
  [0, 0.66, -0.44],
  [0, 0.77, -0.475],
  [0, 0.88, -0.485],
  [0.005, 0.95, -0.475],
  [0.03, 1.01, -0.455],
  [0.07, 1.035, -0.43],
  [0.1, 1.02, -0.41],
  [0.11, 0.985, -0.4],
];

// Motion curves. bump rises from a to b and falls back by c; wave is a whole-cycle sine, so
// every offset below is zero at t = 0 and closes its loop.
const bump = (t, a, b, c) => smooth(a, b, t) * smooth(c, b, t);
const wave = (t, k = 1, phase = 0) => Math.sin(tau * (k * t + phase));
const flick = (t, at) => smooth(at, at + 0.025, t) * smooth(at + 0.09, at + 0.035, t);

// The cat's own touches on the kit's clips (motion.pose): an Idle glance to the side with
// ear flicks and a slow swish of the hook; the hook bobbing in the trot and opening out
// at speed; a long stretched take-off in the Leap; a reluctant, head-high paddle with the
// ears pressed back in the Swim.
function catPose(clip, t, frame) {
  if (clip === 'Idle') {
    const look = 0.34 * smooth(0.16, 0.3, t) * smooth(0.64, 0.5, t) - 0.2 * bump(t, 0.72, 0.82, 0.94);
    return {
      // The kit sweeps the head about; hold a glance to one side, then a short one back.
      Neck: [0, -0.22 * wave(t) + 0.55 * look, 0],
      Hood: [-0.05 * Math.abs(look), -0.16 * wave(t) + 0.45 * look, 0.12 * look],
      EarL: [-0.5 * flick(t, 0.42), 0, -0.25 * flick(t, 0.42)],
      EarR: [-0.5 * flick(t, 0.1) - 0.45 * flick(t, 0.86), 0, 0.25 * (flick(t, 0.1) + flick(t, 0.86))],
      Tail: [0, 0, 0.06 * wave(t)],
      Curl: [0.12 * wave(t, 2), 0.55 * wave(t), 0.18 * wave(t)],
    };
  }
  if (clip === 'Scamper')
    return {
      Tail: [0, 0, 0.08 * wave(t, 1, -0.1)],
      Curl: [0.18 * wave(t, 2, -0.25), 0, 0.1 * wave(t, 1, -0.3)],
    };
  if (clip === 'Gallop')
    // Streaming back, the hook opens out.
    return { Tip: [-0.15, 0, 0], Curl: [-0.3 + 0.12 * wave(t, 1, -0.3), 0, 0.5] };
  if (clip === 'Leap') {
    // The take-off stretch: forelegs reaching forward, hind legs thrown back, the spine
    // long, the head forward, the tail straight out behind.
    const g = bump(t, 0.06, 0.3, 0.52);
    for (const [id, l] of Object.entries(frame.legs)) {
      const fore = id.endsWith('F');
      l.rel = [l.rel[0] + (fore ? -0.06 : 0.04) * g, l.rel[1] + (fore ? 0.15 : -0.13) * g];
      l.fold += (fore ? -1.35 : 0.6) * g;
    }
    return {
      Root: [0.06 * g, 0, 0],
      Chest: [-0.22 * g, 0, 0],
      Neck: [-0.12 * g, 0, 0],
      Hood: [0.08 * g, 0, 0],
      Tip: [-0.2, 0, 0],
      Curl: [-0.35, 0, 0.5],
    };
  }
  if (clip === 'Swim')
    return {
      Neck: [-0.24, 0, 0],
      Hood: [0.1, 0, 0],
      EarL: [-0.25, 0, -0.35],
      EarR: [-0.25, 0, 0.35],
      Curl: [0.2 * wave(t, 2), 0, 0.15],
    };
  return {};
}

export default {
  name: 'Cat',
  skeleton: {
    hip: [0.52, -0.22],
    chest: [0.5, 0.0],
    neck: [0.57, 0.2],
    head: head([0.74, 0.3]),
    tail: [0.6, -0.39],
    tip: [0.8, -0.48],
    ear: H(0.12, 0.89, 0.37).toArray(),
    hind: { x: 0.11, hip: [0.52, -0.22], thigh: 0.23, shin: 0.25, hock: [0.13, -0.28], toe: -0.185 },
    fore: { x: 0.105, shoulder: [0.46, 0.19], arm: 0.2, fore: 0.24, wrist: [0.1, 0.21], toe: 0.29 },
    withers: [0.63, 0.12],
    saddle: 0.62,
    // A flat cat face: the bridge sits out on the short muzzle, so glasses clear the eyes
    // and the hat is as wide as the round head.
    crown: { top: head([0.93, 0.37]), bridge: head([0.8126, 0.54]) },
    rump: 0.6,
    joints: [['Curl', 'Tip', [0.008, 0.965, -0.47]]],
  },
  sculpt(r) {
    const { j } = r;
    // Rump to the back of the skull: a round rump a touch higher than the withers, broad
    // haunches, a supple waist, a round chest and a short thick neck.
    const trunk = loft(
      r.flesh,
      [
        [0.53, -0.44, 0, 0, 0, 2.4],
        [0.535, -0.425, 0.095, 0.06, 0.07, 2.4],
        [0.535, -0.395, 0.17, 0.088, 0.115, 2.4],
        [0.53, -0.33, 0.22, 0.1, 0.155, 2.35],
        [0.525, -0.235, 0.225, 0.1, 0.165, 2.3],
        [0.525, -0.13, 0.18, 0.095, 0.14, 2.3],
        [0.515, -0.03, 0.19, 0.105, 0.18, 2.15],
        [0.505, 0.06, 0.205, 0.125, 0.21, 2.0],
        [0.505, 0.14, 0.2, 0.125, 0.21, 1.85],
        [0.52, 0.21, 0.18, 0.115, 0.19, 1.75],
        [0.555, 0.26, 0.165, 0.105, 0.16, 1.75],
        [0.605, 0.29, 0.15, 0.095, 0.13, 1.8],
        [0.66, 0.31, 0.135, 0.085, 0.105, 1.9],
        [0.705, 0.33, 0.11, 0.07, 0.08, 2.0],
        [0.73, 0.345, 0.055, 0.04, 0.04, 2.0],
        [0.735, 0.355, 0, 0, 0, 2.0],
      ],
      body,
      {
        per: 4,
        around: 30,
        keel: 0.3,
        upright: 0.35,
        swell: [{ at: [0.42, -0.24], size: [0.15, 0.16], out: 0.03, down: 0.05 }],
      },
    );
    // Head: a round skull, wide at the cheeks, a flat face where the eyes sit and a short
    // muzzle. Cream comes up the muzzle and the lower cheeks.
    const skull = loft(
      j.Hood,
      [
        [0.77, 0.27, 0, 0, 0, 1.9],
        [0.775, 0.285, 0.1, 0.085, 0.075, 1.9],
        [0.778, 0.32, 0.165, 0.135, 0.12, 1.95],
        [0.778, 0.36, 0.195, 0.152, 0.138, 2.0],
        [0.776, 0.4, 0.205, 0.155, 0.142, 2.0],
        [0.772, 0.44, 0.205, 0.148, 0.135, 1.95],
        [0.767, 0.475, 0.188, 0.132, 0.12, 1.8],
        [0.76, 0.5, 0.148, 0.105, 0.1, 1.5],
        [0.754, 0.52, 0.105, 0.075, 0.085, 1.2],
        [0.75, 0.54, 0.085, 0.06, 0.07, 1.1],
        [0.748, 0.56, 0.06, 0.045, 0.052, 1.1],
        [0.748, 0.572, 0.03, 0.025, 0.028, 1.1],
        [0.748, 0.576, 0, 0, 0, 1.1],
      ].map(knot),
      face,
      { per: 3, around: 32, square: 2.1 },
    );
    const face3 = on(skull),
      chest = on(trunk);
    // Whisker pads: two cream puffs either side of the nose, and a small chin. Pad points
    // are written in the head's own frame (before H).
    const pad = { c: [0.04, 0.738, 0.546], s: [0.05, 0.04, 0.036] };
    const onPad = (s, x, y, h = 0.0015) => {
      const [cx, cy, cz] = pad.c,
        [sx, sy, sz] = pad.s;
      const k = Math.max(0, 1 - ((Math.abs(x) - cx) / sx) ** 2 - ((y - cy) / sy) ** 2);
      return H(s * Math.abs(x), y, cz + (sz + h) * Math.sqrt(k));
    };
    const ears = { base: [0.12, 0.885, 0.37], height: 0.15, width: 0.1, depth: 0.034, lean: [0.28, 0.06] };
    for (const s of [1, -1]) {
      puff(
        j.Hood,
        [cream.shade, cream.white],
        H(s * pad.c[0], pad.c[1], pad.c[2]).toArray(),
        pad.s.map((x) => x * hs),
        [],
        14,
        0,
        accent.fur,
      );
      // Big green eyes, seated in the flat of the face (a low bulge, so they stay inside
      // the head's outline from the three-quarter view).
      const seat = decal(skull, 6.5, s * 0.69);
      const at = (x, y, h) => seat(x, y - 0.014, h);
      at.flip = seat.flip;
      eye(j.Hood, at, {
        r: 0.05 * hs,
        wide: 0.94,
        color: '#35d68c',
        rim: '#0f5a5e',
        ring: '#12302c',
        pupil: 0.42,
        slit: 0.72,
        lash: '#2a1418',
        brow: rust.dark,
        tilt: 0.06,
        bulge: 0.26,
      });
      const base = H(...ears.base);
      ear(r.ear(s), s, [base.x, base.y, base.z], {
        height: ears.height * hs,
        width: ears.width * hs,
        depth: ears.depth * hs,
        lean: ears.lean,
        coat: earCoat,
        lining,
        tiles: [trim.fur, finish.fur],
      });
      // Soft cream tufts lying on the ear's lining, from its inner base up and out.
      const q = new Quaternion().setFromEuler(new Euler(-ears.lean[1], 0, -s * ears.lean[0]));
      const local = (x, y, z) =>
        V(x, y, z)
          .applyQuaternion(q)
          .add(V(s * base.x, base.y, base.z));
      const [w, h, d] = [ears.width * hs, ears.height * hs, ears.depth * hs];
      ruff(
        r.ear(s),
        (v) => mix(lining[1], cream.shade, 0.35 + 0.5 * v),
        3,
        (k) => ({
          root: local(-s * w * (0.36 - 0.1 * k), h * (0.04 + 0.1 * k), d * 0.95),
          tip: local(s * w * (0.02 + 0.1 * k), h * (0.22 + 0.06 * k), d * 1.0 + 0.004),
          normal: V(0, 0, 1).applyQuaternion(q),
          width: 0.032,
          lift: 0.012,
        }),
        { ...fur, tile: accent.fur, n: 5, k: 4, thick: 0.2 },
      );
      // The mouth: from under the nose, round the bottom of each pad, curling up.
      horn(
        j.Hood,
        ink,
        Array.from({ length: 8 }, (_, i) => {
          const t = i / 7;
          const x = 0.004 + 0.066 * t,
            y = pad.c[1] - pad.s[1] * (0.62 - 0.55 * t * t);
          return [...onPad(s, x, y).toArray(), 0.0032 * (1 - 0.4 * t) + 0.001];
        }),
        5,
        finish.plain,
      );
      // Whiskers: three fine lines from each pad, sweeping out past the cheeks.
      for (const [dy, lift] of [
        [0.012, 0.035],
        [0.0, 0.004],
        [-0.012, -0.03],
      ]) {
        const from = onPad(s, 0.07, pad.c[1] + dy, -0.004);
        horn(
          j.Hood,
          '#5a2a20',
          Array.from({ length: 6 }, (_, i) => {
            const t = i / 5;
            return [
              from.x + s * 0.22 * t,
              from.y + lift * t - 0.02 * t * t,
              from.z - 0.06 * t * t,
              0.0028 * (1 - t) + 0.0006,
            ];
          }),
          4,
          finish.plain,
        );
      }
      // Cheek fluff: soft locks round the jaw sweeping out and back, ginger at the root
      // and cream at the tip, so the round head breaks its outline from behind.
      ruff(
        j.Hood,
        (v) => mix(coat.flank, coat.light, 0.2 + 0.6 * v).lerp(C(cream.white), smooth(0.55, 1, v) * 0.75),
        4,
        (k) => {
          const { p, n } = face3(5.2 - 1.1 * k, s * (1.4 + 0.3 * k), -0.008);
          const out = V(s, -0.2 - 0.35 * k, -0.55).normalize();
          return {
            root: p,
            tip: p.clone().addScaledVector(out, 0.075).addScaledVector(n, 0.01),
            normal: n,
            width: 0.075,
            lift: 0.06,
          };
        },
        fur,
      );
    }
    puff(
      j.Hood,
      [cream.shade, cream.white],
      H(0, 0.706, 0.528).toArray(),
      [0.038 * hs, 0.024 * hs, 0.03 * hs],
      [],
      12,
      0,
      accent.fur,
    );
    nose(j.Hood, H(0, 0.768, 0.574).toArray(), 0.026 * hs, pink);

    // Tabby markings, all painted strokes in the coat region. The forehead M and the lines
    // over the crown to the back of the skull, and two lines on each cheek from the outer
    // corner of the eye.
    const taper =
      (w, k = 0.6) =>
      (u) =>
        w * Math.sin(Math.PI * (0.12 + 0.88 * u)) ** k;
    stripe(j.Hood, skull, [1.2, 6.6], () => 0, taper(0.024), ink2, main.fur, 0.0015);
    for (const s of [1, -1]) {
      stripe(
        j.Hood,
        skull,
        [1.3, 6.3],
        (a) => s * (0.3 + 0.05 * (6.3 - a)),
        taper(0.021),
        ink2,
        main.fur,
        0.0015,
      );
      stripe(
        j.Hood,
        skull,
        [1.8, 6.0],
        (a) => s * (0.6 + 0.08 * (6.0 - a)),
        taper(0.019),
        ink2,
        main.fur,
        0.0015,
      );
      for (const k of [0, 1])
        stripe(
          j.Hood,
          skull,
          [3.4 - 0.3 * k, 5.6 - 0.3 * k],
          (a) => s * (1.25 + 0.3 * k + 0.08 * (5.6 - a)),
          (u) => 0.016 * Math.sin(Math.PI * u) ** 0.6,
          ink2,
          main.fur,
          0.0015,
        );
    }
    // Lines down the nape to the withers, carrying the head's stripes onto the back, and
    // the dark line along the spine to the tail.
    for (const k of [-1, 1])
      stripe(r.flesh, trunk, [9.6, 13.8], () => k * 0.38, taper(0.024, 0.5), ink2, main.fur, 0.002);
    stripe(r.flesh, trunk, [1.6, 13.8], () => 0, taper(0.034, 0.3), ink2, main.fur, 0.002);
    // Mackerel bands from the spine down each flank, leaning back as they fall and
    // tapering before the belly; the last ones curve round the haunch and over the rump,
    // where the camera behind sees them as arcs. [a at the spine, lean, lowest theta, width]
    const flank = [
      [8.6, 0.25, 1.55, 0.036],
      [7.6, 0.3, 1.7, 0.03],
      [6.6, 0.3, 1.75, 0.042],
      [5.75, 0.32, 1.75, 0.032],
      [4.95, 0.45, 1.9, 0.044],
      [4.15, 0.6, 2.0, 0.036],
      [3.35, 0.55, 2.05, 0.04],
      [2.55, 0.35, 2.0, 0.034],
    ];
    for (const s of [1, -1])
      for (const [a0, lean, low, w] of flank)
        band(
          r.flesh,
          trunk,
          s,
          (u) => a0 - lean * u ** 1.4,
          (u) => 0.06 + (low - 0.06) * u,
          (u) => w * Math.sin(Math.PI * (0.5 + 0.47 * u)) ** 0.7,
        );
    // Chest ruff: soft cream locks falling from the throat.
    ruff(
      r.flesh,
      (v) => mix(cream.white, cream.shade, v * 0.4),
      4,
      (k) => {
        const { p, n } = chest(11.0 - 0.5 * Math.abs(k - 0.5), Math.PI - (k - 0.5) * 1.3, 0);
        return {
          root: p,
          tip: p
            .clone()
            .addScaledVector(n, 0.02)
            .add(V(0, -0.1, 0)),
          normal: n,
          width: 0.11,
        };
      },
      { ...fur, tile: accent.fur },
    );
    for (const l of r.legs) {
      const profile = l.fore ? foreLeg : hindLeg;
      leg(l, limb, profile, { sock: l.fore ? 3.15 : 3.2, top: 0.03, n: 10, tiles: [main.fur, accent.fur] });
      bars(
        l,
        profile,
        l.fore
          ? [
              [1.65, 0.13],
              [2.3, 0.14],
              [2.65, 0.12],
            ]
          : [
              [2.3, 0.13],
              [2.62, 0.12],
            ],
      );
      paw(l, {
        len: 0.12,
        wide: 0.115,
        high: 0.07,
        color: [cream.shade, cream.white],
        claw: '#f3e6d6',
        pad: ['#d06a78', '#a8485a'],
        tile: accent.fur,
      });
    }
    // The tail: long and slim, carried straight up from the rump with a hook at the tip.
    // Rust rings all the way and a rust tip (trim). Weighted along Tail, Tip and Curl.
    const line = spline(tailLine);
    const N = 40;
    const knots = Array.from({ length: N + 1 }, (_, i) => {
      const t = i / N;
      const end = t < 0.92 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.92) / 0.08) ** 2));
      return [...line(t * (tailLine.length - 1)), Math.max(0.0005, 0.042 * (1 - 0.3 * t) * end)];
    });
    const tailWeight = chain(
      [
        [j.Tail, r.p('Tail')],
        [j.Tip, r.p('Tip')],
        [j.Curl, r.p('Curl')],
      ],
      V(0.1, 1.04, -0.42),
      [0.07, 0.04],
    );
    horn(tailWeight, tailCoat, knots, 10, (v) => (v > 0.86 ? trim.fur : main.fur));
  },
  motion: {
    idle: { duration: 3.2 },
    carry: { scamper: -0.3, gallop: -1.7, leap: -1.5, swim: -1.3 },
    // A light trot: 0.28 s a cycle, so each paw is down for 0.084 s and travels 0.38 m.
    scamper: {
      cycle: 0.28,
      duty: 0.3,
      lift: [0.1, 0.085],
      tail: 0.25,
      sway: { root: 0.035, chest: -0.06, tail: 0.05, tip: 0.08 },
    },
    // A bounding gallop: the spine curls and stretches more than the wolf's.
    gallop: {
      cycle: 0.28,
      duty: 0.21,
      flex: 0.26,
      pitch: 0.07,
      bob: 0.035,
      sway: { root: 0.03, chest: -0.04, tail: 0.04, tip: 0.06 },
    },
    swim: { duration: 0.8, fold: [1, 0.6], sway: { tail: 0.12, tip: 0.15, head: 0.05 } },
    pose: catPose,
  },
};
