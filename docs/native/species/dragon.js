// A dragon cub, the old cast's dragon on four sturdy legs: bright green scales with darker
// spots, cream belly plates from the chin to the tail, two cream horns, an orange crest
// from the head down the spine and tail to an orange flame at its end, big teal eyes, a
// friendly smile, and big purple bat wings on thin orange fingers. A chubby cub: round deep
// belly, thick neck, short thick legs with big feet, a thick tail. The wings are real joints
// (skeleton.wings): at rest they stand up and back over the body as two broad purple sails,
// half open in the Gallop, spread wide in the Leap, laid back in the Swim. Friendly, never
// fierce.
import * as T from 'three';
import { C, V, main, accent, trim, finish, patch, horn, puff } from '../skin.js';
import { loft, on, decal, eye, smile, ear, leg, paw, mix, smooth, spline, ease } from '../quadruped.js';

// The old dragon's palette (docs/native/dragon.js), saturated: the game's light lifts
// mid-tones. Shade with colour: deeper, bluer greens on the back, lime low on the flanks.
const green = {
  deep: '#0d6b4f',
  back: '#1a8f5c',
  flank: '#3db764',
  light: '#7fd64c',
  lime: '#b4ea58',
  spot: '#11704c',
};
const cream = { light: '#fff2bd', mid: '#ffd56e', seam: '#d77d2c' };
const flame = ['#c8301b', '#f2591a', '#ff8b22', '#ffd040'];
const purple = { deep: '#3f1d86', ridge: '#6a37c2', velvet: '#8b3fd2', edge: '#e486e6', under: '#b48ae8' };
const ivory = ['#d68a46', '#ffe3a8', '#fff9de'];

// Soft round spots, scattered by a fixed hash over the surface's (a, theta) grid.
const hash = (x, y) => {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
function spots(a, theta, ka, kt) {
  const u = a * ka,
    v = theta * kt;
  let most = 0;
  for (let i = -1; i <= 1; i++)
    for (let k = -1; k <= 1; k++) {
      const cx = Math.floor(u) + i,
        cy = Math.floor(v) + k;
      if (hash(cx, cy) > 0.55) continue;
      const ox = cx + 0.2 + 0.6 * hash(cy, cx + 7),
        oy = cy + 0.2 + 0.6 * hash(cx + 3, cy - 5);
      const r = 0.2 + 0.12 * hash(cx - 9, cy + 2);
      most = Math.max(most, smooth(r, r * 0.55, Math.hypot(u - ox, v - oy)));
    }
  return most;
}

// Green by how far round from the top (0 on the spine, PI underneath).
const greenAt = (up) =>
  mix(green.light, green.flank, smooth(2.1, 1.3, up)).lerp(C(green.back), smooth(1.3, 0.3, up) * 0.8);

// The trunk: green scales, a deeper back with darker spots, cream belly plates with warm
// seams between them, from the throat to between the hind legs.
function body(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale) {
    const seam = smooth(0.13, 0.03, Math.abs(a - Math.round(a)));
    return mix(cream.light, cream.mid, 0.25 + 0.45 * smooth(2.4, 3.1, up)).lerp(C(cream.seam), seam * 0.55);
  }
  return greenAt(up).lerp(C(green.spot), spots(a, theta, 0.6, 2.2) * smooth(1.9, 1.1, up) * 0.8);
}

// The head: green with a deeper cap and spots, a lime snout, a cream chin.
function face(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(cream.light, cream.mid, 0.2 + 0.4 * smooth(2.5, 3.1, up));
  return mix(green.light, green.flank, smooth(1.7, 0.8, up))
    .lerp(C(green.back), smooth(0.9, 0.15, up) * smooth(7.5, 4, a) * 0.65)
    .lerp(C(green.lime), smooth(7.2, 9.5, a) * smooth(0.5, 1.5, up) * 0.55)
    .lerp(C(green.spot), spots(a, theta, 0.8, 2.6) * smooth(1.1, 0.3, up) * smooth(6.5, 3, a) * 0.75);
}

// The tail: green on top with spots, cream plates underneath.
function tailCoat(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale) {
    const seam = smooth(0.13, 0.03, Math.abs(a * 1.5 - Math.round(a * 1.5)));
    return mix(cream.light, cream.mid, 0.4).lerp(C(cream.seam), seam * 0.5);
  }
  return greenAt(up).lerp(C(green.spot), spots(a, theta, 0.8, 2.4) * smooth(1.6, 0.8, up) * 0.7);
}

// Legs: the trunk's green where they leave the body, brighter lower down, lime toes.
function limb(p, { t }) {
  return greenAt(Math.atan2(Math.abs(p.x) * 1.3, p.y - 0.48))
    .lerp(C(green.flank), smooth(1.1, 2.0, t) * 0.8)
    .lerp(C(green.light), smooth(2.6, 3.8, t) * 0.55);
}

// A plate of the crest: a broad, soft triangle standing on the skin and leaning back, flat
// side to side, orange-red at the root and yellow at the rounded point. Bound like the skin
// under its root.
function spike(bind, { p, n, along }, h, chord, lean = 0.4) {
  const w = typeof bind === 'function' ? bind(p) : [bind, 0, 0];
  const knots = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const c = p
      .clone()
      .addScaledVector(n, h * t - 0.02)
      .addScaledVector(along, -lean * h * t * t);
    const half = chord * 0.5 * Math.sqrt(Math.max(0, 1 - t ** 1.3)) * (1 - 0.3 * t);
    knots.push([c.x, c.y, c.z, Math.max(0.0015, half * 0.36), Math.max(0.002, half)]);
  }
  horn(() => w, flame, knots, 7, trim.plain, [1, 0, 0]);
}

// ---------------------------------------------------------------- wings
// A bat wing on the left side, drawn spread (its canonical shape) in a plane through the
// wing root R: e1 out along the span with a little dihedral, e2 back along the chord, e3
// their normal (up). The arm runs from R to the wrist; three fingers fan from the wrist;
// the membrane fills the sectors between finger 1 and 2, 2 and 3, and 3 and the root,
// each with a scalloped trailing edge. Folding (the rest pose) stands the arm up, leaning
// back, in a plane turned out from straight back, with the fingers fanned back from the
// wrist: a broad purple sail over the back that shows from behind and from the side.
const DEG = Math.PI / 180;
const ARM = [0.38, -0.03]; // the wrist, [out, back] from R in the wing plane
const FINGERS = [
  // [spread angle, folded angle] in degrees from the arm toward the trailing edge, length
  [8, 30, 0.5],
  [45, 70, 0.48],
  [85, 110, 0.4],
];
// The folded wing's plane is turned `out` from straight back toward the side; its arm
// leans `lean` back from upright.
const FOLD = { out: 35 * DEG, lean: 25 * DEG };
const X = V(1, 0, 0);
const Z = V(0, 0, 1);
const MX = new T.Matrix4().makeScale(-1, 1, 1);
const about = (q, c) =>
  new T.Matrix4()
    .makeTranslation(c.x, c.y, c.z)
    .multiply(new T.Matrix4().makeRotationFromQuaternion(q))
    .multiply(new T.Matrix4().makeTranslation(-c.x, -c.y, -c.z));

const kits = new Map();
function wingKit(R) {
  const key = R.toArray().join();
  if (kits.has(key)) return kits.get(key);
  // Spread: a V of dihedral d, the chord pitched down so the camera behind and above
  // sees the wing's upper face.
  const d = 0.32,
    pitch = 0.55;
  const e1 = V(Math.cos(d), Math.sin(d), 0);
  const e2 = V(0, -Math.sin(pitch), -Math.cos(pitch));
  e2.addScaledVector(e1, -e2.dot(e1)).normalize();
  const e3 = e1.clone().cross(e2);
  // Folded: in the plane of up and D (out and back), the arm leaning back from upright.
  const D = V(Math.sin(FOLD.out), 0, -Math.cos(FOLD.out)),
    U = V(0, 1, 0);
  const E1 = U.clone().multiplyScalar(Math.cos(FOLD.lean)).addScaledVector(D, Math.sin(FOLD.lean));
  const E2 = D.clone().multiplyScalar(Math.cos(FOLD.lean)).addScaledVector(U, -Math.sin(FOLD.lean));
  const E3 = E1.clone().cross(E2);
  const spreadBasis = new T.Matrix4().makeBasis(e1, e2, e3);
  const foldBasis = new T.Matrix4().makeBasis(E1, E2, E3);
  const fold = new T.Quaternion().setFromRotationMatrix(foldBasis.multiply(spreadBasis.transpose()));
  const at = (u, v, h = 0) => R.clone().addScaledVector(e1, u).addScaledVector(e2, v).addScaledVector(e3, h);
  const W = at(...ARM);
  const dir = (deg) => [Math.cos(deg * DEG), Math.sin(deg * DEG)];
  const tips = FINGERS.map(([deg, , len]) => {
    const [c, s] = dir(deg);
    return [ARM[0] + len * c, ARM[1] + len * s];
  });
  // Bone transforms (model space, relative to the spread wing) at openness o (0 folded,
  // 1 spread), flap (radians about the long axis at the root; + raises the wing, or
  // leans the folded wing in), spread (degrees each outer finger opens further) and lay
  // (radians the whole wing tips back about the side axis).
  function frames(o, flap = 0, spread = 0, lay = 0) {
    const qa = new T.Quaternion()
      .setFromAxisAngle(Z, flap)
      .multiply(new T.Quaternion().setFromAxisAngle(X, -lay))
      .multiply(fold.clone().slerp(new T.Quaternion(), o));
    const arm = about(qa, R);
    const out = { arm };
    FINGERS.forEach(([open, shut], k) => {
      const q = new T.Quaternion().setFromAxisAngle(e3, ((shut - open) * (1 - o) + spread * (k - 1)) * DEG);
      out['f' + k] = arm.clone().multiply(about(q, W));
    });
    return out;
  }
  const rest = frames(0);
  const kit = { e3, at, W, tips, frames, rest, wrist: W.clone().applyMatrix4(rest.arm) };
  kits.set(key, kit);
  return kit;
}

// The wing's geometry for side s, bound to WingL/R and the finger joints. Every point is
// made in the spread wing with its two weights, then carried into the folded rest pose
// by the same blend the skin will use, so opening the joints opens the wing.
function wing(r, s) {
  const side = s > 0 ? 'L' : 'R';
  const K = wingKit(r.p('WingL'));
  const index = {
    arm: r.j['Wing' + side],
    f0: r.j[`WingF1${side}`],
    f1: r.j[`WingF2${side}`],
    f2: r.j[`WingF3${side}`],
  };
  const weights = new Map();
  const place = (c, a, b, w) => {
    const p = c.clone().applyMatrix4(K.rest[a]).lerp(c.clone().applyMatrix4(K.rest[b]), w);
    if (s < 0) p.x = -p.x;
    weights.set(p, [index[a], index[b], w]);
    return p;
  };
  const bone = (p) => weights.get(p);
  const W2 = ARM;
  const sectors = [
    ['f0', 'f1', K.tips[0], K.tips[1]],
    ['f1', 'f2', K.tips[1], K.tips[2]],
    ['f2', 'arm', K.tips[2], [0, 0]],
  ];
  // The membrane: two sheets a few millimetres apart, billowing a little.
  for (const [a, b, ta, tb] of sectors) {
    const chord = Math.hypot(tb[0] - ta[0], tb[1] - ta[1]);
    const point = (u, v, h) => {
      const ex = ta[0] + (tb[0] - ta[0]) * u,
        ey = ta[1] + (tb[1] - ta[1]) * u;
      // The scallop: the edge bows in toward the wrist between two tips.
      const dx = ex - W2[0],
        dy = ey - W2[1],
        len = Math.hypot(dx, dy);
      const pull = Math.min(0.6 * len, 0.2 * chord * Math.sin(Math.PI * u));
      const k = (v * (len - pull)) / len;
      return K.at(W2[0] + dx * k, W2[1] + dy * k, h - 0.025 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v));
    };
    for (const under of [false, true])
      patch(
        bone,
        (v, p, u) =>
          mix(purple.velvet, purple.edge, smooth(0.55, 1, v) * 0.6)
            .lerp(C(purple.deep), 0.3 * (1 - Math.sin(Math.PI * u)) * (1 - v))
            .lerp(C(purple.under), under ? 0.3 : 0),
        9,
        7,
        (u, v) => place(point(u, v, under ? -0.004 : 0.004), a, b, smooth(0, 1, u)),
        trim.sail,
        under !== s < 0,
      );
    // A soft rim along the scalloped edge hides the gap between the sheets.
    tube(
      (v) => [point(v, 1, 0), a, b, smooth(0, 1, v)],
      () => 0.0065,
      () => C(purple.edge),
      trim.sail,
      6,
      10,
    );
  }
  // Arm (purple, the leading edge), fingers (orange), knuckle, claws.
  tube(
    (v) => [K.at(W2[0] * v, W2[1] * v), 'arm', 'arm', 0],
    (v) => 0.017 - 0.006 * v,
    (v) => mix(purple.ridge, purple.velvet, 0.2 + 0.4 * v),
    trim.scales,
    10,
    8,
  );
  K.tips.forEach((tip, k) => {
    tube(
      (v) => [K.at(W2[0] + (tip[0] - W2[0]) * v, W2[1] + (tip[1] - W2[1]) * v), 'f' + k, 'f' + k, 0],
      (v) => 0.009 - 0.005 * v,
      (v) => mix(flame[1], flame[3], v * 0.8),
      finish.plain,
      7,
      8,
    );
  });
  const knuckle = place(K.at(W2[0], W2[1]), 'arm', 'arm', 0);
  puff(
    index.arm,
    [purple.ridge, purple.velvet],
    knuckle.toArray(),
    [0.016, 0.016, 0.016],
    [],
    10,
    0,
    trim.scales,
  );

  // A tube along sample(v) -> [canonical centre, boneA, boneB, w] with radius(v).
  function tube(sample, radius, paint, tile, around, along) {
    const centre = (v) => sample(Math.min(1, Math.max(0, v)))[0];
    patch(
      bone,
      (v, p, u) => paint(v, p, u),
      around,
      along,
      (u, v) => {
        const [c, a, b, w] = sample(v);
        const t = centre(v + 0.01)
          .sub(centre(v - 0.01))
          .normalize();
        const n1 = K.e3.clone(),
          n2 = t.clone().cross(n1).normalize();
        const rad = radius(v),
          ang = 2 * Math.PI * u;
        const q = c
          .clone()
          .addScaledVector(n1, rad * Math.cos(ang))
          .addScaledVector(n2, rad * Math.sin(ang));
        return place(q, a, b, w);
      },
      tile,
      s < 0,
    );
  }
}

// Keys for the wing joints at openness o and flap, for both sides: each joint's change
// from rest, as a local rotation in its rest frame (the saddle's turn).
function wingKeys(r, states) {
  const K = wingKit(r.p('WingL'));
  const turn = new T.Quaternion();
  for (let b = r.bones[r.j.WingL]; b && b.isBone; b = b.parent) turn.premultiply(b.quaternion);
  const back = turn.clone().invert();
  const out = {};
  for (const [s, [o, flap, spread, lay]] of [
    [1, states[0]],
    [-1, states[1]],
  ]) {
    const side = s > 0 ? 'L' : 'R';
    const P = K.frames(o, flap, spread, lay);
    const delta = (b) => P[b].clone().multiply(K.rest[b].clone().invert());
    const arm = delta('arm');
    const local = {
      ['Wing' + side]: arm,
      [`WingF1${side}`]: arm.clone().invert().multiply(delta('f0')),
      [`WingF2${side}`]: arm.clone().invert().multiply(delta('f1')),
      [`WingF3${side}`]: arm.clone().invert().multiply(delta('f2')),
    };
    for (const [name, m] of Object.entries(local)) {
      const mm = s > 0 ? m : MX.clone().multiply(m).multiply(MX);
      const q = new T.Quaternion().setFromRotationMatrix(mm);
      out[name] = back.clone().multiply(q).multiply(turn);
    }
  }
  return out;
}

const wave = (t, k = 1, phase = 0) => Math.sin(2 * Math.PI * (k * t + phase));
// [openness, flap, extra finger spread (degrees), lay] per side, by clip and time.
const leapWing = ease([
  [0, 0, 0],
  [0.12, 0.15, 0.25],
  [0.32, 1, 0.45],
  [0.46, 1, -0.12],
  [0.62, 1, 0.3],
  [0.8, 1, -0.05],
  [1, 0.55, 0.15],
]);
function wingStates(clip, t) {
  switch (clip) {
    case 'Idle': {
      // A slow shuffle: the sails lift, ease open a touch and settle, one side then the other.
      const a = Math.sin(Math.PI * t) ** 2,
        b = Math.sin(2 * Math.PI * t) ** 2;
      return [
        [0.06 * a, 0.05 * wave(t), 5 * b, 0.04 * b],
        [0.04 * b, -0.04 * wave(t, 2), 4 * a, 0.04 * a],
      ];
    }
    case 'Scamper':
      return [
        [0.04, 0.05 * wave(t, 2, 0.1), 0, 0],
        [0.04, 0.05 * wave(t, 2, 0.1), 0, 0],
      ];
    case 'Gallop': {
      const beat = [
        0.5 + 0.06 * wave(t, 1, 0.2),
        0.25 * Math.cos(2 * Math.PI * (t - 0.05)),
        5 * wave(t, 1, 0.3),
        0,
      ];
      return [beat, beat];
    }
    case 'Leap': {
      const [o, flap] = leapWing(t);
      return [
        [o, flap, 8 * o, 0],
        [o, flap, 8 * o, 0],
      ];
    }
    case 'Swim':
      // Tucked: the fans close and the wings lie back along the body, leaning in.
      return [
        [0, 0.12 + 0.03 * wave(t), -12, 0.55],
        [0, 0.12 + 0.03 * wave(t), -12, 0.55],
      ];
    default:
      return [
        [0, 0, 0, 0],
        [0, 0, 0, 0],
      ];
  }
}

// Where the wing fingers rest: at the folded wrist.
const wrist = (p, s) => {
  const w = wingKit(p('WingL')).wrist;
  return [s * w.x, w.y, w.z];
};

export default {
  name: 'Dragon',
  skeleton: {
    hip: [0.5, -0.25],
    chest: [0.51, 0.02],
    neck: [0.66, 0.25],
    head: [0.86, 0.35],
    tail: [0.52, -0.45],
    tip: [0.55, -0.78],
    ear: [0.17, 0.93, 0.39],
    hind: { x: 0.19, hip: [0.5, -0.25], thigh: 0.21, shin: 0.235, hock: [0.13, -0.31], toe: -0.19 },
    fore: { x: 0.18, shoulder: [0.47, 0.2], arm: 0.215, fore: 0.225, wrist: [0.1, 0.23], toe: 0.33 },
    withers: [0.7, 0.15],
    saddle: 0.85,
    crown: { top: [1.07, 0.42], bridge: [0.94, 0.6] },
    rump: 0.75,
    wings: true,
    joints: [
      ['WingF1*', 'Wing*', wrist],
      ['WingF2*', 'Wing*', wrist],
      ['WingF3*', 'Wing*', wrist],
    ],
  },
  sculpt(r) {
    const { j } = r;
    // Rump to under the head: a round rump, a round deep belly hanging low, a broad chest
    // and a thick neck rising to the head.
    const trunk = loft(
      r.flesh,
      [
        [0.52, -0.53, 0, 0, 0, 2.3],
        [0.525, -0.515, 0.13, 0.08, 0.09, 2.3],
        [0.525, -0.47, 0.23, 0.12, 0.16, 2.3],
        [0.52, -0.39, 0.29, 0.145, 0.22, 2.25],
        [0.512, -0.28, 0.318, 0.155, 0.26, 2.2],
        [0.505, -0.16, 0.345, 0.16, 0.288, 2.1],
        [0.505, -0.04, 0.352, 0.165, 0.302, 2.05],
        [0.51, 0.07, 0.345, 0.172, 0.298, 2.0],
        [0.525, 0.16, 0.31, 0.175, 0.278, 1.9],
        [0.56, 0.235, 0.27, 0.165, 0.24, 1.8],
        [0.615, 0.28, 0.238, 0.152, 0.2, 1.8],
        [0.69, 0.305, 0.218, 0.14, 0.175, 1.85],
        [0.76, 0.322, 0.2, 0.125, 0.155, 1.9],
        [0.82, 0.338, 0.165, 0.105, 0.125, 2.0],
        [0.86, 0.352, 0.09, 0.06, 0.07, 2.0],
        [0.87, 0.362, 0, 0, 0, 2.0],
      ],
      body,
      {
        per: 3,
        around: 28,
        keel: 0.06,
        upright: 0.35,
        tiles: [main.scales, accent.scales],
        swell: [{ at: [0.42, -0.27], size: [0.16, 0.17], out: 0.03, down: 0.04 }],
      },
    );
    // Head: a big round skull, a flat face where the eyes sit, and a short broad snout
    // with a round end. The cream chin carries the belly plates up.
    const skull = loft(
      j.Hood,
      [
        [0.89, 0.27, 0, 0, 0, 2.4],
        [0.895, 0.285, 0.1, 0.09, 0.09, 2.4],
        [0.9, 0.32, 0.17, 0.15, 0.15, 2.4],
        [0.9, 0.37, 0.205, 0.172, 0.168, 2.4],
        [0.895, 0.42, 0.215, 0.176, 0.172, 2.4],
        [0.885, 0.47, 0.205, 0.165, 0.17, 2.35],
        [0.87, 0.515, 0.18, 0.142, 0.158, 2.3],
        [0.855, 0.55, 0.158, 0.118, 0.145, 2.3],
        [0.842, 0.585, 0.148, 0.102, 0.13, 2.35],
        [0.835, 0.625, 0.146, 0.098, 0.12, 2.45],
        [0.832, 0.665, 0.14, 0.096, 0.11, 2.75],
        [0.832, 0.7, 0.128, 0.09, 0.098, 3.2],
        [0.834, 0.728, 0.1, 0.074, 0.078, 3.2],
        [0.836, 0.75, 0.06, 0.046, 0.048, 3.2],
        [0.837, 0.762, 0, 0, 0, 3.2],
      ],
      face,
      { per: 3, around: 28, square: 2.1, tiles: [main.scales, accent.scales] },
    );
    const head3 = on(skull),
      back3 = on(trunk);
    for (const s of [1, -1]) {
      eye(j.Hood, decal(skull, 6.2, s * 1.0), {
        r: 0.056,
        wide: 0.9,
        color: '#1fc8c0',
        rim: '#0a3a54',
        ring: '#082838',
        lash: '#0b2a30',
        white: '#fffbea',
        brow: green.deep,
        tilt: 0.06,
      });
      // One wide smile: from the cheek along the side of the snout, then across its front,
      // lowest in the middle (theta reaches the underside steeply, so no notch there).
      const lip = (a) => 1.95 + (Math.PI - 1.95) * Math.max(0, (a - 11.2) / 1.0) ** 1.5;
      smile(j.Hood, skull, s, [9.0, 12.2], lip, {
        up: 0.38,
        w: 0.0085,
        color: '#3a1630',
      });
      // Nostrils on top of the snout's end.
      const nos = head3(12.3, s * 0.55, 0);
      puff(j.Hood, [green.deep, green.spot], nos.p.toArray(), [0.014, 0.01, 0.012], [-0.6, s * 0.3, 0], 8);
      // Cream horns, ringed at the base, sweeping up and back.
      horn(
        j.Hood,
        ivory,
        [
          [s * 0.1, 1.02, 0.405, 0.04],
          [s * 0.112, 1.07, 0.39, 0.037],
          [s * 0.126, 1.12, 0.365, 0.031],
          [s * 0.14, 1.158, 0.33, 0.023],
          [s * 0.148, 1.18, 0.295, 0.013],
          [s * 0.15, 1.187, 0.275, 0],
        ],
        12,
      );
      // Ear fins: leafy and pointed, out to the sides, lime inside.
      ear(r.ear(s), s, [0.17, 0.93, 0.39], {
        height: 0.16,
        width: 0.09,
        depth: 0.02,
        lean: [1.05, 0.45],
        coat: (v) => mix(green.flank, green.back, v * 0.6),
        lining: (v) => mix(cream.mid, green.lime, 0.4 + v * 0.4),
        tiles: [main.scales, accent.scales],
      });
    }
    // The orange crest: broad soft plates, the biggest on the head and neck, then down the
    // back and the tail, smaller as they go.
    [
      [2.3, 0.12, 0.15],
      [3.4, 0.16, 0.17],
      [4.6, 0.13, 0.15],
    ].forEach(([a, h, c]) => spike(j.Hood, head3(a, 0, 0), h, c, 0.35));
    [
      [12.7, 0.14, 0.15],
      [11.6, 0.135, 0.15],
      [10.5, 0.125, 0.14],
      [9.4, 0.115, 0.13],
      [8.2, 0.105, 0.125],
      [7.0, 0.1, 0.12],
      [5.7, 0.095, 0.115],
      [4.4, 0.09, 0.11],
      [3.1, 0.085, 0.105],
    ].forEach(([a, h, c]) => spike(r.flesh, back3(a, 0, 0), h, c));

    // The tail: thick at the root, tapering, carried off the ground and turning up at
    // the end into an orange flame. Spikes continue the crest along its top.
    const line = spline([
      [0.52, -0.4],
      [0.495, -0.54],
      [0.48, -0.67],
      [0.495, -0.79],
      [0.54, -0.88],
      [0.6, -0.95],
    ]);
    const radii = [0.18, 0.165, 0.145, 0.122, 0.1, 0.081, 0.064, 0.05, 0.037, 0.025, 0];
    const tail = loft(
      r.tail,
      radii.map((rad, i) => {
        const [y, z] = line((i / (radii.length - 1)) * 5);
        return [y, z, rad * 0.95, rad, rad, 2.0];
      }),
      tailCoat,
      { per: 3, around: 18, back: true, tiles: [main.scales, accent.scales] },
    );
    const tail3 = on(tail);
    [
      [1.5, 0.08, 0.1],
      [2.9, 0.07, 0.09],
      [4.3, 0.06, 0.08],
      [5.7, 0.05, 0.068],
      [7.0, 0.04, 0.056],
    ].forEach(([a, h, c]) => spike(r.tail, tail3(a, 0, 0), h, c, 0.3));
    // The flame: three lobes, the middle one long, standing up and back from the end.
    const end = V(0, ...line(5));
    for (const [x, up, back, len, rad] of [
      [0, 1.0, 0.55, 0.15, 0.05],
      [1, 0.55, 0.85, 0.1, 0.035],
      [-1, 0.55, 0.85, 0.1, 0.035],
    ]) {
      const dir = V(x * 0.45, up, -back).normalize();
      const knots = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        const c = end
          .clone()
          .add(V(0, -0.005, 0.02))
          .addScaledVector(dir, len * t)
          .add(V(0, 0, -0.03 * t * t));
        const k = rad * (1 - t) ** 0.8 * (1 + 0.9 * t) * (t < 0.05 ? 0.6 : 1);
        knots.push([c.x, c.y, c.z, Math.max(0.001, k * 0.6), Math.max(0.001, k)]);
      }
      horn(j.Tip, flame, knots, 10, trim.plain, [1, 0, 0]);
    }

    for (const l of r.legs) {
      leg(
        l,
        limb,
        l.fore
          ? [
              [0, 0.06, 0.07, 0, 0.06],
              [1, 0.094, 0.1, 0, 0.03],
              [1.6, 0.1, 0.108, 0],
              [2, 0.094, 0.1, -0.005],
              [2.5, 0.088, 0.09, 0],
              [3, 0.085, 0.087, 0],
              [3.5, 0.08, 0.083, 0],
              [4, 0.068, 0.07, 0],
            ]
          : [
              [0, 0.045, 0.05, 0, 0.08],
              [1, 0.1, 0.105, 0.015, 0.05],
              [1.5, 0.122, 0.128, 0.005, 0.01],
              [2, 0.1, 0.108, 0.005],
              [2.5, 0.088, 0.095, -0.005],
              [3, 0.082, 0.085, -0.005],
              [3.5, 0.08, 0.082, 0],
              [4, 0.068, 0.07, 0],
            ],
        { sock: 9, top: 0.03, n: 10, pawTop: 0.06, tiles: [main.scales, main.scales] },
      );
      paw(l, {
        len: 0.2,
        wide: 0.18,
        high: 0.1,
        color: [green.flank, green.lime],
        claw: '#fff3cf',
        pad: ['#cf5a3a', '#8f3a26'],
        tile: main.scales,
      });
    }
    for (const s of [1, -1]) wing(r, s);
  },
  motion: {
    scamper: { cycle: 0.31, duty: 0.3, lift: [0.09, 0.08], tail: 0.1 },
    gallop: { cycle: 0.3, duty: 0.21 },
    carry: { scamper: 0, gallop: -0.45, leap: -0.3, swim: -0.35 },
    pose: (clip, t, frame, r) => wingKeys(r, wingStates(clip, t)),
  },
};
