// The mane and tail are individually curved locks. Each has its own bent
// center line and rolled highlights so they also read in silhouette.
import { CatmullRomCurve3 } from 'three';
import { V, tau, line, puff, horn, plate, finish, main, accent, trim } from './skin.js';
import { skull, eyes } from './face.js';
import { gold, leg, arm, band, smile, scarf } from './kit.js';

const coat = ['#9584d1', '#efddff', '#fff5ff', '#fffef0'];
const lilac = ['#5930a3', '#a46aef', '#be9af7'];
const rose = ['#b51e65', '#fd5099', '#ffa6c6'];
const blue = ['#3f4fc3', '#478ef1', '#85dfff'];
const sea = ['#1789a7', '#21cbce', '#bcfff5'];
const hoof = ['#643282', '#9452bc', '#cf83cd'];

function curl(bone, paint, points, width) {
  const curve = new CatmullRomCurve3(points.map((p) => V(...p)));
  horn(
    bone,
    paint,
    line(16, (t) => {
      const w = width * (0.59 + 0.52 * Math.sin(Math.PI * t)) * (1 - t ** 3);
      return [...curve.getPointAt(t), w, w * 0.84];
    }),
    12,
    accent.plain,
  );
}

function mane(head) {
  curl(
    head,
    lilac,
    [
      [0, 1.394, 0.112],
      [-0.061, 1.422, -0.067],
      [-0.087, 1.291, -0.274],
      [-0.126, 1.133, -0.353],
      [-0.113, 0.962, -0.337],
      [-0.196, 0.865, -0.301],
    ],
    0.133,
  );
  curl(
    head,
    blue,
    [
      [0.032, 1.374, 0.03],
      [0.088, 1.386, -0.154],
      [0.127, 1.223, -0.304],
      [0.091, 1.047, -0.351],
      [0.115, 0.93, -0.316],
      [0.237, 0.888, -0.263],
    ],
    0.132,
  );
  curl(
    head,
    sea,
    [
      [-0.103, 1.343, 0.032],
      [-0.201, 1.301, -0.173],
      [-0.237, 1.198, -0.26],
      [-0.232, 1.042, -0.288],
      [-0.324, 0.907, -0.169],
    ],
    0.083,
  );
  curl(
    head,
    rose,
    [
      [-0.092, 1.415, 0.038],
      [-0.117, 1.422, -0.207],
      [-0.084, 1.258, -0.409],
      [0.021, 1.113, -0.429],
      [-0.012, 0.957, -0.387],
      [-0.124, 0.815, -0.311],
    ],
    0.091,
  );
  curl(
    head,
    lilac,
    [
      [0.121, 1.363, 0.05],
      [0.213, 1.279, -0.212],
      [0.207, 1.123, -0.299],
      [0.292, 0.979, -0.234],
      [0.339, 0.966, -0.165],
    ],
    0.076,
  );
  curl(
    head,
    blue,
    [
      [-0.051, 1.381, 0.055],
      [-0.129, 1.429, 0.129],
      [-0.246, 1.349, 0.184],
      [-0.321, 1.239, 0.144],
      [-0.352, 1.197, 0.108],
    ],
    0.081,
  );
  curl(
    head,
    rose,
    [
      [0.019, 1.367, 0.114],
      [-0.061, 1.437, 0.148],
      [-0.166, 1.372, 0.227],
      [-0.267, 1.304, 0.213],
      [-0.32, 1.342, 0.173],
    ],
    0.083,
  );
  curl(
    head,
    sea,
    [
      [-0.054, 1.405, 0.069],
      [0.063, 1.458, 0.127],
      [0.155, 1.396, 0.195],
      [0.212, 1.351, 0.184],
      [0.289, 1.379, 0.125],
    ],
    0.074,
  );
}

function magicHorn(head) {
  const center = (t) => V(0, 1.334 + 0.412 * t, 0.228 + 0.09 * t);
  const r = (t) => 0.064 * (1 - t) ** 0.72;
  horn(
    head,
    ['#cc611c', '#fdab34', '#ffe490', '#fff4c6'],
    line(15, (t) => [...center(t), r(t)]),
    18,
    finish.gold,
  );
  horn(
    head,
    ['#ffb436', '#fff1b4', '#fff7df'],
    line(58, (t) => {
      const a = t * tau * 4.66;
      const p = center(t).add(V(r(t) * Math.sin(a), 0, r(t) * Math.cos(a)));
      return [...p, 0.012 * (1 - t ** 2)];
    }),
    8,
    finish.gold,
  );
  band(head, gold, [0, 1.357, 0.233], [0.067, 0.068], 0.011, [0, 1, 0.22]);
}

function jewel(bone, y, z, size) {
  const border = [
    [-0.89, 0.03],
    [-0.91, 0.43],
    [-0.68, 0.72],
    [-0.33, 0.762],
    [0, 0.458],
    [0.33, 0.762],
    [0.68, 0.72],
    [0.91, 0.43],
    [0.89, 0.03],
    [0, -0.846],
  ];
  const outline = (k) => border.map(([x, v]) => [x * size * k, y + v * size * k]);
  plate(bone, gold, outline(1), z, 0.021, 0.006, finish.gold);
  plate(
    bone,
    ['#8131ba', '#e423a6', '#ff7cc6'],
    outline(0.79),
    z + Math.sign(z) * 0.016,
    0.016,
    0.006,
    trim.gold,
  );
  puff(
    bone,
    '#ffefcd',
    [-size * 0.32, y + size * 0.27, z + Math.sign(z) * 0.032],
    [0.011, 0.008, 0.004],
    [],
    7,
    0,
    finish.glint,
  );
}

export function unicorn({ head, body, spine, sides, tailBind }) {
  const f = skull({ width: 0.395, height: 0.361, depth: 0.349, y: 1.083, z: 0.022, taper: -0.032 });
  puff(head, coat, f.center, f.size, [], 48, f.taper, main.plain);
  eyes(head, f.cheek, {
    x: 0.179,
    y: 1.124,
    brow: '#684075',
    color: '#be7cff',
    rim: '#582577',
    lashes: true,
    tilt: -0.005,
  });
  const muzzle = (x, y) =>
    0.326 + 0.162 * Math.sqrt(Math.max(0, 1 - (x / 0.215) ** 2 - ((y - 0.945) / 0.135) ** 2));
  puff(head, ['#cc76ac', '#fba7bd', '#ffd8d5'], [0, 0.945, 0.326], [0.215, 0.135, 0.162], [], 29);
  smile(head, muzzle, { half: 0.086, rise: 0.019, y: 0.909, open: 0.034 });
  for (const s of [-1, 1]) {
    puff(
      head,
      '#ae5473',
      [s * 0.082, 0.989, muzzle(0.082, 0.989)],
      [0.016, 0.012, 0.009],
      [-0.27, 0.26 * s, -0.55 * s],
      10,
    );
    horn(
      head,
      coat,
      [
        [0.225 * s, 1.218, 0.005, 0.109, 0.103],
        [0.277 * s, 1.327, 0.012, 0.119, 0.087],
        [0.326 * s, 1.434, 0.013, 0.094, 0.073],
        [0.342 * s, 1.518, -0.015, 0.063, 0.047],
        [0.34 * s, 1.572, -0.031, 0.023, 0.015],
        [0.337 * s, 1.582, -0.037, 0],
      ],
      16,
      main.plain,
    );
    horn(
      head,
      ['#c5488f', '#ff87aa', '#f9ced6'],
      [
        [0.259 * s, 1.303, 0.085, 0.065, 0.017],
        [0.304 * s, 1.383, 0.091, 0.059, 0.026],
        [0.33 * s, 1.45, 0.069, 0.05, 0.02],
        [0.342 * s, 1.539, 0.021, 0],
      ],
      13,
    );
    for (const [x, y, w] of [
      [0.329, 1.135, 0.016],
      [0.356, 1.08, 0.011],
      [0.36, 1.159, 0.008],
    ]) {
      puff(head, '#ffd05b', [x * s, y, f.cheek(x, y)], [w, w * 1.18, w], [], 8, 0, finish.gold);
    }
  }
  mane(head);
  magicHorn(head);
  puff(body, coat, [0, 0.535, 0], [0.266, 0.316, 0.219], [], 26, -0.139, main.plain);
  puff(body, ['#f4bbcf', '#ffe5f3', '#fff8ef'], [0, 0.506, 0.13], [0.194, 0.239, 0.121], [], 22);
  scarf(spine, ['#61218c', '#c870e1'], { base: 0.726, width: 0.28, depth: 0.243, tilt: 0.003 });
  jewel(spine, 0.657, 0.265, 0.077);
  jewel(spine, 0.635, -0.257, 0.082);

  for (const side of sides) {
    const { arm: hand, s, foot, wing } = side;
    leg(side, coat, main.plain);
    arm(side, ['#fde9ff', '#f3ddff', '#c4c3fa', '#be7ce7'], main.plain);
    const x = s * 0.151;
    horn(
      foot,
      hoof,
      [
        [x, -0.006, 0.06, 0],
        [x, -0.004, 0.06, 0.113, 0.133],
        [x, 0.006, 0.061, 0.132, 0.157],
        [x, 0.031, 0.059, 0.137, 0.163],
        [x, 0.089, 0.052, 0.134, 0.149],
        [x, 0.136, 0.027, 0.116, 0.128],
        [x, 0.162, 0.02, 0.1, 0.109],
        [x, 0.18, 0.02, 0],
      ],
      20,
      trim.plain,
    );
    band(foot, gold, [x, 0.126, 0.041], [0.129, 0.157], 0.011);
    band(foot, gold, [x, 0.017, 0.059], [0.134, 0.162], 0.006);
    horn(
      hand,
      hoof,
      [
        [s * 0.376, 0.338, 0.103, 0],
        [s * 0.376, 0.347, 0.103, 0.087, 0.086],
        [s * 0.38, 0.365, 0.098, 0.104, 0.109],
        [s * 0.38, 0.415, 0.078, 0.109, 0.108],
        [s * 0.38, 0.458, 0.054, 0.092, 0.091],
        [s * 0.377, 0.482, 0.041, 0],
      ],
      16,
      trim.plain,
    );
    band(hand, gold, [s * 0.379, 0.451, 0.06], [0.102, 0.106], 0.009, [0, 1, -0.3]);
    horn(
      wing,
      lilac,
      [
        [s * 0.04, 0.675, -0.203, 0.046, 0.019],
        [s * 0.13, 0.674, -0.238, 0.059, 0.034],
        [s * 0.191, 0.716, -0.244, 0.064, 0.048],
        [s * 0.228, 0.713, -0.229, 0],
      ],
      12,
      trim.weave,
    );
  }
  // A fan of different locks held by the two tail bones. The finer strands
  // curve in the opposite direction so that they lift away during a stride.
  curl(
    tailBind,
    lilac,
    [
      [0, 0.371, -0.141],
      [0.038, 0.34, -0.371],
      [0.116, 0.329, -0.522],
      [0.301, 0.376, -0.69],
      [0.479, 0.433, -0.741],
      [0.534, 0.541, -0.689],
    ],
    0.144,
  );
  curl(
    tailBind,
    blue,
    [
      [0, 0.384, -0.156],
      [0.059, 0.468, -0.346],
      [0.179, 0.461, -0.59],
      [0.346, 0.464, -0.696],
      [0.443, 0.516, -0.686],
    ],
    0.106,
  );
  curl(
    tailBind,
    rose,
    [
      [0, 0.432, -0.185],
      [-0.042, 0.492, -0.401],
      [0.059, 0.425, -0.624],
      [0.171, 0.342, -0.731],
      [0.31, 0.326, -0.756],
      [0.469, 0.406, -0.738],
    ],
    0.103,
  );
  curl(
    tailBind,
    sea,
    [
      [0, 0.359, -0.211],
      [0.011, 0.315, -0.509],
      [0.093, 0.255, -0.69],
      [0.265, 0.226, -0.754],
      [0.389, 0.269, -0.768],
    ],
    0.074,
  );
}
