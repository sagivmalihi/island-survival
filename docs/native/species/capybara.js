// A capybara pup, the old cast's capybara on four legs: warm chestnut-brown coat with a
// darker saddle, a tan muzzle, cheeks and belly, a dark brown nose pad and feet, brown
// eyes. A loaf of bread on short sturdy legs: a deep barrel, a broad round rump, a deep
// heavy head carried level with the back on almost no neck, a big blunt square muzzle
// with a calm, content smile, small round ears set high and back, a tiny stub tail and
// slightly webbed toes. The calmest animal in the cast. See ANIMALS.md.
import { C, V, puff, main, accent, trim, finish } from '../skin.js';
import { loft, on, decal, eye, smile, stripe, lock, ear, leg, tail, mix, smooth } from '../quadruped.js';

// The old capybara's palette (git show main:docs/native/capybara.js), deepened a touch
// because the game's light lifts mid-tones. Shade with colour, never grey.
const coat = { deep: '#5e2412', saddle: '#86391d', flank: '#b45c2a', light: '#d48040' };
const tan = { light: '#f7c987', mid: '#e5a65c', shade: '#c47e45' };
const dark = { deep: '#3a1a1c', mid: '#5c2c22', light: '#80432c' };
const lining = ['#6e3a36', '#c27064', '#e8a088'];

// Every length below is drawn at design size and scaled by K, so the whole pup can grow
// or shrink in one place (ANIMALS-ART.md: top of the head 0.8 to 1.1 m for the small build).
const K = 1.08;
const P = (a) => a.map((x) => x * K);
// Where the head sits: one offset moves the skull, ears, nose and Crown together.
const [hy, hz] = [0, 0];
const head = ([y, z]) => P([y + hy, z + hz]);
// Loft knots [y, z, halfWidth, top, bottom, edge, square]: the lengths scale.
const knots = (rows, shift = ([y, z]) => [y, z]) =>
  rows.map(([y, z, w, t, b, ...rest]) => [...P(shift([y, z])), ...P([w, t, b]), ...rest]);

// The trunk: a darker saddle and spine over the back (what the camera behind sees),
// warm flanks, a tan belly.
function body(p, { theta, pale }) {
  const up = Math.abs(theta),
    z = p.z / K;
  if (pale) return mix(tan.mid, tan.shade, smooth(2.9, 2.2, up) * 0.5 + smooth(0.0, -0.4, z) * 0.2);
  const saddle = smooth(1.5, 0.5, up);
  const spine = smooth(0.42, 0.06, up) * smooth(0.36, 0.2, z);
  return mix(coat.light, coat.flank, smooth(2.1, 1.3, up))
    .lerp(C(coat.saddle), saddle * 0.85)
    .lerp(C(coat.deep), spine * 0.7);
}

// The head: the coat with a darker cap, tan rising up the cheeks and the muzzle.
function face(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(tan.light, tan.mid, smooth(1.4, 2.8, up) * 0.6);
  const cap = smooth(0.9, 0.1, up) * smooth(9, 5, a);
  return mix(coat.light, coat.flank, smooth(1.6, 0.6, up))
    .lerp(C(coat.saddle), cap * 0.7)
    .lerp(C(tan.mid), smooth(1.2, 1.9, up) * 0.4);
}

// Legs: the trunk's coat where they leave it, then dark brown feet fading in raggedly.
const ragged = (u) => Math.abs(((u * 7) % 1) - 0.5) * 2;
function limb(p, { t, u, pale }) {
  if (pale) return mix(dark.mid, dark.light, smooth(3.4, 4, t) * 0.6);
  const sock = 3.0;
  return body(p, { theta: Math.atan2(Math.abs(p.x) * 1.3, p.y - 0.47 * K), pale: false })
    .lerp(C(coat.flank), smooth(1.2, 2.2, t) * 0.6)
    .lerp(C(dark.mid), smooth(sock - 0.6, sock - 0.05, t + 0.2 * ragged(u)));
}

// A capybara foot: a broad soft oval, blunt toes joined by a little web (four in front,
// three behind), short hoof-like nails and dark pads. Dyes with the trim (the points).
function foot(l, { len, wide, high, toes }) {
  [len, wide, high] = P([len, wide, high]);
  const w = l.weight;
  const { x } = l.toe,
    z = l.toe.z - len * 0.5;
  const skin = [dark.mid, dark.light];
  puff(w, skin, [x, high * 0.5, z], [wide * 0.5, high * 0.5, len * 0.5], [], 12, -0.25, trim.fur);
  puff(w, '#2b1416', [x, 0.006, z - len * 0.12], [wide * 0.3, 0.006, len * 0.2], [], 7, 0, finish.plain);
  const spread = toes === 4 ? 0.26 : 0.32;
  for (let i = 0; i < toes; i++) {
    const k = i - (toes - 1) / 2;
    const across = k * spread * wide,
      back = Math.abs(k) > 1 ? 0.14 * len : 0;
    const tz = z + len * 0.32 - back;
    puff(
      w,
      skin,
      [x + across, high * 0.36, tz + len * 0.05],
      [wide * 0.17, high * 0.4, len * 0.24],
      [],
      8,
      0,
      trim.fur,
    );
    puff(
      w,
      '#2b1416',
      [x + across, 0.004, tz + len * 0.03],
      [wide * 0.1, 0.004, len * 0.09],
      [],
      5,
      0,
      finish.plain,
    );
    puff(
      w,
      '#3a2622',
      [x + across * 1.05, high * 0.16, tz + len * 0.2],
      [wide * 0.075, high * 0.13, len * 0.07],
      [0.5, 0, 0],
      6,
      0,
      finish.plain,
    );
  }
  // The web: a thin flat skin between the toes, low on the ground.
  puff(
    w,
    dark.mid,
    [x, high * 0.22, z + len * 0.32],
    [wide * 0.42, high * 0.12, len * 0.16],
    [],
    10,
    0,
    trim.fur,
  );
}

// A lock laid along a lofted surface: from (a0, theta0) to (a1, theta1), its tip lifted
// h off the skin, so it follows the curve of a cheek or a rump instead of standing off it.
function lay(bind, paint, surface, [a0, t0], [a1, t1], { h = 0.012, ...opts }) {
  const { p, n } = surface(a0, t0, 0);
  lock(bind, paint, p.toArray(), surface(a1, t1, h * K).p.toArray(), n.toArray(), {
    ...fur,
    ...opts,
    width: (opts.width ?? 0.1) * K,
  });
}

const fur = { tile: main.fur, n: 6, k: 5 };
const EAR = [0.118, 0.83, 0.32];

export default {
  name: 'Capybara',
  skeleton: {
    hip: P([0.5, -0.24]),
    chest: P([0.5, 0.06]),
    neck: P([0.56, 0.22]),
    head: head([0.65, 0.3]),
    tail: P([0.55, -0.47]),
    tip: P([0.52, -0.53]),
    ear: [EAR[0] * K, ...head([EAR[1], EAR[2]])],
    hind: {
      x: 0.14 * K,
      hip: P([0.5, -0.24]),
      thigh: 0.22 * K,
      shin: 0.24 * K,
      hock: P([0.17, -0.25]),
      toe: -0.135 * K,
    },
    fore: {
      x: 0.14 * K,
      shoulder: P([0.45, 0.25]),
      arm: 0.2 * K,
      fore: 0.22 * K,
      wrist: P([0.12, 0.17]),
      toe: 0.255 * K,
    },
    withers: P([0.7, 0.1]),
    saddle: 0.85 * K,
    crown: { top: head([0.86, 0.4]), bridge: head([0.76, 0.545]) },
    rump: 0.7 * K,
  },
  sculpt(r) {
    const { j } = r;
    // The loaf: a broad round rump, a long deep barrel, a short thick neck.
    const trunk = loft(
      r.flesh,
      knots([
        [0.52, -0.525, 0, 0, 0, 2.75],
        [0.53, -0.515, 0.1, 0.08, 0.08, 2.75],
        [0.53, -0.48, 0.195, 0.155, 0.16, 2.7],
        [0.52, -0.42, 0.25, 0.21, 0.215, 2.55],
        [0.505, -0.33, 0.272, 0.235, 0.245, 2.4],
        [0.49, -0.22, 0.272, 0.238, 0.252, 2.25],
        [0.48, -0.1, 0.266, 0.236, 0.256, 2.2],
        [0.475, 0.02, 0.26, 0.23, 0.252, 2.15],
        [0.48, 0.12, 0.245, 0.215, 0.24, 2.1],
        [0.5, 0.2, 0.222, 0.195, 0.215, 2.0],
        [0.535, 0.26, 0.195, 0.165, 0.175, 2.0],
        [0.58, 0.305, 0.165, 0.13, 0.145, 2.0],
        [0.615, 0.345, 0.13, 0.1, 0.12, 2.0],
        [0.635, 0.375, 0.07, 0.055, 0.065, 2.0],
        [0.64, 0.385, 0, 0, 0, 2.0],
      ]),
      body,
      {
        per: 4,
        around: 30,
        keel: 0.2,
        upright: 0.2,
        swell: [
          { at: P([0.42, -0.27]), size: P([0.17, 0.16]), out: 0.03 * K, down: 0.03 * K },
          { at: P([0.4, 0.19]), size: P([0.14, 0.12]), out: 0.015 * K, down: 0.02 * K },
        ],
      },
    );
    // Head: a deep box with full cheeks, a flat top and a big blunt square muzzle.
    const skull = loft(
      j.Hood,
      knots(
        [
          [0.66, 0.26, 0, 0, 0, 1.9, 2.4],
          [0.665, 0.27, 0.1, 0.1, 0.1, 1.9, 2.4],
          [0.668, 0.3, 0.165, 0.168, 0.16, 1.75, 2.4],
          [0.668, 0.35, 0.198, 0.198, 0.178, 1.6, 2.4],
          [0.664, 0.4, 0.2, 0.208, 0.172, 1.6, 2.4],
          [0.66, 0.45, 0.19, 0.188, 0.16, 1.7, 2.4],
          [0.655, 0.5, 0.16, 0.152, 0.145, 1.65, 2.5],
          [0.65, 0.55, 0.142, 0.125, 0.135, 1.55, 2.6],
          [0.648, 0.6, 0.138, 0.122, 0.13, 1.55, 2.7],
          [0.648, 0.64, 0.135, 0.12, 0.126, 1.55, 2.8],
          [0.649, 0.672, 0.13, 0.114, 0.12, 1.55, 3.0],
          [0.65, 0.692, 0.112, 0.097, 0.104, 1.55, 3.0],
          [0.651, 0.703, 0.072, 0.062, 0.066, 1.55, 2.8],
          [0.652, 0.707, 0, 0, 0, 1.55, 2.6],
        ],
        ([y, z]) => [y + hy, z + hz],
      ),
      face,
      { per: 4, around: 32 },
    );
    const face3 = on(skull),
      back = on(trunk);
    for (const s of [1, -1]) {
      eye(j.Hood, decal(skull, 5.9, s * 1.18), {
        r: 0.052 * K,
        wide: 0.95,
        color: '#b8722c',
        rim: '#4e2412',
        ring: '#2a1418',
        lash: '#24121a',
        brow: coat.saddle,
        tilt: 0.04,
      });
      ear(r.ear(s), s, [EAR[0] * K, ...head([EAR[1], EAR[2]])], {
        height: 0.068 * K,
        width: 0.058 * K,
        depth: 0.022 * K,
        shape: 'round',
        lean: [0.45, 0.45],
        coat: (v) => mix(dark.light, dark.mid, v * 0.6),
        lining,
        tiles: [trim.fur, finish.fur],
      });
      // The mouth: from under the nose pad, out along the front of the muzzle and back
      // along its side, the corner turning up into a calm smile.
      smile(j.Hood, skull, s, [7.8, 12.55], (a) => 2.2 + (Math.PI - 2.2) * smooth(10.6, 12.55, a) ** 1.4, {
        up: 0.45,
        w: 0.0065,
      });
      // Cheek ruff: three broad tan locks overlapping at the back of the big cheek, so
      // the lighter cheeks frame the head from behind.
      for (let k = 0; k < 3; k++)
        lay(
          j.Hood,
          (v) => mix(tan.mid, tan.light, 0.2 + 0.6 * v),
          face3,
          [3.3 - 0.35 * k, s * (1.45 + 0.32 * k)],
          [1.5 - 0.25 * k, s * (1.6 + 0.42 * k)],
          { width: 0.1, lift: 0.14, h: 0.02, thick: 0.7, tile: accent.fur },
        );
      // Haunch fur: a lock falling over the back of the thigh.
      const hind = r.legs.find((l) => !l.fore && l.s === s);
      const root = hind.hip
        .clone()
        .lerp(hind.knee, 0.5)
        .add(V(s * 0.08, 0, -0.1).multiplyScalar(K));
      lock(
        hind.weight,
        (v) => mix(coat.flank, coat.light, v * 0.5),
        root.toArray(),
        root
          .clone()
          .add(V(-s * 0.005, -0.11, -0.02).multiplyScalar(K))
          .toArray(),
        [s * 0.78, 0, -0.62],
        { ...fur, width: 0.11 * K },
      );
    }
    // Rump fur: one broad lock each side of the round rump, hanging down and out like
    // the wolf's haunch locks, so the rump reads furry from behind and the top of the
    // loaf stays smooth.
    for (const s of [-1, 1]) {
      const { p, n } = back(2.05, s * 1.2, 0);
      lock(
        r.flesh,
        (v) => mix(coat.saddle, coat.flank, 0.3 + v * 0.5),
        p.toArray(),
        p
          .clone()
          .addScaledVector(n, 0.01 * K)
          .add(V(s * 0.02, -0.1, -0.01).multiplyScalar(K))
          .toArray(),
        n.toArray(),
        { ...fur, width: 0.13 * K, thick: 0.4, lift: 0.1 },
      );
    }
    // The nose pad: a broad dark cushion over the blunt front of the muzzle, with two
    // nostril slits on top, and a split lip running down to the mouth.
    const [ny, nz] = head([0.668, 0.678]);
    puff(
      j.Hood,
      [dark.deep, dark.mid, dark.light],
      [0, ny, nz],
      P([0.124, 0.072, 0.036]),
      [-0.6, 0, 0],
      20,
      0.1,
      trim.fur,
    );
    for (const s of [1, -1])
      puff(
        j.Hood,
        '#1e0e12',
        [s * 0.05 * K, ny + 0.022 * K, nz + 0.024 * K],
        P([0.022, 0.008, 0.008]),
        [-0.55, s * 0.25, s * 0.45],
        10,
        0,
        finish.glass,
      );
    puff(
      j.Hood,
      '#f4ddc8',
      [0.02 * K, ny + 0.045 * K, nz],
      P([0.03, 0.008, 0.012]),
      [-0.55, 0, 0],
      7,
      0,
      finish.glint,
    );
    stripe(j.Hood, skull, [12.55, 12.97], () => Math.PI, 0.0065, '#24182a');
    for (const l of r.legs) {
      leg(
        l,
        limb,
        (l.fore
          ? [
              [0, 0.05, 0.06, 0, 0.06],
              [1, 0.075, 0.08, 0, 0.03],
              [1.6, 0.08, 0.09, 0],
              [2, 0.072, 0.08, -0.005],
              [2.5, 0.066, 0.07, 0],
              [3, 0.064, 0.066, 0],
              [3.5, 0.066, 0.068, 0],
              [4, 0.07, 0.072, 0],
            ]
          : [
              [0, 0.04, 0.045, 0, 0.08],
              [1, 0.08, 0.085, 0.015, 0.05],
              [1.5, 0.1, 0.1, 0.005, 0.01],
              [2, 0.08, 0.088, 0.005],
              [2.5, 0.068, 0.078, -0.005],
              [3, 0.062, 0.066, -0.005],
              [3.5, 0.064, 0.066, 0],
              [4, 0.07, 0.072, 0],
            ]
        ).map(([t, ...rest]) => [t, ...P(rest)]),
        { sock: 3.0, top: 0.03 * K, n: 10, pawTop: 0.05 * K, tiles: [main.fur, trim.fur] },
      );
      foot(
        l,
        l.fore
          ? { len: 0.15, wide: 0.14, high: 0.075, toes: 4 }
          : { len: 0.17, wide: 0.14, high: 0.075, toes: 3 },
      );
    }
    // The stub: a tiny round tail tucked into the rump.
    tail(r, 'stub', (p, { pale }) => (pale ? C(tan.shade) : C(coat.saddle)), {
      path: [P([0.56, -0.48]), P([0.545, -0.52]), P([0.52, -0.55])],
      radius: 0.045 * K,
    });
  },
  // Gaits. Scamper is a brisk waddling trot (LF and RH land at 0, so it cross-fades with
  // the gallop): cycle 0.3 s, so the ground moves 1.35 m per cycle and each paw is down for
  // 0.3 of it (a 0.405 m stance). The rump rolls over whichever hind leg carries it and the
  // body swings a little side to side. Gallop: a bounding gallop at 7.2 m/s with the
  // wolf's landing phases. Swim: the forelegs tucked under the chest paddling gently, the
  // hind legs kicking hard, the head carried high with the nose and ears up.
  motion: {
    scamper: {
      cycle: 0.3,
      duty: 0.3,
      lift: [0.09, 0.08],
      neck: 0.12,
      head: -0.08,
      tail: 0.1,
      sway: { root: 0.05, chest: -0.06, head: 0.03 },
    },
    gallop: {
      cycle: 0.28,
      duty: 0.2,
      flex: 0.2,
      fold: [
        [0.5, 2.1, 0],
        [0.3, 1.3, 0],
      ],
    },
    swim: { duration: 1.0, tuck: [[0.13 * K, 0.05 * K, 1.3], null], paddle: [0.35, 0], sway: { root: 0.03 } },
    pose(clip, t, frame) {
      const w = (k = 1, phase = 0) => Math.sin(2 * Math.PI * (k * t + phase));
      const flick = (c, h = 0.045) => Math.sin(Math.PI * smooth(c - h, c + h, t)) ** 2;
      if (clip === 'Idle')
        // Calmer than the kit's look about, a slow content dip of the head, and an ear
        // flick each side. Every offset is zero at t = 0 and 1.
        return {
          Neck: [0.03 * (1 - Math.cos(2 * Math.PI * t)), -0.1 * w(), 0],
          Hood: [0.04 * (1 - Math.cos(2 * Math.PI * t)), -0.06 * w(), 0],
          EarL: [0, -0.15 * flick(0.3), 0.45 * flick(0.3)],
          EarR: [0, 0.15 * flick(0.78), -0.45 * flick(0.78)],
        };
      if (clip === 'Scamper') {
        // The waddle: the rump rolls toward the planted hind leg (RH down from 0, LH from
        // 0.5) and shifts over it; the chest and head roll back so the face stays level.
        const roll = Math.cos(2 * Math.PI * (t - 0.15));
        frame.root[0] -= 0.012 * K * roll;
        return { Root: [0, 0, 0.07 * roll], Chest: [0, 0, -0.035 * roll], Hood: [0, 0, -0.03 * roll] };
      }
      if (clip === 'Swim') {
        // Strong hind kicks: each hind paw sweeps back low and pushed flat, then comes
        // forward high and curled.
        for (const [id, phase] of [
          ['LH', 0.5],
          ['RH', 0],
        ]) {
          const ph = 2 * Math.PI * (t + phase);
          frame.legs[id] = {
            rel: [K * (0.1 - 0.07 * Math.sin(ph)), K * (-0.1 + 0.15 * Math.cos(ph))],
            fold: 0.7 - 0.55 * Math.sin(ph),
          };
        }
        return {
          Neck: [-0.05, 0, 0],
          Hood: [-0.13, 0, 0],
          EarL: [0.35, 0, 0],
          EarR: [0.35, 0, 0],
        };
      }
      return {};
    },
  },
};
