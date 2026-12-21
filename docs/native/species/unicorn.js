// A unicorn foal, the old cast's unicorn on four legs: a white-lilac pony with a pastel
// rainbow mane, forelock and tail (pink, blue, mint, yellow, lilac), a gold spiral horn,
// purple eyes with lashes, a soft pink muzzle and a blush, lilac socks and hooves. A foal:
// a big round head with a short dished face, a short deep round body, sturdy legs with
// knobbly knees, a round rump. Built on quadruped.js like species/wolf.js (see ANIMALS.md);
// the hooves, horn, mane and hair tail are this file's own parts.
import { C, V, tau, horn, patch, main, accent, trim, finish } from '../skin.js';
import { loft, on, decal, eye, smile, ear, leg, mix, smooth, spline, chain } from '../quadruped.js';

// Palette: the old unicorn's (git show main:docs/native/unicorn.js), saturated for the
// game's light. The coat is white on top and turns a pale lilac lower down.
const coat = { white: '#fdf7ff', pale: '#f0e3ff', lilac: '#dcc6fa', deep: '#c3a6f1' };
const belly = { pale: '#f9e6f6', shade: '#e2c4f0' };
const muzzle = { pink: '#ffb3cc', deep: '#f08cb0', light: '#ffd6e2' };
const sock = { lilac: '#b68be8', deep: '#9468d8' };
const hoofs = { sole: '#3e1d5c', dark: '#5c2c86', mid: '#8a4cc0', light: '#c587e0' };
const goldHorn = ['#c25a16', '#fbaa32', '#ffe48e', '#fff6cc'];
const blushPink = '#ff9ab8';
// The rainbow: [deep at the root, mid, light at the tip].
const rainbow = [
  ['#e2448e', '#ff7db6', '#ffc6df'], // pink
  ['#3f74e6', '#65aaff', '#bde3ff'], // blue
  ['#1fae95', '#4fdcbc', '#bdfdea'], // mint
  ['#ee9d16', '#ffd447', '#fff2a6'], // yellow
  ['#8a4fe0', '#b88bff', '#e4d0ff'], // lilac
];
const hair = (i) => rainbow[((i % 5) + 5) % 5];

// The trunk: white along the back, pale lilac low on the flanks, a soft pink-lilac belly
// (the accent).
function body(p, { theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(belly.pale, belly.shade, smooth(2.9, 2.2, up) * 0.5);
  return mix(coat.white, coat.pale, smooth(0.6, 1.5, up)).lerp(C(coat.lilac), smooth(1.6, 2.3, up) * 0.55);
}

// The head's centre line from the back of the skull to the nose, bowed a little up, so the
// cranium is round and the face slopes down to the muzzle. Rows are [s, half-width, top,
// bottom, edge]: the pale (accent) band is the pink muzzle, which takes the whole nose end.
const back = [0.99, 0.335],
  nose = [0.765, 0.725];
const along = [nose[0] - back[0], nose[1] - back[1]];
const L = Math.hypot(...along);
const perp = [along[1] / L, -along[0] / L];
const centre = (s, bow = 0.032) => [
  back[0] + s * along[0] + 4 * bow * s * (1 - s) * perp[0],
  back[1] + s * along[1] + 4 * bow * s * (1 - s) * perp[1],
];
const headRows = [
  [0.0, 0, 0, 0, 2.9],
  [0.03, 0.112, 0.1, 0.095, 2.9],
  [0.1, 0.175, 0.154, 0.145, 2.9],
  [0.19, 0.205, 0.18, 0.17, 2.9],
  [0.29, 0.208, 0.182, 0.176, 2.9],
  [0.39, 0.192, 0.168, 0.168, 2.9],
  [0.49, 0.158, 0.138, 0.142, 2.85],
  [0.58, 0.126, 0.11, 0.115, 2.6],
  [0.67, 0.098, 0.09, 0.094, 2.1],
  [0.76, 0.087, 0.082, 0.086, 1.0],
  [0.84, 0.087, 0.08, 0.084, 0.15],
  [0.91, 0.082, 0.071, 0.077, 0.08],
  [0.96, 0.064, 0.053, 0.059, 0.08],
  [0.99, 0.034, 0.028, 0.031, 0.08],
  [1.0, 0, 0, 0, 0.08],
];
// The skull is a little squared (a broad forehead, full cheeks); the muzzle is round.
const headKnots = headRows.map(([s, w, top, bottom, edge]) => [
  ...centre(s),
  w,
  top,
  bottom,
  edge,
  2.15 - 0.2 * smooth(0.6, 0.85, s),
]);
const headAt = (s) => V(0, ...centre(s));
const headUp = V(0, perp[0], perp[1]);

// The face: coat white with a lilac shade under the jaw, a blush under each eye, warming
// into the pink muzzle before the tile changes so the edge is soft.
const blushAt = (s) =>
  headAt(0.47)
    .addScaledVector(headUp, -0.05)
    .add(V(s * 0.145, 0, 0));
function face(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale)
    return mix(muzzle.pink, muzzle.deep, smooth(1.2, 2.8, up) * 0.55).lerp(
      C(muzzle.light),
      smooth(0.9, 0.2, up) * 0.35,
    );
  const blush = Math.max(...[1, -1].map((s) => Math.exp(-((p.distanceTo(blushAt(s)) / 0.045) ** 2))));
  return mix(coat.white, coat.pale, smooth(0.6, 1.8, up))
    .lerp(C(coat.lilac), smooth(1.9, 2.7, up) * smooth(6.5, 3, a) * 0.6)
    .lerp(C(muzzle.pink), smooth(8.2, 9.8, a))
    .lerp(C(blushPink), blush * 0.6);
}

// Ear backs: coat white with a lilac tip (the points), lining pink.
const earCoat = (v) => mix(coat.white, coat.pale, v * 0.5).lerp(C(sock.lilac), smooth(0.6, 0.95, v));
const lining = ['#d9789c', '#f6a6bf', '#ffd3df'];

// Legs: the trunk's coat at the top, staying white-lilac down to the knee and hock, then a
// lilac sock below them fading in over a ragged edge.
const ragged = (u) => Math.abs(((u * 7) % 1) - 0.5) * 2;
const SOCK = 3.05;
function limb(p, { t, u, pale }) {
  if (pale) return mix(sock.lilac, sock.deep, smooth(3.3, 3.95, t) * 0.55);
  return body(p, { theta: Math.atan2(Math.abs(p.x) * 1.3, p.y - 0.6), pale: false })
    .lerp(C(coat.pale), smooth(1.0, 2.0, t) * 0.7)
    .lerp(C(sock.lilac), smooth(SOCK - 0.4, SOCK - 0.04, t + 0.18 * ragged(u)));
}

// A flowing lock of hair: a soft clump along a smooth path through `pts`, broad and
// rounded near the root, swelling a little, then tapering to a soft point. Unlike the
// kit's lock() it takes its weights vertex by vertex, so a long lock bends with the
// joints under it (the tail's three joints, the mane along the neck). `normal` is the
// direction its flatter side faces at the root.
function strand(
  bind,
  colors,
  pts,
  { width, thick = 0.5, normal, tile = accent.fur, n = 8, k = 9, sheen = 0.35 },
) {
  const path = spline(pts.map((p) => (Array.isArray(p) ? p : p.toArray())));
  const m = pts.length - 1;
  const knots = [];
  for (let i = 0; i <= k; i++) {
    const t = i / k;
    const half =
      (width / 2) * (0.62 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.25))) * (1 - t ** 2.4) ** 0.8;
    knots.push([...path(t * m), Math.max(0.0006, half * thick), Math.max(0.0008, half)]);
  }
  const [deep, mid, light] = colors.map(C);
  horn(
    bind,
    (v, p, u) => {
      const base =
        v < 0.45
          ? deep.clone().lerp(mid, smooth(0, 0.45, v))
          : mid.clone().lerp(light, smooth(0.45, 1, v) * 0.8);
      // A soft sheen down the middle of each flat face.
      const face = Math.abs(Math.cos(u * tau));
      return base.lerp(light, sheen * smooth(0.55, 0.95, face) * smooth(0.05, 0.3, v));
    },
    knots,
    n,
    tile,
    (Array.isArray(normal) ? V(...normal) : normal).clone().normalize().toArray(),
  );
}

// A rounded hoof with a clear rim: a dark sole, a darker band bulging where it meets the
// ground, a glossy lilac wall sloping back to a soft coronet. Bound to the leg's lowest
// bone; its front edge is the leg's toe (the pivot the gaits roll over).
function hoof(l, { len = 0.15, wide = 0.15 } = {}) {
  const { x } = l.toe;
  const toe = l.toe.z + 0.004;
  // [y, half-width scale, front set-back, heel set-in, colour]
  const rows = [
    [0.004, 0, 0.07, 0.07, hoofs.sole],
    [0.0, 0.84, 0.008, 0.008, hoofs.sole],
    [0.007, 1.0, 0.0, 0.0, hoofs.dark],
    [0.02, 1.02, 0.0, 0.0, hoofs.dark],
    [0.03, 0.97, 0.004, 0.004, hoofs.dark],
    [0.038, 0.97, 0.006, 0.006, hoofs.mid],
    [0.062, 0.93, 0.011, 0.01, hoofs.mid],
    [0.082, 0.88, 0.016, 0.015, hoofs.light],
    [0.093, 0.83, 0.019, 0.018, hoofs.light],
    [0.099, 0.6, 0.03, 0.03, hoofs.mid],
    [0.102, 0, 0.07, 0.07, hoofs.mid],
  ];
  const ny = rows.length - 1;
  patch(
    l.weight,
    (v) => {
      const i = Math.min(ny - 1, Math.floor(v * ny));
      return mix(rows[i][4], rows[i + 1][4], v * ny - i);
    },
    14,
    ny,
    (u, v) => {
      const [y, w, f, h] = rows[Math.round(v * ny)];
      const front = toe - f,
        heel = toe - len + h;
      const az = tau * (u - 0.5);
      return V(
        x + (wide / 2) * w * Math.sin(az),
        y,
        (front + heel) / 2 + ((front - heel) / 2) * Math.cos(az),
      );
    },
    trim.plain,
  );
}

// A small soft oval painted on a lofted surface through a decal: nostrils.
function spot(bind, at, rx, ry, paint, { tile = finish.plain, h = 0.0015, turn = 0 } = {}) {
  const [c, sn] = [Math.cos(turn), Math.sin(turn)];
  patch(
    bind,
    paint,
    16,
    3,
    (u, v) => {
      const x = rx * v * Math.cos(u * tau),
        y = ry * v * Math.sin(u * tau);
      return at(x * c - y * sn, x * sn + y * c, h * (1 - 0.3 * v));
    },
    tile,
    at.flip,
  );
}

const bump = (t, at, w) => Math.exp(-(((t - at) / w) ** 2));
const wave = (t, k = 1, phase = 0) => Math.sin(tau * (k * t + phase));

export default {
  name: 'Unicorn',
  skeleton: {
    hip: [0.66, -0.2],
    chest: [0.66, 0.06],
    neck: [0.75, 0.27],
    head: [0.95, 0.38],
    tail: [0.735, -0.4],
    tip: [0.66, -0.58],
    ear: [0.078, 1.1, 0.4],
    hind: { x: 0.14, hip: [0.65, -0.2], thigh: 0.25, shin: 0.27, hock: [0.25, -0.285], toe: -0.185 },
    fore: { x: 0.13, shoulder: [0.6, 0.27], arm: 0.19, fore: 0.28, wrist: [0.2, 0.22], toe: 0.285 },
    withers: [0.8, 0.15],
    saddle: 0.9,
    crown: { top: [1.13, 0.41], bridge: [0.97, 0.62] },
    rump: 0.8,
    // The tail hair's lower half, so it can stream and swish behind the kit's Tip.
    joints: [['TailEnd', 'Tip', [0, 0.44, -0.66]]],
  },
  sculpt(r) {
    const { j } = r;
    // Rump to the back of the skull: a round rump and haunches, a short round barrel and
    // belly, a deep chest, a thick neck rising from the withers.
    const trunk = loft(
      r.flesh,
      [
        [0.68, -0.455, 0, 0, 0, 2.3],
        [0.685, -0.44, 0.12, 0.08, 0.095, 2.3],
        [0.69, -0.405, 0.215, 0.115, 0.17, 2.3],
        [0.69, -0.33, 0.272, 0.13, 0.22, 2.3],
        [0.685, -0.23, 0.282, 0.13, 0.225, 2.25],
        [0.675, -0.13, 0.265, 0.128, 0.24, 2.2],
        [0.665, -0.02, 0.3, 0.135, 0.3, 2.1],
        [0.662, 0.08, 0.298, 0.142, 0.31, 2.0],
        [0.67, 0.17, 0.258, 0.155, 0.29, 1.9],
        [0.7, 0.25, 0.215, 0.165, 0.245, 1.85],
        [0.75, 0.31, 0.185, 0.16, 0.195, 1.85],
        [0.82, 0.35, 0.16, 0.14, 0.15, 1.9],
        [0.89, 0.372, 0.143, 0.115, 0.12, 1.95],
        [0.955, 0.38, 0.128, 0.095, 0.1, 2.0],
        [1.0, 0.378, 0.09, 0.065, 0.07, 2.0],
        [1.02, 0.372, 0, 0, 0, 2.0],
      ],
      body,
      {
        per: 3,
        around: 30,
        keel: 0.2,
        upright: 0.35,
        swell: [
          { at: [0.47, -0.25], size: [0.2, 0.17], out: 0.065, down: 0.06 },
          { at: [0.5, 0.24], size: [0.15, 0.12], out: 0.02, down: 0 },
        ],
      },
    );
    const skull = loft(j.Hood, headKnots, face, { per: 3, around: 32, square: 2.15 });
    const head = on(skull),
      neck = on(trunk);
    for (const s of [1, -1]) {
      eye(j.Hood, decal(skull, 5.4, s * 0.98), {
        r: 0.058,
        wide: 0.9,
        color: '#a862f2',
        rim: '#4e1f78',
        ring: '#2a1240',
        lash: '#2a1636',
        brow: '#b79ad8',
        tilt: 0.06,
        flick: 1.3,
      });
      ear(r.ear(s), s, [0.078, 1.1, 0.4], {
        height: 0.16,
        width: 0.07,
        depth: 0.026,
        lean: [0.14, 0.1],
        coat: earCoat,
        lining,
        tiles: [trim.fur, finish.fur],
      });
      smile(j.Hood, skull, s, [10.2, 13.6], (a) => 2.1 + 0.65 * smooth(10.2, 13.6, a), {
        up: 0.35,
        w: 0.0055,
        color: '#a2466e',
      });
      // Three gold sparkles on the cheek behind the eye, like the old card's.
      for (const [da, dt, size] of [
        [-1.4, 0.55, 0.011],
        [-1.0, 0.75, 0.008],
        [-1.75, 0.8, 0.007],
      ])
        spot(j.Hood, decal(skull, 5.4 + da, s * (0.98 + dt)), size, size, goldHorn.slice(1).reverse(), {
          tile: finish.gold,
          h: 0.002,
        });
      // Nostrils: soft dark-pink ovals on the front of the muzzle.
      spot(j.Hood, decal(skull, 11.9, s * 0.66), 0.019, 0.009, ['#8e2f5a', '#c0587e', '#e07c9e'], {
        turn: 0.5,
      });
    }
    // The horn: a gold spiral rising from the forehead in front of the ears (the hat
    // sits behind it, between the ears).
    {
      const { p, n } = head(4.6, 0, 0);
      const dir = n
        .clone()
        .multiplyScalar(0.55)
        .add(V(0, 0.7, 0.2))
        .normalize();
      const base = p.clone().addScaledVector(n, -0.012);
      const len = 0.25,
        r0 = 0.038;
      const at = (t) => base.clone().addScaledVector(dir, len * t);
      const rad = (t) => r0 * (1 - t) ** 0.8 + 0.002 * (1 - t);
      horn(
        j.Hood,
        goldHorn,
        Array.from({ length: 13 }, (_, i) => [...at(i / 12).toArray(), rad(i / 12)]),
        16,
        finish.gold,
      );
      const side = V(1, 0, 0),
        fwd = dir.clone().cross(side).normalize();
      horn(
        j.Hood,
        ['#f2a12c', '#fff0b0', '#fff8e0'],
        Array.from({ length: 49 }, (_, i) => {
          const t = 0.08 + (i / 48) * 0.84,
            a = t * tau * 4.2;
          const q = at(t)
            .addScaledVector(side, (rad(t) - 0.002) * Math.cos(a))
            .addScaledVector(fwd, (rad(t) - 0.002) * Math.sin(a));
          return [...q.toArray(), 0.0065 * (1 - t ** 2)];
        }),
        6,
        finish.gold,
      );
    }
    // The forelock: three broad locks from between the ears falling forward over the
    // brow, swept to the left of the horn and ending above the eye.
    for (let k = 0; k < 3; k++) {
      const { p, n } = head(2.0 + 0.15 * k, 0.12 - 0.16 * k, 0);
      const mid = head(3.1 + 0.15 * k, 0.28 + 0.12 * k, 0.05).p;
      const tip = head(4.2 + 0.25 * k, 0.5 + 0.17 * k, 0.025).p;
      strand(j.Hood, hair(k + 2), [p.clone().addScaledVector(n, -0.012), mid, tip], {
        width: 0.1 - 0.01 * k,
        normal: n,
        n: 10,
      });
    }
    // The mane: broad locks along the crest of the neck falling to both sides and back
    // toward the withers, the rainbow repeating down the neck so it reads from behind.
    // Two layers, alternating along the crest: the outer locks lie over the inner ones
    // instead of cutting through them.
    const crest = (f) => 14.15 - 4.1 * f;
    for (let i = 0; i < 9; i++) {
      const f = i / 8,
        a = crest(f),
        outer = i % 2;
      const lift = outer ? 0.05 : 0;
      const tuck = smooth(0.6, 1, f); // the locks near the withers lie closer
      for (const s of [1, -1]) {
        const { p, n } = neck(a, s * (0.08 + 0.1 * outer), 0);
        const pts = [
          p.clone().addScaledVector(n, -0.012 + lift * 0.5),
          neck(a - 0.15, s * 0.6, 0.03 + lift).p,
          neck(a - 0.5, s * 1.2, 0.045 + lift - 0.015 * tuck).p,
          neck(a - 0.85, s * (1.8 - 0.25 * tuck), 0.03 + lift - 0.02 * tuck).p,
        ];
        strand(r.flesh, hair(i + (s > 0 ? 0 : 2)), pts, {
          width: outer ? 0.16 : 0.17,
          thick: 0.32,
          normal: n,
          n: 10,
          k: 9,
        });
      }
    }
    // Legs: thick and sturdy, knobbly at the knee and fetlock like a foal's.
    for (const l of r.legs) {
      leg(
        l,
        limb,
        l.fore
          ? [
              [0, 0.05, 0.055, 0, 0.06],
              [1, 0.08, 0.085, 0, 0.03],
              [1.5, 0.086, 0.096, 0],
              [2, 0.076, 0.082, -0.004],
              [2.5, 0.068, 0.07, 0],
              [2.85, 0.061, 0.06, 0],
              [3, 0.066, 0.064, 0],
              [3.3, 0.058, 0.056, 0],
              [3.65, 0.064, 0.064, -0.004],
              [4, 0.055, 0.055, 0],
            ]
          : [
              [0, 0.035, 0.04, 0, 0.08],
              [1, 0.08, 0.085, 0.015, 0.05],
              [1.5, 0.1, 0.105, 0.005, 0.01],
              [2, 0.08, 0.09, 0.005],
              [2.5, 0.068, 0.075, -0.005],
              [2.9, 0.06, 0.064, -0.008],
              [3, 0.064, 0.066, -0.006],
              [3.3, 0.058, 0.056, 0],
              [3.65, 0.064, 0.064, -0.004],
              [4, 0.055, 0.055, 0],
            ],
        { sock: SOCK, top: 0.03, n: 10, tiles: [main.fur, trim.fur], pawTop: 0.075 },
      );
      hoof(l);
    }
    // The tail: long rainbow hair from the dock, arched up off the rump, then falling
    // in a full fan toward the hocks, the tips curling. Three joints carry it.
    const tailBind = chain(
      [
        [j.Tail, r.p('Tail')],
        [j.Tip, r.p('Tip')],
        [j.TailEnd, r.p('TailEnd')],
      ],
      r.p('TailEnd').add(V(0, -0.2, 0.03)),
      [0.06, 0.08],
    );
    const dock = r.p('Tail');
    for (let i = 0; i < 9; i++) {
      const f = (i - 4) / 4;
      const x = 0.072 * f;
      const deep = i % 2 ? 0.065 : 0;
      const drop = 0.44 + 0.07 * (1 - Math.abs(f)) - 0.05 * deep * 10;
      const out = 0.24 + deep;
      const pts = [
        dock.clone().add(V(x * 0.5, -0.01, 0.02)),
        dock.clone().add(V(x, 0.06, -0.09)),
        dock.clone().add(V(x * 1.5, 0.02 + deep * 0.3, -0.18 - deep * 0.5)),
        dock.clone().add(V(x * 2.1, -0.14, -out)),
        dock.clone().add(V(x * 2.5, -drop, -out + 0.01)),
        dock.clone().add(V(x * 2.3, -drop - 0.09, -out + 0.075)),
      ];
      strand(tailBind, hair(i), pts, {
        width: 0.15 - 0.025 * Math.abs(f),
        thick: 0.4,
        normal: V(f * 0.7, 1, 0),
        k: 11,
        n: 10,
      });
    }
    // A broad lock over the dock, covering where the hair grows from.
    strand(
      tailBind,
      hair(0),
      [
        dock.clone().add(V(0, 0.03, 0.06)),
        dock.clone().add(V(0, 0.115, -0.07)),
        dock.clone().add(V(0, 0.07, -0.25)),
        dock.clone().add(V(0, -0.08, -0.34)),
      ],
      { width: 0.2, thick: 0.3, normal: V(0, 1, 0.3), n: 10 },
    );
  },
  // Scamper: a trot, cycle 0.32 s at 4.5 m/s, so a stride of 1.44 m; each hoof is down
  // for 25% of it (0.36 m of ground). Gallop: cycle 0.32 s at 7.2 m/s, a 2.3 m stride.
  motion: {
    carry: { scamper: 0.05, gallop: 0.25, leap: 0.0, swim: 0.1 },
    scamper: {
      cycle: 0.32,
      duty: 0.25,
      lift: [0.14, 0.1],
      fold: [
        [0.55, 2.2, 0],
        [0.45, 1.1, 0],
      ],
      reach: [0.03, 0],
      neck: 0.12,
      head: -0.05,
      tail: 0.3,
    },
    gallop: { cycle: 0.32, duty: 0.2 },
    swim: { fold: [0.9, 0.5] },
    // The species' own life on top of the kit's clips: in Idle a head toss (the neck
    // lifts, the head flicks up and shakes the forelock) and the tail hair swishing a beat
    // behind the dock; the tail hair bounces with the trot and streams back at the gallop.
    pose: (clip, t) => {
      if (clip === 'Idle') {
        const toss = bump(t, 0.4, 0.07);
        return {
          Neck: [-0.16 * toss, 0, 0],
          Hood: [-0.22 * toss, 0, 0.12 * toss * Math.sin(tau * 6 * (t - 0.4))],
          TailEnd: [0.04 * wave(t, 2), 0.26 * wave(t) + 0.08 * wave(t, 2), 0],
        };
      }
      if (clip === 'Scamper')
        return { TailEnd: [0.15 + 0.08 * wave(t, 2, -0.2), 0.15 * wave(t, 1, -0.3), 0] };
      if (clip === 'Gallop') return { TailEnd: [0.45 + 0.12 * wave(t, 1, -0.3), 0.08 * wave(t, 1, -0.3), 0] };
      if (clip === 'Leap') return { TailEnd: [0.3 * smooth(0, 0.5, t), 0, 0] };
      return { TailEnd: [0.25, 0.3 * wave(t, 1, -0.45), 0] };
    },
  },
};
