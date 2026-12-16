// A spring gardener. One ear stands tall, one folds over, and the carrot
// pouch sits just above the bobbing cotton tail.
import { CatmullRomCurve3 } from 'three';
import { V, tau, puff, horn, patch, main, accent, trim, finish } from './skin.js';
import { skull, eyes } from './face.js';
import { animal, scarf, gold, lock, nose, smile, cushion, band } from './kit.js';

const coat = ['#956fc7', '#d7b8f4', '#f9e5ff', '#fff9f9'];
const flax = ['#dfacbf', '#fff3e9', '#ffffff'];
const leaf = ['#046358', '#2cae72', '#acdd54'];
const denim = ['#186070', '#299b98', '#7ad4ae'];
const salmon = ['#b7356f', '#ff7d96', '#ffb8ad'];

function daisy(bone, [x, y, z], r) {
  for (let i = 0; i < 7; i++) {
    const a = (i * tau) / 7;
    puff(
      bone,
      flax,
      [x + r * 0.652 * Math.sin(a), y + r * 0.652 * Math.cos(a), z],
      [r * 0.274, r * 0.475, r * 0.192],
      [0, 0, -a],
      9,
      -0.1,
    );
  }
  puff(bone, gold, [x, y, z + 0.013], [r * 0.428, r * 0.428, r * 0.24], [], 12, 0, finish.gold);
}

function ear(head, s) {
  const tall = s > 0;
  const path = new CatmullRomCurve3(
    tall
      ? [
          V(0.159, 1.253, 0),
          V(0.179, 1.446, -0.044),
          V(0.209, 1.642, -0.085),
          V(0.244, 1.769, -0.114),
          V(0.255, 1.832, -0.16),
        ]
      : [
          V(-0.153, 1.263, -0.063),
          V(-0.215, 1.465, -0.057),
          V(-0.326, 1.581, 0.027),
          V(-0.445, 1.514, 0.092),
          V(-0.491, 1.375, 0.117),
          V(-0.463, 1.256, 0.144),
        ],
  );
  const point = (a, t, offset) => {
    const p = path.getPointAt(t),
      along = path.getTangentAt(t);
    const right = along
      .clone()
      .cross(V(0, 0, 1))
      .normalize();
    const front = right.clone().cross(along);
    const w = 0.047 * (1 - t) + (tall ? 0.109 : 0.082) * Math.sin(Math.PI * t) ** 0.51;
    return p
      .addScaledVector(right, Math.sin(a) * w)
      .addScaledVector(front, w * (0.607 * Math.cos(a) - 0.116 * Math.cos(3 * a)) + offset);
  };
  patch(head, coat, 22, 24, (u, t) => point(tau * u, t, 0), main.fur);
  patch(
    head,
    salmon,
    11,
    17,
    (u, v) => {
      const t = 0.152 + v * 0.751;
      return point(0.78 * (2 * u - 1) * Math.sin(v * Math.PI) ** 0.42, t, 0.004);
    },
    accent.fur,
  );
}

function satchel({ spine, body, sides }) {
  puff(body, denim, [0, 0.46, -0.001], [0.291, 0.23, 0.26], [], 25, -0.054, trim.weave);
  band(body, denim, [0, 0.552, -0.002], [0.261, 0.23], 0.015, [0, 1, 0], trim.weave, 36);
  band(body, '#ffdfa4', [0, 0.554, -0.002], [0.275, 0.244], 0.0035, [0, 1, 0], finish.weave, 36);
  cushion(body, denim, [0, 0.487, 0.224], [0.147, 0.116, 0.053], 0.55, trim.weave, 17);
  daisy(body, [0, 0.5, 0.279], 0.043);
  scarf(spine, ['#bd2b58', '#ff8292'], { width: 0.263, base: 0.734, tilt: -0.013, stitch: '#ffdea3' });
  for (const { s, wing } of sides) {
    horn(
      spine,
      denim,
      [
        [0.109 * s, 0.555, 0.226, 0.036, 0.021],
        [0.146 * s, 0.621, 0.196, 0.042, 0.019],
        [0.204 * s, 0.722, 0.091, 0.041, 0.024],
        [0.215 * s, 0.738, -0.052, 0.036, 0.029],
        [0.171 * s, 0.653, -0.173, 0.046, 0.025],
        [0.112 * s, 0.489, -0.228, 0.049, 0.018],
      ],
      10,
      trim.weave,
    );
    puff(spine, gold, [0.121 * s, 0.582, 0.25], [0.024, 0.024, 0.016], [], 10, 0, finish.gold);
    lock(
      wing,
      leaf,
      [0.051, 0.614, -0.283],
      [0.046 + s * 0.055, 0.718, -0.332],
      [s * 0.154, 0.741, -0.316],
      0.043,
      finish.plain,
      [0, 1, 0],
      0.021,
    );
    lock(
      wing,
      leaf,
      [0.05, 0.609, -0.28],
      [0.039 + s * 0.092, 0.698, -0.304],
      [s * 0.191, 0.655, -0.337],
      0.041,
      finish.plain,
      [0, 1, 0],
      0.016,
    );
  }
  horn(
    spine,
    ['#e65c15', '#ff8024', '#ffa82e', '#ffc943'],
    [
      [-0.134, 0.428, -0.282, 0],
      [-0.081, 0.475, -0.279, 0.061, 0.058],
      [0.005, 0.57, -0.274, 0.109, 0.071],
      [0.056, 0.626, -0.263, 0.116, 0.07],
      [0.075, 0.645, -0.26, 0.077, 0.062],
      [0.098, 0.671, -0.265, 0],
    ],
    18,
  );
  for (let i = 1; i < 3; i++) {
    const y = 0.535 + i * 0.04,
      x = 0.067 - (0.609 - y) * 0.74;
    horn(
      spine,
      '#d3531b',
      [
        [x - 0.057, y + 0.025, -0.313, 0],
        [x - 0.015, y + 0.007, -0.344, 0.007],
        [x + 0.018, y - 0.009, -0.342, 0.006],
        [x + 0.057, y - 0.026, -0.314, 0],
      ],
      8,
    );
  }
}

export function bunny(rig) {
  const { head, tailBind } = rig;
  animal(rig, { coat, foot: flax, paw: flax, width: 0.263 });
  const f = skull({ width: 0.394, height: 0.347, depth: 0.348, taper: -0.151 });
  puff(head, coat, f.center, f.size, [], 46, f.taper, main.fur);
  eyes(head, f.cheek, {
    x: 0.169,
    y: 1.119,
    brow: '#814464',
    color: '#b26fff',
    rim: '#702d7a',
    height: 1.04,
    lashes: true,
  });
  for (const s of [-1, 1]) {
    ear(head, s);
    puff(head, flax, [0.062 * s, 0.958, 0.315], [0.131, 0.092, 0.095], [], 17, -0.135, finish.fur);
  }
  // The smile follows both curved cheeks, including the wider lower lip.
  const muzzle = (x, y) => {
    const h = (y - 0.958) / 0.092;
    return (
      0.315 +
      0.095 *
        Math.sqrt(Math.max(0, (1 - 0.135 * h) ** 2 * (1 - h * h) - ((Math.abs(x) - 0.062) / 0.131) ** 2))
    );
  };
  smile(head, muzzle, { y: 0.942, rise: 0.015, half: 0.09, open: 0.051 });
  for (const s of [-1, 1])
    cushion(
      head,
      '#fffdf3',
      [s * 0.016, 0.923, muzzle(0.016, 0.923) + 0.008],
      [0.014, 0.021, 0.009],
      0.48,
      finish.plain,
      12,
    );
  nose(head, salmon, [0, 0.994, 0.398], 0.043);
  lock(head, flax, [-0.064, 1.326, 0.055], [-0.035, 1.478, 0.141], [0.063, 1.337, 0.257], 0.073, finish.fur);
  lock(head, coat, [0.047, 1.308, 0.091], [0.095, 1.453, 0.163], [0.163, 1.318, 0.235], 0.067, main.fur);
  puff(head, coat, [-0.226, 1.351, 0.049], [0.079, 0.085, 0.081], [], 15, 0, main.fur);
  daisy(head, [-0.226, 1.362, 0.126], 0.086);
  satchel(rig);
  patch(
    tailBind,
    flax,
    27,
    17,
    (u, v) => {
      const a = tau * u,
        b = Math.PI * (v - 0.5);
      const r =
        0.156 * (1 + 0.06 * Math.cos(5 * a) * Math.cos(6 * b) * Math.cos(b) ** 2 + 0.026 * Math.sin(8 * b));
      return V(
        r * Math.cos(b) * Math.sin(a),
        0.376 + r * Math.sin(b),
        -0.314 + r * Math.cos(b) * Math.cos(a),
      );
    },
    finish.fur,
  );
}
