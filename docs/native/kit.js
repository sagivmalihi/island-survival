// Shared proportions are anchored to the original stride and reach. Soles
// pivot at FootL/R. Cuffs, paws and finger tips all follow the swinging arm.
import { V, C, tau, clamp, puff, patch, horn, finish, main, accent, trim, line, dye } from './skin.js';

export const gold = ['#af4e14', '#f9a734', '#ffe17a', '#fff0ac'];
export const cream = ['#db965a', '#ffedbf', '#fff9dd'];
export const blush = ['#fc8f77', '#a94756'];

export function leg({ s, leg, calf }, coat, hide = main.fur) {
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
}
export function sole({ s, foot }, { shoe, pad = blush, sole = shoe, fabric = finish.plain, claws }) {
  // Broad, flat soles. Separate toe pads stay readable when viewed behind a runner.
  const x = s * 0.151;

  puff(foot, shoe, [x, 0.109, 0.048], [0.137, 0.104, 0.169], [-0.12, s * 0.12, 0], 18, -0.066, fabric);
  horn(
    foot,
    sole,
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

  puff(foot, pad, [x, 0.001, 0.017], [0.062, 0.011, 0.055], [], 12);
  for (let i = -1; i <= 1; i++) {
    const h = Math.abs(i);
    const px = x + s * 0.018 + i * 0.071;
    const z = 0.17 - h * 0.022;
    puff(foot, shoe, [px, 0.071, z], [0.054, 0.064, 0.068], [-0.04, i * 0.19, 0], 12, 0, fabric);
    puff(foot, pad, [x + i * 0.049, 0.003, 0.117 - h * 0.017], [0.022, 0.014, 0.027], [], 8);
    if (claws)
      puff(
        foot,
        claws,
        [px + i * 0.008, 0.06, z + 0.052],
        [0.031, 0.028, 0.035],
        [0.27, i * 0.23, 0],
        10,
        -0.18,
      );
  }
}
export function arm({ s, arm }, coat, hide = main.fur, classic = false) {
  // Preserve the classic Dragon and Fox shoulder under their broad collars.
  // A rounded cap blends into narrower shirts, even with both arms raised.
  const shoulder = classic
    ? [
        [s * 0.23, 0.721, -0.003, 0],
        [s * 0.254, 0.702, 0, 0.067, 0.069],
        [s * 0.29, 0.66, 0.001, 0.091, 0.09],
        [s * 0.318, 0.601, 0.008, 0.096, 0.096],
      ]
    : [
        [s * 0.143, 0.618, -0.003, 0],
        [s * 0.186, 0.634, -0.002, 0.067, 0.076],
        [s * 0.223, 0.643, -0.001, 0.079, 0.086],
        [s * 0.248, 0.641, 0, 0.084, 0.092],
        [s * 0.281, 0.626, 0.004, 0.09, 0.094],
        [s * 0.313, 0.598, 0.008, 0.096, 0.096],
      ];
  horn(
    arm,
    coat,
    [
      ...shoulder,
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
}
export function fingers({ s, arm }, paw, fabric = finish.plain) {
  puff(arm, paw, [s * 0.34, 0.446, 0.14], [0.047, 0.065, 0.049], [-0.48, 0, s * 0.25], 12, 0, fabric);
  for (let i = -1; i <= 1; i++) {
    puff(
      arm,
      paw,
      [s * (0.39 + i * 0.044), 0.397, 0.125 - Math.abs(i) * 0.016],
      [0.034, 0.048, 0.039],
      [-0.37, 0, s * 0.1],
      10,
      0,
      fabric,
    );
  }
}

export function animal(
  rig,
  {
    coat,
    chest,
    foot = chest,
    arms = coat,
    legs = coat,
    paw = foot,
    material = main.fur,
    socks = accent.fur,
    width = 0.28,
    depth = 0.23,
    pad = blush,
  },
) {
  puff(rig.body, coat, [0, 0.538, -0.003], [width, 0.311, depth], [], 26, -0.19, material);
  if (chest)
    puff(rig.body, chest, [0, 0.48, 0.124], [width * 0.74, 0.219, depth * 0.62], [], 22, -0.09, accent.fur);
  for (const side of rig.sides) {
    leg(side, legs, material);
    sole(side, { shoe: foot, pad, fabric: socks });
    arm(side, arms, material);
    fingers(side, paw, socks);
  }
}

// A rolled band around an arbitrary axis, with elliptical cross section.
export function band(bone, color, center, radii, r, axis = [0, 1, 0], tile = finish.gold, count = 28) {
  const n = V(...axis).normalize();
  const x = V(0, 0, 1);
  if (Math.abs(n.z) > 0.93) x.set(0, 1, 0);
  x.cross(n).normalize();
  const y = n.clone().cross(x);
  const up = V(...center);
  patch(
    bone,
    (v) => dye(color, 0.5 + 0.49 * Math.sin(v * tau)),
    count,
    8,
    (u, v) => {
      const a = u * tau,
        b = v * tau;
      return up
        .clone()
        .addScaledVector(x, Math.cos(a) * (radii[0] + r * Math.cos(b)))
        .addScaledVector(y, Math.sin(a) * (radii[1] + r * Math.cos(b)))
        .addScaledVector(n, r * Math.sin(b));
    },
    tile,
  );
}

export function scarf(
  bone,
  colors,
  { base = 0.714, width = 0.297, depth = 0.257, tilt = 0.027, stitch = '#ffca51' } = {},
) {
  function wrap(u, v) {
    const a = u * tau,
      b = v * tau;
    return V(
      (width - 0.055 + 0.055 * Math.cos(b)) * Math.sin(a),
      base + tilt * Math.sin(a) + 0.074 * Math.sin(b),
      (depth - 0.062 + 0.062 * Math.cos(b)) * Math.cos(a),
    );
  }
  patch(
    bone,
    (v) => C(colors[0]).lerp(C(colors[1]), 0.5 + 0.5 * Math.sin(v * tau)),
    32,
    12,
    wrap,
    trim.weave,
  );
  if (stitch)
    horn(
      bone,
      stitch,
      line(38, (t) => [...wrap(t, -0.097), 0.005]),
      6,
    );
}

export function smile(
  bone,
  surface,
  { y = 0.937, half = 0.105, rise = 0.029, open = 0.055, tongue = true } = {},
) {
  function mouth(u, v) {
    const t = u * 2 - 1,
      x = half * t;
    const row = y + rise * t * t - (1 - t * t) * (open - (open - 0.009) * v);
    return V(x, row, surface(x, row) + 0.004);
  }
  patch(bone, ['#721e37', '#36122a'], 23, 5, mouth);
  if (tongue)
    patch(bone, ['#e74058', '#ffa88a'], 15, 3, (u, v) => {
      const t = 2 * u - 1,
        p = mouth(0.5 + 0.296 * t, v * 0.49 * (1 - t * t));
      p.z += 0.002;
      return p;
    });
}

export function nose(head, colors, [x, y, z], size = 0.05) {
  puff(head, colors, [x, y, z], [size, size * 0.68, size * 0.59], [-0.13, 0, 0], 16, 0.38, finish.glass);
  puff(
    head,
    '#ffe6db',
    [x - size * 0.31, y + size * 0.28, z + size * 0.53],
    [size * 0.27, size * 0.097, size * 0.084],
    [],
    8,
    0,
    finish.glint,
  );
}

// Small tapered locks following a curved center line. Width is largest
// around the root, then falls away gradually towards the tip.
export function lock(
  bone,
  paint,
  start,
  control,
  end,
  width,
  tile = main.fur,
  axis = [1, 0, 0],
  depth = width * 0.8,
) {
  const a = V(...start),
    b = V(...control),
    c = V(...end);
  horn(
    bone,
    paint,
    line(7, (t) => {
      const p = a
        .clone()
        .multiplyScalar((1 - t) ** 2)
        .addScaledVector(b, 2 * t * (1 - t))
        .addScaledVector(c, t * t);
      const w = (0.64 + 0.77 * Math.sin(t * Math.PI)) * (1 - t ** 1.47);
      return [...p, width * w, depth * w];
    }),
    12,
    tile,
    axis,
  );
}

// Rounded panels, padded shoes and travel cases. Smaller exponents square
// off the cross section while keeping the bevel and all four corners soft.
export function cushion(bone, paint, [x, y, z], [w, h, d], round = 0.51, tile = finish.plain, n = 20) {
  const bend = (t) => (Math.abs(t) < 1e-8 ? 0 : Math.sign(t) * Math.abs(t) ** round);
  patch(
    bone,
    paint,
    n,
    Math.round(n / 4) * 2,
    (u, v) => {
      const a = (u - 0.5) * tau,
        b = (v - 0.5) * Math.PI,
        r = bend(Math.cos(b));
      return V(x + w * r * bend(Math.sin(a)), y + h * bend(Math.sin(b)), z + d * r * bend(Math.cos(a)));
    },
    tile,
  );
}
