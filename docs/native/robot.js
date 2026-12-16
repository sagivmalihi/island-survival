// A little survey robot. The flexible cable follows the tail joints and
// twin lift pods use the wing joints. All lights are painted into the skin.
import { CatmullRomCurve3 } from 'three';
import { V, C, tau, puff, horn, line, expression, finish, main, accent, trim, iris } from './skin.js';
import { band, cushion } from './kit.js';

const lacquer = ['#c54219', '#fa7914', '#ffa92c', '#ffdd57'];
const rubber = ['#0d1230', '#1d2750', '#3d5476'];
const enamel = ['#146e9a', '#1cc2c5', '#a0fff1'];
const steel = ['#66789b', '#d8e6ff', '#f9ffff'];
const cyan = ['#1ec4eb', '#65fff1', '#ecfbff'];
const screen = ['#0e1437', '#060f2a', '#18365b'];

function display(head) {
  cushion(head, lacquer, [0, 1.083, 0.011], [0.425, 0.312, 0.315], 0.585, main.gold, 36);
  cushion(head, enamel, [0, 1.084, 0.198], [0.368, 0.239, 0.153], 0.606, accent.gold, 36);
  cushion(head, rubber, [0, 1.079, 0.216], [0.359, 0.226, 0.156], 0.58, finish.plain, 36);
  cushion(head, screen, [0, 1.08, 0.238], [0.34, 0.204, 0.146], 0.57, finish.glass, 36);
  for (const s of [-1, 1]) {
    const x = 0.167 * s;
    expression(
      () => {
        cushion(head, cyan, [x, 1.108, 0.378], [0.052, 0.096, 0.018], 0.8, iris.glint, 20);
        puff(head, '#ffffff', [x - 0.016, 1.16, 0.396], [0.016, 0.022, 0.006], [], 8, 0, finish.glint);
      },
      (p) => {
        const arc = ((p.x - x) / 0.052) ** 2;
        return V(p.x, 1.109 - 0.018 * arc + 0.079 * (p.y - 1.108), p.z);
      },
    );
    for (let i = 0; i < 3; i++)
      puff(
        head,
        '#ff7292',
        [(0.223 + 0.024 * i) * s, 1.023 + 0.004 * i, 0.375 - 0.0055 * i],
        [0.008, 0.014, 0.006],
        [0, s * 0.22, -0.3],
        8,
        0,
        finish.glint,
      );

    // Ribbed ear pads, with a luminous dial on the outside.
    puff(head, rubber, [0.411 * s, 1.063, 0], [0.06, 0.167, 0.157], [], 18);
    puff(head, lacquer, [0.464 * s, 1.063, 0], [0.056, 0.149, 0.14], [], 18, 0, main.gold);
    band(head, enamel, [0.5 * s, 1.063, 0], [0.104, 0.104], 0.013, [1, 0, 0], accent.gold, 20);
    puff(head, steel, [0.509 * s, 1.063, 0], [0.031, 0.075, 0.075], [], 13, 0, finish.gold);
    puff(head, cyan, [0.537 * s, 1.063, 0], [0.009, 0.049, 0.049], [], 11, 0, accent.glint);
    for (const y of [0.935, 1.209]) puff(head, rubber, [s * 0.301, y, -0.257], [0.018, 0.018, 0.02], [], 9);
  }
  horn(
    head,
    cyan,
    line(14, (u) => {
      const t = 2 * u - 1;
      return [0.094 * t, 0.957 + 0.041 * t * t, 0.377 + 0.005 * t * t, 0.012 * (1 - 0.43 * Math.abs(t))];
    }),
    8,
    finish.glint,
    [0, 1, 0],
  );

  // A charge indicator and vents give the player-facing side a face of its own.
  cushion(head, rubber, [0, 1.074, -0.291], [0.25, 0.105, 0.032], 0.42, finish.plain);
  for (let j = -2; j <= 2; j++)
    cushion(
      head,
      j < 2 ? cyan : steel,
      [0.081 * j, 1.074, -0.325],
      [0.032, 0.063, 0.012],
      0.45,
      j < 2 ? accent.glint : finish.gold,
      12,
    );
  for (let k = -2; k <= 2; k++)
    cushion(head, rubber, [0.052 * k, 0.91, -0.289], [0.014, 0.035, 0.013], 0.7, finish.plain, 12);
  puff(head, rubber, [-0.239, 1.348, -0.063], [0.083, 0.071, 0.084], [], 14);
  horn(
    head,
    steel,
    [
      [-0.238, 1.364, -0.062, 0.021],
      [-0.323, 1.542, -0.126, 0.015],
    ],
    10,
    finish.gold,
  );
  puff(head, enamel, [-0.324, 1.54, -0.126], [0.059, 0.061, 0.059], [], 15, 0, accent.gold);
  puff(head, cyan, [-0.324, 1.566, -0.126], [0.046, 0.046, 0.046], [], 13, 0, accent.glint);
}

function cable(bind, tip) {
  const path = new CatmullRomCurve3([
    V(0, 0.372, -0.185),
    V(0.013, 0.307, -0.397),
    V(0.103, 0.272, -0.547),
    V(0.284, 0.323, -0.654),
    V(0.368, 0.453, -0.675),
  ]);
  horn(
    bind,
    (t, p, u, id) => C(id === trim.gold ? '#ffbd35' : '#334268'),
    line(22, (t) => [...path.getPointAt(t), 0.036]),
    12,
    (t) => (Math.floor(t * 17) % 4 === 3 ? trim.gold : finish.plain),
  );
  puff(tip, rubber, [0.372, 0.46, -0.676], [0.105, 0.102, 0.091], [], 16);
  puff(tip, lacquer, [0.376, 0.475, -0.712], [0.095, 0.095, 0.061], [], 16, 0, main.gold);
  puff(tip, cyan, [0.377, 0.479, -0.759], [0.067, 0.065, 0.033], [], 13, 0, accent.glint);
}

function limbs({ s, arm, leg, calf, foot, wing }) {
  const x = 0.151 * s;
  puff(leg, rubber, [x, 0.311, 0.017], [0.112, 0.154, 0.106], [], 16);
  puff(calf, steel, [x, 0.224, 0.029], [0.094, 0.114, 0.094], [], 16, 0, finish.gold);
  puff(calf, enamel, [0.227 * s, 0.233, 0.027], [0.042, 0.055, 0.055], [], 12, 0, accent.gold);
  cushion(foot, rubber, [x, 0.045, 0.048], [0.138, 0.048, 0.174], 0.49, finish.plain);
  cushion(foot, lacquer, [x, 0.116, 0.05], [0.138, 0.096, 0.172], 0.64, main.gold);
  cushion(foot, steel, [x, 0.072, 0.167], [0.13, 0.059, 0.072], 0.64, finish.gold, 16);
  cushion(foot, enamel, [x, 0.107, -0.118], [0.082, 0.026, 0.018], 0.49, trim.glint, 12);
  for (let j = -1; j <= 1; j++)
    cushion(foot, enamel, [x, -0.002, 0.042 + j * 0.083], [0.104, 0.005, 0.019], 0.5, trim.plain, 12);
  puff(arm, lacquer, [s * 0.285, 0.647, 0], [0.108, 0.111, 0.11], [], 16, 0, main.gold);
  horn(
    arm,
    rubber,
    [
      [s * 0.29, 0.659, 0, 0.076],
      [s * 0.36, 0.479, 0.067, 0.076],
    ],
    14,
  );
  puff(arm, steel, [s * 0.354, 0.532, 0.041], [0.094, 0.085, 0.094], [], 14, 0, finish.gold);
  cushion(arm, enamel, [s * 0.38, 0.463, 0.061], [0.101, 0.087, 0.099], 0.61, accent.gold, 16);
  for (let i = -1; i <= 1; i++)
    puff(
      arm,
      rubber,
      [s * (0.385 + 0.052 * i), 0.378, 0.1 - 0.015 * Math.abs(i)],
      [0.035, 0.057, 0.068],
      [-0.19, 0, s * 0.05],
      10,
    );
  puff(arm, rubber, [s * 0.331, 0.419, 0.154], [0.046, 0.061, 0.044], [-0.389, 0, s * 0.23], 12);

  // Turbine nozzles aim downwards when idle, outwards when the hero jumps.
  const cx = 0.175 * s;
  cushion(wing, rubber, [cx, 0.584, -0.218], [0.088, 0.144, 0.087], 0.74, finish.plain, 16);
  horn(
    wing,
    enamel,
    [
      [cx, 0.418, -0.238, 0],
      [cx, 0.421, -0.238, 0.086],
      [cx, 0.482, -0.242, 0.071],
      [cx, 0.53, -0.247, 0.085],
      [cx, 0.637, -0.239, 0.089],
      [cx, 0.698, -0.221, 0.068],
      [cx, 0.701, -0.216, 0],
    ],
    14,
    accent.gold,
  );
  band(wing, steel, [cx, 0.498, -0.245], [0.077, 0.077], 0.009, [0, 1, 0], finish.gold, 17);
  puff(wing, cyan, [cx, 0.426, -0.237], [0.067, 0.018, 0.067], [], 12, 0, accent.glint);
}

export function robot({ head, hips, spine, sides, tailBind, tip }) {
  display(head);
  cushion(hips, rubber, [0, 0.384, 0], [0.217, 0.123, 0.154], 0.65);
  cushion(spine, lacquer, [0, 0.591, 0], [0.261, 0.181, 0.215], 0.66, main.gold, 24);
  band(spine, steel, [0, 0.768, 0], [0.169, 0.166], 0.033, [0, 1, 0], finish.gold);
  puff(spine, rubber, [0, 0.598, 0.218], [0.122, 0.12, 0.044], [], 16);
  band(spine, enamel, [0, 0.598, 0.24], [0.095, 0.095], 0.018, [0, 0, 1], trim.gold, 24);
  puff(spine, cyan, [0, 0.598, 0.259], [0.068, 0.068, 0.014], [], 16, 0, accent.glint);
  horn(
    spine,
    '#ffffff',
    line(18, (t) => {
      const a = (t * 0.812 + 0.094) * tau;
      return [Math.sin(a) * 0.051, 0.598 + Math.cos(a) * 0.051, 0.275, 0.006];
    }),
    6,
    finish.glint,
  );
  for (const side of sides) limbs(side);
  cable(tailBind, tip);
}
