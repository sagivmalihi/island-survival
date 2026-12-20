// A panda cub, the old cast's panda on four legs: a cream-white coat, black (deep navy
// charcoal) points: round ears, tilted teardrop eye patches, legs joined by a band over
// the shoulders; green eyes inside the patches, a small black nose, a stub tail. A ball of
// a body close to the ground, a big round head with full cheeks and a short muzzle, short
// thick legs (the thighs and upper arms are buried in the body), big flat paws; the hind
// feet are flat like a bear's, heel down. Regions: the white coat is main, the cream
// muzzle, chin and belly accent, and every black part trim (the points), so the studio can
// recolour each. The black markings on the white are their own thin patches over the skin
// (the band, the haunches, the eye patches), so their edges can take any shape while the
// regions stay honest.
import { C, V, main, trim, finish, patch, puff } from '../skin.js';
import { loft, on, decal, eye, nose, smile, ruff, ear, leg, paw, tail, mix, smooth } from '../quadruped.js';

// The old panda's palette (git show main:docs/native/panda.js): ivory and a navy
// charcoal. Shade the white with colour (lilac and warm cream), never grey.
const ivory = { white: '#fff8ea', warm: '#f6e8cf', shade: '#d9cfe6', deep: '#b9add0' };
const cream = { white: '#fffbf2', shade: '#efe3cf' };
const ink = { dark: '#0e0f26', mid: '#1e2040', light: '#3a3d62' };
const lining = ['#1a1630', '#3b2c4e', '#5c4566'];

// The trunk: white with a warm back and a lilac shade low on the flanks, cream belly.
function body(p, { theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(cream.white, cream.shade, smooth(2.9, 2.2, up) * 0.5);
  return mix(ivory.white, ivory.warm, smooth(0.4, 1.3, up) * 0.6).lerp(
    C(ivory.shade),
    smooth(1.4, 2.3, up) * 0.6,
  );
}

// The head: white with a warm cream face and muzzle.
function face(p, { a, theta, pale }) {
  const up = Math.abs(theta);
  if (pale) return mix(cream.white, cream.shade, smooth(1.6, 2.8, up) * 0.4);
  return mix(ivory.white, ivory.warm, smooth(0.6, 1.6, up) * 0.5)
    .lerp(C(ivory.shade), smooth(4, 0, a) * smooth(0.8, 1.6, up) * 0.4)
    .lerp(C(cream.white), smooth(7.5, 9, a) * 0.6);
}

// The stub: white, a lilac shade underneath.
function stub(p, { theta, pale }) {
  return mix(ivory.white, ivory.shade, pale ? 0.35 : smooth(1.2, 2.4, Math.abs(theta)) * 0.3);
}

// Black, with a soft sheen where the light falls (c: cosine toward the light side) and
// deep in the creases.
const sheen = (c, top) => mix(ink.mid, ink.light, top * 0.45).lerp(C(ink.dark), smooth(0.3, -0.8, c) * 0.5);
const limb = (p, { t, u }) =>
  sheen(Math.cos(u * 2 * Math.PI), smooth(0.5, 1, Math.cos(u * 2 * Math.PI)) * smooth(1, 2.5, t));
const earCoat = (v) => mix(ink.mid, ink.light, 0.3 + 0.4 * v);

const fur = { tile: main.fur, n: 6, k: 5 };
// A soft scallop for the edge of a marking, so it reads as fur, not paint.
const scallop = (x, k) => 0.5 - 0.5 * Math.cos(x * k);

// A black marking drawn over a lofted body as its own thin patch (trim), raised `h`
// above the skin (a little less at its edges): theta from th[0] to th[1], and along the
// body from from(theta) to to(theta) (knot index).
function marking(bind, body, { th, from, to, h = 0.009, paint, nx = 40, ny = 8 }) {
  const at = on(body);
  patch(
    bind,
    (v, p, u) => paint(p, th[0] + (th[1] - th[0]) * u, v),
    nx,
    ny,
    (u, v) => {
      const t = th[0] + (th[1] - th[0]) * u;
      const a = from(t) + (to(t) - from(t)) * v;
      const edge = Math.min(v, 1 - v);
      return at(a, t, h * (0.55 + 0.45 * smooth(0, 0.2, edge))).p;
    },
    trim.fur,
    true,
  );
}

// A black blob over a lofted surface through a decal: rim(phi) gives its radius (metres)
// in each direction (x forward along the body, y up), raised by lift(x, y). Returns the
// raised decal, so an eye can sit on it.
function blob(bind, at, rim, { lift = () => 0.003, paint, nx = 32, ny = 6 }) {
  const point = (u, v) => {
    const phi = u * 2 * Math.PI,
      rad = rim(phi) * Math.sqrt(v);
    return [rad * Math.cos(phi), rad * Math.sin(phi)];
  };
  patch(
    bind,
    (v, p) => paint(v, p),
    nx,
    ny,
    (u, v) => {
      const [x, y] = point(u, v);
      return at(x, y, lift(x, y));
    },
    trim.fur,
    at.flip,
  );
  const raised = (x, y, h = 0) => at(x, y, h + lift(x, y));
  raised.flip = at.flip;
  return raised;
}

// Where the head sits: one offset moves the skull, ears, eyes, nose and Crown together.
const [hy, hz] = [-0.1, -0.07];
const head = ([y, z, ...rest]) => [y + hy, z + hz, ...rest];

const wave = (t, k = 1, phase = 0) => Math.sin(2 * Math.PI * (k * t + phase));

export default {
  name: 'Panda',
  skeleton: {
    hip: [0.4, -0.2],
    chest: [0.44, 0.04],
    neck: [0.55, 0.2],
    head: head([0.84, 0.36]),
    tail: [0.42, -0.41],
    tip: [0.44, -0.49],
    ear: [0.17, 1.03 + hy, 0.4 + hz],
    // Short legs under a low ball: the thigh and upper arm sit inside the body, so only
    // the shin and forearm show; the hock is low and the hind foot lies flat.
    hind: { x: 0.165, hip: [0.38, -0.2], thigh: 0.15, shin: 0.15, hock: [0.13, -0.24], toe: -0.11 },
    fore: { x: 0.17, shoulder: [0.4, 0.18], arm: 0.18, fore: 0.18, wrist: [0.09, 0.18], toe: 0.27 },
    withers: [0.7, 0.0],
    saddle: 1.0,
    crown: { top: head([1.08, 0.46]), bridge: head([0.9, 0.62]) },
    rump: 0.7,
  },
  sculpt(r) {
    const { j } = r;
    // A ball of a body close to the ground: a round rump, no waist, a wide low belly, a
    // deep round chest, the head set low on a short thick neck.
    const trunk = loft(
      r.flesh,
      [
        [0.41, -0.45, 0, 0, 0, 2.3],
        [0.415, -0.437, 0.14, 0.11, 0.11, 2.3],
        [0.42, -0.4, 0.25, 0.19, 0.2, 2.3],
        [0.425, -0.33, 0.315, 0.235, 0.25, 2.25],
        [0.43, -0.23, 0.34, 0.255, 0.27, 2.2],
        [0.435, -0.12, 0.34, 0.265, 0.28, 2.15],
        [0.445, -0.01, 0.33, 0.265, 0.28, 2.1],
        [0.46, 0.09, 0.31, 0.25, 0.28, 2.0],
        [0.49, 0.17, 0.28, 0.225, 0.265, 1.9],
        [0.54, 0.235, 0.24, 0.19, 0.22, 1.85],
        [0.6, 0.275, 0.21, 0.155, 0.17, 1.85],
        [0.66, 0.3, 0.185, 0.13, 0.13, 1.9],
        [0.71, 0.32, 0.14, 0.1, 0.095, 2.0],
        [0.74, 0.335, 0.07, 0.05, 0.05, 2.0],
        [0.745, 0.345, 0, 0, 0, 2.0],
      ],
      body,
      {
        per: 4,
        around: 30,
        square: 2.05,
        upright: 0.35,
        swell: [{ at: [0.33, -0.21], size: [0.14, 0.16], out: 0.025, down: 0.02 }],
      },
    );
    // The band: over the withers, down the front of the shoulders into the forelegs and
    // under the chest; broad on top so the camera behind sees it.
    const rear = (t) => 5.35 + 1.35 * smooth(0.3, 1.9, Math.abs(t)) - 0.12 * scallop(t, 9);
    marking(r.flesh, trunk, {
      th: [-Math.PI, Math.PI],
      from: rear,
      to: (t) => 7.65 + 1.05 * smooth(0.4, 1.8, Math.abs(t)) + 0.1 * scallop(t, 9),
      paint: (p, t) => sheen(Math.cos(t), smooth(1.2, 0, Math.abs(t))),
      nx: 40,
      ny: 12,
    });
    // The black of the hind legs climbs over the haunches like trousers, round on top,
    // wrapping the back of the thigh and meeting under the belly.
    for (const s of [1, -1]) {
      const top = 1.7,
        round = 2.35,
        mid = 4.0;
      const half = (t) =>
        1.2 * (t >= round ? 1 : Math.sqrt(Math.max(0, 1 - ((round - t) / (round - top)) ** 2)));
      marking(r.flesh, trunk, {
        th: s > 0 ? [top, Math.PI] : [-Math.PI, -top],
        from: (t) => mid - 0.1 - half(Math.abs(t)) - 0.08 * scallop(t, 14),
        to: (t) => mid + 0.1 + half(Math.abs(t)) * 0.95 + 0.08 * scallop(t, 14),
        paint: (p, t) => sheen(1, smooth(2.6, 1.8, Math.abs(t)) * 0.6),
        nx: 16,
        ny: 10,
      });
    }
    // Head: a big round skull, very wide at the cheeks, a flat face and a short, broad
    // muzzle. Cream on the muzzle and chin.
    const skull = loft(
      j.Hood,
      [
        [0.86, 0.315, 0, 0, 0, 1.9],
        [0.865, 0.33, 0.11, 0.1, 0.09, 1.9],
        [0.87, 0.365, 0.19, 0.17, 0.15, 1.95],
        [0.872, 0.415, 0.235, 0.2, 0.18, 2.0],
        [0.868, 0.465, 0.25, 0.205, 0.19, 2.05],
        [0.858, 0.51, 0.24, 0.19, 0.19, 2.0],
        [0.848, 0.545, 0.21, 0.165, 0.178, 1.85],
        [0.838, 0.575, 0.165, 0.132, 0.152, 1.6],
        [0.83, 0.598, 0.13, 0.108, 0.124, 1.25],
        [0.825, 0.617, 0.114, 0.091, 0.106, 1.0],
        [0.823, 0.636, 0.102, 0.076, 0.092, 1.0],
        [0.825, 0.654, 0.084, 0.062, 0.074, 1.0],
        [0.828, 0.668, 0.052, 0.042, 0.048, 1.0],
        [0.83, 0.676, 0.022, 0.02, 0.022, 1.0],
        [0.831, 0.679, 0, 0, 0, 1.0],
      ].map(head),
      face,
      { per: 4, around: 32, square: 2.1 },
    );
    const face3 = on(skull),
      chest = on(trunk);
    for (const s of [1, -1]) {
      // The eye patch: a drooping teardrop, its point up toward the bridge of the nose,
      // its round end low and toward the cheek. The eye sits on it.
      const R = 0.05;
      const at = blob(
        j.Hood,
        decal(skull, 6.7, s * 0.95),
        (phi) => {
          const psi = phi - 0.95;
          return R * (1.75 - 0.58 * Math.cos(psi) + 0.14 * Math.cos(2 * psi));
        },
        {
          paint: (v) => mix(ink.dark, ink.mid, 0.25 + 0.5 * v),
          lift: (x, y) => 0.0008 + 0.003 * smooth(1.6 * R, 1.1 * R, Math.hypot(x, y)),
        },
      );
      eye(j.Hood, at, {
        r: R,
        wide: 0.92,
        color: '#52d68f',
        rim: '#145a4c',
        ring: '#0f2a2a',
        lash: '#090a1c',
        brow: null,
        tilt: 0.06,
      });
      ear(r.ear(s), s, [0.17, 1.03 + hy, 0.4 + hz], {
        height: 0.12,
        width: 0.1,
        depth: 0.04,
        lean: [0.35, 0.1],
        shape: 'round',
        coat: earCoat,
        lining,
        tiles: [trim.fur, finish.fur],
      });
      smile(j.Hood, skull, s, [9.4, 13.4], (a) => 2.05 + 0.8 * smooth(10, 13.4, a), { up: 0.3, w: 0.006 });
      // Cheek ruff: broad white locks lying back and down along the round cheeks.
      ruff(
        j.Hood,
        (v) => mix(ivory.white, ivory.shade, 0.15 + 0.35 * v),
        2,
        (k) => {
          const { p, n } = face3(5.0 - 0.6 * k, s * (1.6 + 0.5 * k), -0.01);
          const out = V(s * 0.45, -0.4 - 0.5 * k, -0.8).normalize();
          return {
            root: p,
            tip: p.clone().addScaledVector(out, 0.08).addScaledVector(n, 0.012),
            normal: n,
            width: 0.13,
            lift: 0.06,
          };
        },
        fur,
      );
    }
    nose(j.Hood, [0, 0.838 + hy, 0.694 + hz], 0.034, [ink.dark, ink.mid, '#5a5c84']);
    // Chest ruff: three broad white locks falling from the throat over the top of the band.
    ruff(
      r.flesh,
      (v) => mix(ivory.white, ivory.shade, v * 0.35),
      3,
      (k) => {
        const { p, n } = chest(10.1 - 0.4 * Math.abs(k - 0.5), Math.PI - (k - 0.5) * 1.3, 0);
        return {
          root: p,
          tip: p
            .clone()
            .addScaledVector(n, 0.02)
            .add(V(0, -0.075, 0)),
          normal: n,
          width: 0.17,
          lift: 0.1,
        };
      },
      { ...fur, thick: 0.4 },
    );
    // A fringe of black fur along the back edge of the band, lying back over the white.
    ruff(
      r.flesh,
      (v) => mix(ink.mid, ink.light, 0.2 + 0.4 * v),
      4,
      (k) => {
        const t = (k - 0.5) * 1.2;
        const { p, n, along } = chest(rear(t) + 0.15, t, 0);
        return {
          root: p,
          tip: p.clone().addScaledVector(along, -0.085).addScaledVector(n, -0.008),
          normal: n,
          width: 0.13,
          lift: 0.03,
        };
      },
      { ...fur, tile: trim.fur },
    );
    for (const l of r.legs) {
      leg(
        l,
        limb,
        l.fore
          ? [
              [0, 0.05, 0.06, 0, 0.07],
              [1, 0.085, 0.09, 0, 0.03],
              [1.6, 0.1, 0.105, 0],
              [2, 0.098, 0.102, -0.005],
              [2.5, 0.09, 0.094, 0],
              [3, 0.086, 0.088, 0],
              [3.5, 0.086, 0.074, 0],
              [4, 0.082, 0.05, 0],
            ]
          : [
              [0, 0.04, 0.045, 0, 0.09],
              [1, 0.085, 0.09, 0.015, 0.05],
              [1.5, 0.105, 0.11, 0.005, 0.01],
              [2, 0.1, 0.104, 0.005],
              [2.5, 0.09, 0.094, -0.005],
              [3, 0.084, 0.084, -0.005],
              [3.5, 0.084, 0.07, 0],
              [4, 0.08, 0.05, 0],
            ],
        { sock: 9, top: 0.03, n: 10, pawTop: 0.065, tiles: [trim.fur, trim.fur] },
      );
      paw(l, {
        len: l.fore ? 0.16 : 0.2,
        wide: 0.17,
        high: 0.1,
        color: [ink.mid, ink.light],
        claw: '#e9dfcb',
        pad: ['#4a3c58', '#2c2238'],
        tile: trim.fur,
      });
      // The hind foot's heel: the sole runs back under the hock, flat on the ground.
      if (!l.fore)
        puff(
          l.weight,
          [ink.mid, ink.light],
          [l.ankle.x, 0.045, l.ankle.z - 0.025],
          [0.075, 0.045, 0.07],
          [],
          12,
          0,
          trim.fur,
        );
    }
    // The stub: a short round white tail, half sunk into the rump.
    tail(r, 'stub', stub, {
      path: [
        [0.42, -0.39],
        [0.435, -0.45],
        [0.44, -0.495],
      ],
      radius: 0.06,
    });
  },
  motion: {
    // A rolling bear amble, four beats (LH, LF, RH, RF), short quick steps on short legs.
    // Cycle 0.24 s at 4.5 m/s: a stride of 1.08 m, each paw down for 0.28 of it (0.30 m).
    scamper: {
      kind: 'amble',
      cycle: 0.24,
      duty: 0.28,
      lift: [0.08, 0.07],
      fold: [
        [0.3, 1.6, 0],
        [0.25, 0.9, 0],
      ],
      bob: 0.015,
      neck: 0.36,
      head: -0.22,
      tail: 0.1,
      sway: { root: 0.05, chest: -0.07, neck: 0.1, head: 0.08 },
    },
    // The kit's amble lands LF at 0.25 and RH at 0.5, so it cannot cross-fade with a
    // Gallop's phases (ANIMALS.md, requirement h): the sprint plays the amble faster.
    gallop: false,
    swim: { fold: [1, 0.6], sway: { head: 0.05 } },
    // The roll of the amble: the hips settle over whichever side has its legs down (left
    // from 0 to 0.45, right from 0.5 to 0.95), the shoulders a quarter beat later, and the
    // head rolls back against them. Swim: the head held up out of the water.
    pose(clip, t) {
      if (clip === 'Scamper') {
        const hips = -0.09 * wave(t, 1, 0.1),
          shoulders = -0.07 * wave(t, 1, -0.1);
        return { Root: [0, 0, hips], Chest: [0, 0, shoulders - hips], Hood: [0, 0, -0.8 * shoulders] };
      }
      if (clip === 'Swim') return { Neck: [-0.2, 0, 0], Hood: [0.12, 0, 0] };
      return {};
    },
  },
};
