// A fox kit, the old cast's fox on four legs: bright orange coat with a deeper rust saddle
// and spine, cream chest, throat, muzzle and cheek ruffs, dark brown socks and ear backs,
// amber eyes, a dark plum nose, and a very long, very bushy brush with a cream tip. Lighter
// than the wolf: big triangular ears, a narrow pointed muzzle, slim (but never thin) legs,
// a springy trot. Friendly, never sly. Built with quadruped.js (see ANIMALS.md).
import { C, V, tau, main, accent, trim, finish, patch } from '../skin.js';
import { loft, on, decal, eye, nose, smile, ruff, ear, leg, paw, mix, smooth, spline } from '../quadruped.js';

// The old fox's palette (git show main:docs/native/fox.js and the fox branch of dragon.js), kept as
// saturated as the card: the game's light lifts mid-tones. Shade with colour, never grey.
const coat = { deep: '#8f2112', saddle: '#c2390f', flank: '#f26522', light: '#ff8d34', glow: '#ffa240' };
const cream = { white: '#fff4d5', mid: '#ffe5b1', shade: '#f7b16f' };
const cocoa = { dark: '#341420', mid: '#5e2630', light: '#8a3a32' };
// Ear lining: cream fluff at the base (as on the card), then pink.
const lining = ['#ffe3bd', '#f98a76', '#ffb48a'];
const ragged = (u) => Math.abs(((u * 7) % 1) - 0.5) * 2;

// The trunk: a rust saddle over the back with a deep stripe down the spine (what the
// camera behind sees), bright orange flanks, a cream chest and belly.
function body(p, { theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(cream.white, cream.mid, smooth(2.9, 2.1, up) * 0.5 + smooth(0.05, -0.3, p.z) * 0.4);
  const saddle = smooth(1.45, 0.5, up) * (0.7 + 0.3 * smooth(0.3, 0.05, p.z));
  const spine = smooth(0.38, 0.06, up) * smooth(0.36, 0.22, p.z);
  return mix(coat.glow, coat.light, smooth(2.1, 1.3, up))
    .lerp(C(coat.saddle), saddle * 0.85)
    .lerp(C(coat.deep), spine * 0.7);
}

// The head: orange with a deeper cap, cream muzzle and cheeks below.
function face(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(cream.white, cream.mid, smooth(1.4, 2.6, up) * 0.35 + smooth(3.5, 1.5, a) * 0.3);
  const cap = smooth(0.95, 0.15, up) * smooth(7, 4, a);
  return mix(coat.light, coat.flank, smooth(1.4, 0.5, up))
    .lerp(C(coat.saddle), cap * 0.6)
    .lerp(C(coat.glow), smooth(8, 10, a) * 0.4);
}

// The brush: deep orange on top, golden underneath, the colour clumping along the fur
// lobes; the coat pales over a ragged edge into the cream tip (its own accent band).
const TIP = 8.5;
function brush(p, { a, theta, u, pale }) {
  if (pale) return mix(cream.mid, cream.white, smooth(TIP, 9.5, a));
  const up = Math.abs(theta);
  return mix(coat.saddle, coat.flank, smooth(0.2, 1.3, up))
    .lerp(C(coat.glow), smooth(1.6, 3.0, up) * 0.75)
    .lerp(C(coat.light), smooth(3, 6, a) * 0.25)
    .lerp(C(cream.mid), smooth(TIP - 0.5, TIP, a + 0.3 * ragged(u * 1.3)));
}

// A fox's brush as one surface along `path` ([y, z], base first) with radius R x
// profile (one value per knot), soft fur lobes running along it, and the tip past knot
// TIP in the accent region: the tile changes on one ring, so there is no seam. Bound to
// the tail joints only. Returns { section, n } like loft(), so on() can place locks.
function brushLoft(bind, path, profile, R, paint, { around = 30, per = 4, lobes = 0.11 } = {}) {
  const line = spline(path),
    m = path.length - 1,
    n = profile.length - 1,
    rad = spline(profile.map((f) => [f]));
  const centre = (a) => V(0, ...line((Math.min(n, Math.max(0, a)) / n) * m));
  function section(a, theta) {
    a = Math.min(n, Math.max(0, a));
    const t = centre(a + 0.01)
      .sub(centre(a - 0.01))
      .normalize();
    const up = V(0, -t.z, t.y);
    const r = R * Math.max(0, rad(a)[0]) * (1 + lobes * Math.cos(5 * theta + 0.4 * a) * smooth(0.5, 2, a));
    return centre(a)
      .addScaledVector(up, r * Math.cos(theta))
      .add(V(r * Math.sin(theta), 0, 0));
  }
  const angle = (u) => -Math.PI + tau * u;
  patch(
    bind,
    (v, p, u, tile) => paint(p, { a: v * n, theta: angle(u), u, pale: tile === accent.fur }),
    around,
    n * per,
    (u, v) => section(v * n, angle(u)),
    (v) => (v * n > TIP ? accent.fur : main.fur),
  );
  return { section, n };
}

// Ear backs: dark brown points over an orange base, so they read from behind.
const earCoat = (v, p, u) =>
  mix(coat.flank, cocoa.light, smooth(0.15, 0.45, v) * (0.55 + 0.45 * Math.abs(Math.cos(u * Math.PI))))
    .lerp(C(cocoa.mid), smooth(0.4, 0.75, v))
    .lerp(C(cocoa.dark), smooth(0.8, 1, v));

// Legs: the trunk's coat where they leave the body, then dark brown stockings that fade
// in over a ragged edge (high on the forelegs, like a red fox's).
function limb(p, { t, u, pale }) {
  if (pale) return mix(cocoa.mid, cocoa.light, smooth(3.5, 4, t) * 0.5);
  const fore = p.z > 0,
    sock = fore ? 2.3 : 2.75;
  const inside = fore ? 0 : smooth(0.1, 0.06, Math.abs(p.x)) * smooth(1.1, 1.7, t);
  return body(p, { theta: Math.atan2(Math.abs(p.x) * 1.3, p.y - 0.43), pale: false })
    .lerp(C(coat.flank), smooth(1.2, 2.0, t) * 0.6)
    .lerp(C(cream.mid), fore ? 0.8 * smooth(0.22, 0.29, p.z) * smooth(0.25, 0.38, p.y) : inside * 0.8)
    .lerp(C(cocoa.mid), smooth(sock - 0.55, sock - 0.05, t + 0.22 * ragged(u)));
}

const fur = { tile: main.fur, n: 6, k: 5 };

// Where the head sits: one offset moves the skull, ears, nose and Crown together.
const [hy, hz] = [-0.05, -0.025];
const head = ([y, z, ...rest]) => [y + hy, z + hz, ...rest];
const EAR = [0.126, 0.94 + hy, 0.415 + hz];

export default {
  name: 'Fox',
  skeleton: {
    hip: [0.47, -0.18],
    chest: [0.47, 0.03],
    neck: [0.57, 0.2],
    head: head([0.755, 0.345]),
    tail: [0.5, -0.37],
    tip: [0.69, -0.79],
    ear: EAR,
    hind: { x: 0.112, hip: [0.47, -0.18], thigh: 0.205, shin: 0.22, hock: [0.13, -0.235], toe: -0.135 },
    fore: { x: 0.114, shoulder: [0.43, 0.18], arm: 0.19, fore: 0.215, wrist: [0.095, 0.19], toe: 0.265 },
    withers: [0.608, 0.1],
    saddle: 0.68,
    crown: { top: head([0.976, 0.447]), bridge: head([0.835, 0.65]) },
    rump: 0.6,
  },
  sculpt(r) {
    const { j } = r;
    // Rump to the back of the skull, a kit's body: a round rump, broad haunches, a soft
    // waist, a deep chest that reaches the elbows, and a short neck carried up.
    const trunk = loft(
      r.flesh,
      [
        [0.47, -0.43, 0, 0, 0, 2.4],
        [0.475, -0.418, 0.11, 0.07, 0.08, 2.4],
        [0.475, -0.39, 0.19, 0.1, 0.14, 2.4],
        [0.47, -0.32, 0.232, 0.115, 0.185, 2.35],
        [0.467, -0.225, 0.24, 0.118, 0.2, 2.3],
        [0.47, -0.12, 0.215, 0.104, 0.2, 2.25],
        [0.465, -0.025, 0.222, 0.115, 0.235, 2.15],
        [0.457, 0.055, 0.235, 0.142, 0.262, 2.0],
        [0.459, 0.125, 0.232, 0.15, 0.262, 1.85],
        [0.477, 0.19, 0.21, 0.136, 0.238, 1.75],
        [0.52, 0.238, 0.19, 0.12, 0.196, 1.75],
        [0.567, 0.268, 0.175, 0.108, 0.158, 1.8],
        [0.613, 0.292, 0.162, 0.098, 0.125, 1.9],
        [0.655, 0.313, 0.132, 0.082, 0.094, 2.0],
        [0.676, 0.332, 0.067, 0.045, 0.049, 2.0],
        [0.682, 0.343, 0, 0, 0, 2.0],
      ],
      body,
      {
        per: 3,
        around: 30,
        keel: 0.3,
        upright: 0.35,
        swell: [{ at: [0.35, -0.19], size: [0.15, 0.15], out: 0.03, down: 0.05 }],
      },
    );
    // Head: a big round kit's skull with full cheeks, a flat face for the eyes, and a
    // narrow, pointed (but short) fox muzzle. Cream rises up the cheeks.
    const skull = loft(
      j.Hood,
      [
        [0.765, 0.315, 0.0, 0.0, 0.0, 1.9],
        [0.77, 0.334, 0.119, 0.104, 0.102, 1.9],
        [0.772, 0.377, 0.195, 0.17, 0.17, 1.95],
        [0.77, 0.428, 0.238, 0.193, 0.198, 2.0],
        [0.763, 0.482, 0.247, 0.193, 0.207, 2.0],
        [0.755, 0.528, 0.232, 0.18, 0.202, 1.95],
        [0.745, 0.561, 0.193, 0.15, 0.182, 1.75],
        [0.736, 0.588, 0.147, 0.113, 0.15, 1.4],
        [0.73, 0.615, 0.12, 0.095, 0.119, 1.1],
        [0.726, 0.65, 0.104, 0.083, 0.101, 1.0],
        [0.724, 0.688, 0.088, 0.071, 0.083, 1.0],
        [0.724, 0.723, 0.068, 0.059, 0.065, 1.0],
        [0.726, 0.75, 0.044, 0.042, 0.044, 1.0],
        [0.728, 0.765, 0.019, 0.019, 0.02, 1.0],
        [0.729, 0.77, 0.0, 0.0, 0.0, 1.0],
      ].map(head),
      face,
      { per: 4, around: 32, square: 2.1 },
    );
    const head3 = on(skull),
      chest = on(trunk);
    for (const s of [1, -1]) {
      eye(j.Hood, decal(skull, 6.35, s * 0.93), {
        r: 0.058,
        wide: 0.95,
        color: '#ff9e2d',
        rim: '#59233a',
        ring: '#3a1626',
        lash: '#2a1222',
        brow: '#813126',
        tilt: 0.14,
      });
      ear(r.ear(s), s, EAR, {
        height: 0.2,
        width: 0.112,
        depth: 0.027,
        lean: [0.2, 0.15],
        coat: earCoat,
        lining,
        tiles: [trim.fur, finish.fur],
      });
      smile(j.Hood, skull, s, [8.6, 13.7], (a) => 2.0 + 0.85 * smooth(9, 13.7, a), { up: 0.3, w: 0.005 });
      // Cheek ruffs: broad cream locks sweeping out and back past the skull, the card's
      // signature, so the head is wide from behind.
      ruff(
        j.Hood,
        (v) => mix(cream.mid, cream.white, 0.3 + 0.6 * v),
        4,
        (k) => {
          const { p, n } = head3(4.3 - 0.6 * k, s * (1.45 + 0.8 * k), -0.01);
          const out = V(s, 0.25 - 0.9 * k, 0).normalize();
          return {
            root: p,
            tip: p
              .clone()
              .addScaledVector(out, 0.12)
              .add(V(0, 0, -0.05))
              .addScaledVector(n, 0.01),
            normal: V(0, 0.15, 1).addScaledVector(n, 0.35).normalize(),
            width: 0.11,
            lift: 0.05,
          };
        },
        { ...fur, tile: accent.fur },
      );
    }
    // A flame of orange fur on the crown, lying back between the ears, like the card's.
    ruff(
      j.Hood,
      (v) => mix(coat.flank, coat.glow, v * 0.8),
      3,
      (k) => {
        const { p, n, along } = head3(4.6 - 0.6 * Math.abs(k - 0.5), (k - 0.5) * 0.6, 0);
        return {
          root: p,
          tip: p
            .clone()
            .addScaledVector(n, 0.015)
            .addScaledVector(along, -0.12)
            .add(V((k - 0.5) * 0.05, 0, 0)),
          normal: n,
          width: 0.085,
        };
      },
      fur,
    );
    nose(j.Hood, [0, 0.737 + hy, 0.761 + hz], 0.04, [cocoa.dark, cocoa.mid, cocoa.light]);
    // Chest ruff: broad cream locks falling from the throat over the chest.
    ruff(
      r.flesh,
      (v) => mix(cream.white, cream.mid, v * 0.5),
      5,
      (k) => {
        const { p, n } = chest(11.2 - 0.6 * Math.abs(k - 0.5), Math.PI - (k - 0.5) * 1.6, 0);
        return {
          root: p,
          tip: p
            .clone()
            .addScaledVector(n, 0.022)
            .add(V(0, -0.1, 0)),
          normal: n,
          width: 0.11,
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
              [0, 0.036, 0.045, 0, 0.05],
              [1, 0.058, 0.066, 0, 0.025],
              [1.6, 0.064, 0.075, 0],
              [2, 0.058, 0.066, -0.004],
              [2.5, 0.052, 0.057, 0],
              [3, 0.05, 0.053, 0],
              [3.5, 0.052, 0.055, 0],
              [4, 0.056, 0.06, 0],
            ]
          : [
              [0, 0.027, 0.03, 0, 0.07],
              [1, 0.062, 0.066, 0.013, 0.045],
              [1.5, 0.082, 0.086, 0.005, 0.01],
              [2, 0.064, 0.072, 0.005],
              [2.5, 0.054, 0.064, -0.005],
              [3, 0.05, 0.053, -0.005],
              [3.5, 0.051, 0.055, 0],
              [4, 0.056, 0.06, 0],
            ],
        { sock: l.fore ? 2.3 : 2.75, top: 0.03, n: 10, tiles: [main.fur, trim.fur] },
      );
      paw(l, {
        len: 0.13,
        wide: 0.115,
        high: 0.07,
        color: [cocoa.mid, cocoa.light],
        claw: '#24101c',
        pad: ['#6a3446', '#3e1a2c'],
        tile: trim.fur,
      });
    }
    // The brush: very long and very bushy, the biggest fluffy shape on the fox, carried
    // back and up so the camera behind sees it; cream underneath and a cream tip all round
    // (the tip's coat band closes to nothing, so the tip is all accent).
    const brushTail = on(
      brushLoft(
        r.tail,
        [
          [0.5, -0.34],
          [0.54, -0.47],
          [0.62, -0.6],
          [0.73, -0.72],
          [0.84, -0.84],
          [0.93, -0.97],
        ],
        [0, 0.7, 0.86, 0.95, 1, 1, 0.96, 0.86, 0.68, 0.4, 0],
        0.195,
        brush,
      ),
    );
    // A few broad clumps along both sides, lying back along the brush with their tips
    // just off it, so its outline is soft but it stays one big fluffy shape.
    ruff(
      r.tail,
      (v) => mix(coat.flank, coat.light, v * 0.6),
      6,
      (k, i) => {
        const side = i % 2 ? -1 : 1;
        const { p, n, along } = brushTail(2.6 + 4.2 * k, side * (1.45 + 0.25 * k), 0);
        return {
          root: p,
          tip: p.clone().addScaledVector(n, 0.03).addScaledVector(along, 0.18),
          normal: n,
          width: 0.19,
          lift: 0.06,
        };
      },
      { ...fur, n: 5, k: 4 },
    );
    ruff(
      r.tail,
      (v) => mix(cream.mid, cream.white, v * 0.8),
      4,
      (k) => {
        const { p, n, along } = brushTail(8.75, -Math.PI + (k + 0.5) * (Math.PI / 2), 0);
        return {
          root: p,
          tip: p.clone().addScaledVector(n, 0.012).addScaledVector(along, 0.11),
          normal: n,
          width: 0.09,
        };
      },
      { ...fur, tile: accent.fur },
    );
  },
  motion: {
    // The tail is sculpted half raised, a happy kit's brush; it lifts a little in the
    // trot (so the camera behind sees its length and cream tip) and streams back, low and
    // stretched, at a gallop.
    carry: { scamper: -0.05, gallop: -0.85, leap: -0.35, swim: -0.7 },
    // A springy trot: 0.3 s cycle, 1.35 m per stride at 4.5 m/s, each paw down for 0.09 s
    // (0.405 m of ground), a high step and a bouncy body.
    scamper: {
      cycle: 0.3,
      duty: 0.3,
      lift: [0.13, 0.11],
      bob: 0.024,
      tail: 0.2,
      sway: { tail: 0.2, tip: 0.26 },
    },
    gallop: { cycle: 0.3, duty: 0.22, bob: 0.02, flex: 0.2, sway: { tail: 0.08, tip: 0.12 } },
    swim: { fold: [0.9, 0.5] },
    pose: (clip, t, frame) => {
      const wave = (k, phase = 0) => Math.sin(2 * Math.PI * (k * t + phase));
      // Idle: a slow swish of the big brush (zero at t = 0 and 1, so frame 0 stays the bind
      // pose).
      if (clip === 'Idle')
        return { Tail: [0, 0.1 * wave(1), 0], Tip: [0.04 * wave(2), 0.1 * wave(1) + 0.06 * wave(2), 0] };
      // Gallop: low and stretched.
      if (clip === 'Gallop') frame.root[1] -= 0.015;
      if (clip !== 'Leap') return {};
      // Leap: a fox's pounce. Over the top the forelegs reach far forward and down, the
      // nose dips toward the prey, the hind legs trail and the brush flares up behind;
      // it eases back to the kit's landing reach by t = 1.
      const pounce = smooth(0.42, 0.72, t) * (1 - 0.6 * smooth(0.86, 1, t));
      for (const [id, leg] of Object.entries(frame.legs)) {
        if (id.endsWith('F')) {
          leg.rel = [leg.rel[0] + 0.05 * pounce, leg.rel[1] + 0.1 * pounce];
          leg.fold += (-0.3 - leg.fold) * pounce;
        } else {
          leg.rel = [leg.rel[0] + 0.02 * pounce, leg.rel[1] - 0.09 * pounce];
          leg.fold += 0.25 * pounce;
        }
      }
      return {
        Root: [0.1 * pounce, 0, 0],
        Neck: [-0.05 * pounce, 0, 0],
        Hood: [0.12 * pounce, 0, 0],
        Tail: [-0.3 * pounce, 0, 0],
        Tip: [0.1 * pounce, 0, 0],
      };
    },
  },
};
