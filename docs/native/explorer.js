// A young pathfinder in a short field jacket. Hair, jacket, equipment and
// irises can be dyed independently. The complexion always stays natural.
import { V, clamp, tau, puff, horn, line, patch, finish, main, accent, trim } from './skin.js';
import { skull, eyes } from './face.js';
import { leg, band, scarf, lock, cushion, smile, gold } from './kit.js';

const skin = ['#af482d', '#e58351', '#ffb57c', '#ffcf91'];
const hair = ['#281526', '#572533', '#913f29', '#c46834'];
const saddle = ['#562632', '#9b4225', '#da8636'];
const jacket = ['#074251', '#038980', '#37c4a5'];
const indigo = ['#182144', '#344874', '#53699a'];
const canvas = ['#924226', '#c9652b', '#eca94c'];

function hairdo(head) {
  // The crown follows the goggles precisely. The lower half breaks into a
  // wavy bob at the nape, with a little more volume behind the ears.
  patch(
    head,
    hair,
    64,
    30,
    (u, v) => {
      const a = tau * (u - 0.5),
        latitude = Math.PI * (v - 0.5);
      const h = Math.sin(latitude),
        span = Math.cos(latitude) * (1 - h * 0.021);
      const back = clamp((0.098 - Math.cos(a)) * 3.07);
      const lower = Math.max(0, -h) ** 1.87 * back;
      const wave = 0.5 + 0.5 * Math.cos(a * 13 + 3.2 * v + 0.44 * Math.sin(a * 5));
      const curl = lower * (0.264 + 0.137 * wave) * span;
      return V(
        (0.38 * span + curl) * Math.sin(a),
        1.158 + 0.355 * h - 0.171 * curl * wave,
        -0.031 + (0.347 * span + curl) * Math.cos(a),
      );
    },
    accent.fur,
  );
  for (const s of [-1, 1]) {
    lock(
      head,
      hair,
      [s * 0.268, 1.222, 0.128],
      [s * 0.333, 1.163, 0.178],
      [s * 0.328, 1.003, 0.149],
      0.076,
      accent.fur,
    );
    lock(
      head,
      hair,
      [s * 0.196, 1.209, 0.122],
      [s * 0.278, 1.258, 0.257],
      [s * 0.303, 1.117, 0.244],
      0.081,
      accent.fur,
    );
  }
  lock(
    head,
    hair,
    [-0.191, 1.266, 0.149],
    [-0.085, 1.304, 0.345],
    [0.024, 1.197, 0.362],
    0.09,
    accent.fur,
    [0, 1, 0],
    0.056,
  );
  lock(
    head,
    hair,
    [0.154, 1.266, 0.157],
    [0.052, 1.296, 0.344],
    [-0.114, 1.243, 0.337],
    0.074,
    accent.fur,
    [0, 1, 0],
    0.054,
  );
  lock(
    head,
    hair,
    [0.205, 1.242, 0.119],
    [0.148, 1.302, 0.306],
    [0.079, 1.241, 0.339],
    0.066,
    accent.fur,
    [0, 1, 0],
    0.054,
  );
  lock(head, hair, [-0.183, 1.227, 0.1], [-0.218, 1.28, 0.291], [-0.264, 1.16, 0.286], 0.077, accent.fur);
  lock(
    head,
    hair,
    [0.156, 1.333, -0.058],
    [0.069, 1.558, -0.009],
    [-0.078, 1.532, 0.014],
    0.108,
    accent.fur,
    [0, 1, 0],
  );
}

function goggles(head) {
  // The strap sits on the crown with a brass adjuster over the nape.
  const strap = (u, v) => {
    const a = tau * (u - 0.5),
      y = 1.298 + 0.053 * Math.cos(a) + v * 0.071;
    const h = (y - 1.158) / 0.355,
      span = (1 - 0.021 * h) * Math.sqrt(clamp(1 - h * h));
    return V((0.38 * span + 0.008) * Math.sin(a), y, -0.031 + (0.347 * span + 0.008) * Math.cos(a));
  };
  patch(head, saddle, 42, 4, (u, v) => strap(u, v - 0.5), finish.weave);
  for (const sign of [-1, 1])
    horn(
      head,
      '#f8b05a',
      line(40, (t) => [...strap(t, 0.38 * sign), 0.003]),
      5,
    );
  cushion(head, gold, [0, 1.246, -0.374], [0.066, 0.047, 0.014], 0.35, finish.gold, 15);
  cushion(head, saddle, [0, 1.246, -0.386], [0.048, 0.031, 0.011], 0.35, finish.weave, 12);
  horn(
    head,
    gold,
    [
      [-0.069, 1.341, 0.302, 0.014],
      [0, 1.355, 0.304, 0.019],
      [0.069, 1.34, 0.302, 0.014],
    ],
    9,
    finish.gold,
  );
  for (const s of [-1, 1]) {
    const center = V(0.133 * s, 1.349, 0.276);
    const tilt = [-0.54, s * 0.327, 0],
      n = V(0.321 * s, 0.48, 0.809).normalize();
    puff(head, indigo, center.toArray(), [0.123, 0.117, 0.054], tilt, 19);
    band(head, gold, center.clone().addScaledVector(n, 0.033).toArray(), [0.103, 0.104], 0.014, n.toArray());
    const lens = center.clone().addScaledVector(n, 0.047);
    puff(
      head,
      ['#071e5b', '#0b869c', '#a0efe5'],
      lens.toArray(),
      [0.094, 0.094, 0.029],
      tilt,
      20,
      0,
      finish.glass,
    );
    const streak = lens
      .clone()
      .addScaledVector(n, 0.027)
      .add(V(-0.022, 0.035, -0.013));
    puff(
      head,
      '#e2ffff',
      streak.toArray(),
      [0.027, 0.01, 0.006],
      [-0.53, s * 0.32, 0.38],
      10,
      0,
      finish.glint,
    );
  }
}

function portrait(head) {
  const f = skull({ width: 0.339, height: 0.338, depth: 0.329, y: 1.079, z: 0.054, taper: 0.043 });
  puff(head, skin, f.center, f.size, [], 51, f.taper);
  for (const s of [-1, 1]) {
    puff(head, skin, [s * 0.334, 1.036, 0.023], [0.067, 0.085, 0.054], [0.048, s * 0.32, 0.074 * s], 17);
    puff(
      head,
      ['#b94932', '#db7455'],
      [s * 0.354, 1.033, 0.064],
      [0.033, 0.054, 0.018],
      [0, s * 0.327, 0],
      13,
    );
    puff(
      head,
      ['#d85e38', '#fc9468'],
      [s * 0.222, 0.991, f.cheek(0.222, 0.991) - 0.009],
      [0.062, 0.033, 0.015],
      [0.21, s * 0.72, 0],
      16,
    );
    for (const [x, y] of [
      [0.167, 1],
      [0.191, 1.006],
      [0.215, 0.991],
      [0.192, 0.984],
      [0.234, 1.01],
    ]) {
      puff(head, '#b4593a', [x * s, y, f.cheek(x, y) + 0.008], [0.005, 0.005, 0.004], [], 7);
    }
  }
  eyes(head, f.cheek, {
    x: 0.153,
    y: 1.083,
    color: '#e69b41',
    rim: '#6a2934',
    brow: '#592332',
    width: 0.875,
    height: 0.937,
    blush: false,
    tilt: 0.006,
  });
  puff(head, ['#da7146', '#f99d67', '#ffbc85'], [0, 1.002, 0.367], [0.036, 0.026, 0.03], [], 15);
  smile(head, f.cheek, { y: 0.946, half: 0.097, rise: 0.019, open: 0.049 });
  hairdo(head);
  goggles(head);
}

function pack({ spine, sides, tail, tip }) {
  cushion(spine, saddle, [0, 0.526, -0.235], [0.219, 0.174, 0.118], 0.487, finish.weave, 24);
  cushion(spine, canvas, [0, 0.512, -0.272], [0.195, 0.148, 0.112], 0.547, trim.weave, 20);
  cushion(spine, saddle, [0, 0.56, -0.361], [0.189, 0.08, 0.043], 0.428, finish.weave, 20);
  for (const { s, wing } of sides) {
    horn(
      spine,
      saddle,
      [
        [0.097 * s, 0.414, 0.117, 0.032, 0.014],
        [0.117 * s, 0.447, 0.161, 0.034, 0.019],
        [0.142 * s, 0.55, 0.184, 0.035, 0.02],
        [0.155 * s, 0.631, 0.154, 0.036, 0.023],
        [0.183 * s, 0.724, 0.122, 0.041, 0.023],
        [0.208 * s, 0.734, 0.032, 0.039, 0.024],
        [0.177 * s, 0.664, -0.156, 0.044, 0.025],
        [0.14 * s, 0.59, -0.265, 0.039, 0.024],
      ],
      10,
      finish.weave,
    );
    cushion(spine, gold, [s * 0.151, 0.566, 0.195], [0.036, 0.026, 0.012], 0.36, finish.gold, 12);
    cushion(wing, canvas, [s * 0.22, 0.501, -0.228], [0.065, 0.08, 0.072], 0.49, trim.weave, 16);
    cushion(wing, saddle, [s * 0.22, 0.551, -0.254], [0.069, 0.036, 0.055], 0.5, finish.weave, 13);
    puff(wing, gold, [s * 0.22, 0.545, -0.307], [0.012, 0.013, 0.008], [], 8, 0, finish.gold);
  }
  // Tied bedroll with visible spiral ends.
  horn(
    spine,
    jacket,
    [
      [-0.28, 0.685, -0.276, 0],
      [-0.279, 0.685, -0.276, 0.069],
      [-0.256, 0.685, -0.276, 0.08],
      [0.256, 0.685, -0.276, 0.08],
      [0.279, 0.685, -0.276, 0.069],
      [0.28, 0.685, -0.276, 0],
    ],
    18,
    main.weave,
    [0, 1, 0],
  );
  for (const s of [-1, 1]) {
    band(spine, saddle, [s * 0.166, 0.685, -0.276], [0.081, 0.081], 0.014, [1, 0, 0], finish.weave, 18);
    horn(
      spine,
      '#063947',
      line(21, (t) => {
        const a = t * tau * 1.866,
          r = 0.06 * t;
        return [s * 0.28, 0.685 + r * Math.sin(a), -0.276 + r * Math.cos(a), 0.005];
      }),
      6,
    );
  }
  // Anchor the leather strap to the flap. A lighter influence from the tail
  // lets the compass swing without leaving its mount during a sprint.
  const strap = (p) => [spine, tail, clamp((0.57 - p.y) * 1.6)];
  const charm = () => [spine, tip, 0.204];
  horn(
    strap,
    saddle,
    [
      [0, 0.625, -0.342, 0.026, 0.017],
      [0, 0.602, -0.406, 0.034, 0.015],
      [0, 0.553, -0.409, 0.036, 0.014],
      [0, 0.468, -0.401, 0.036, 0.018],
      [0, 0.418, -0.402, 0.027, 0.014],
    ],
    12,
    finish.weave,
  );
  puff(spine, gold, [0, 0.569, -0.423], [0.013, 0.013, 0.008], [], 9, 0, finish.gold);
  puff(charm, indigo, [0, 0.421, -0.412], [0.079, 0.079, 0.026], [], 17);
  band(charm, gold, [0, 0.421, -0.431], [0.067, 0.067], 0.011, [0, 0, 1]);
  for (const s of [-1, 1])
    horn(
      charm,
      s > 0 ? '#fffbd1' : '#ff5e53',
      [
        [0, 0.421, -0.442, 0.023, 0.009],
        [0.032 * s, 0.421 + s * 0.044, -0.437, 0],
      ],
      8,
      finish.glint,
    );
}

function outfit(rig) {
  const { spine, hips, sides, body } = rig;
  cushion(hips, indigo, [0, 0.392, -0.006], [0.231, 0.143, 0.164], 0.742, finish.weave);
  puff(body, jacket, [0, 0.571, 0], [0.253, 0.243, 0.206], [], 25, -0.108, main.weave);
  band(body, saddle, [0, 0.413, 0], [0.233, 0.163], 0.031, [0, 1, 0], finish.weave);
  cushion(body, gold, [0, 0.413, 0.197], [0.061, 0.037, 0.014], 0.39, finish.gold, 12);
  for (const y of [0.49, 0.55, 0.61])
    puff(spine, gold, [0, y, 0.206], [0.012, 0.012, 0.009], [], 9, 0, finish.gold);
  scarf(spine, ['#e74f15', '#ffb929'], {
    base: 0.721,
    width: 0.234,
    depth: 0.186,
    tilt: 0.028,
    stitch: '#ffda74',
  });
  lock(
    spine,
    ['#f79012', '#ffcf34'],
    [-0.107, 0.731, 0.124],
    [-0.018, 0.667, 0.246],
    [0.073, 0.577, 0.231],
    0.083,
    trim.weave,
    [1, 0.3, 0],
    0.022,
  );
  for (const side of sides) {
    const { s, arm, foot } = side;
    const x = s * 0.151;
    leg(side, indigo, finish.weave);
    cushion(foot, saddle, [x, 0.116, 0.041], [0.132, 0.102, 0.167], 0.654, finish.weave);
    cushion(foot, ['#352134', '#6c402d'], [x, 0.031, 0.043], [0.138, 0.038, 0.177], 0.53);
    cushion(foot, canvas, [x, 0.086, 0.156], [0.127, 0.061, 0.075], 0.743, trim.weave, 16);
    // The laces follow the curved top of each boot.
    for (const y of [0.153, 0.181])
      horn(
        foot,
        '#ffcc74',
        line(10, (t) => {
          const dx = 0.077 * (2 * t - 1);
          const m = 2 / 0.654;
          const z =
            0.041 + 0.167 * clamp(1 - Math.abs(dx / 0.132) ** m - ((y - 0.116) / 0.102) ** m) ** (1 / m);
          return [x + dx, y, z + 0.003 - (2 * t - 1) ** 8 * 0.013, 0.008];
        }),
        8,
      );
    horn(
      arm,
      skin,
      [
        [0.294 * s, 0.664, 0.016, 0],
        [0.326 * s, 0.562, 0.026, 0.069],
        [0.351 * s, 0.48, 0.059, 0.066],
        [0.367 * s, 0.43, 0.085, 0.074],
        [0.368 * s, 0.399, 0.091, 0.068],
        [0.363 * s, 0.373, 0.089, 0],
      ],
      15,
    );
    puff(arm, jacket, [s * 0.278, 0.634, 0.008], [0.105, 0.136, 0.111], [0, 0, s * 0.36], 18, 0, main.weave);
    band(
      arm,
      ['#8be3b4', '#59b095'],
      [s * 0.312, 0.549, 0.018],
      [0.093, 0.09],
      0.018,
      [s * 0.36, -1, 0.12],
      main.weave,
      19,
    );
    puff(arm, skin, [0.326 * s, 0.449, 0.137], [0.032, 0.048, 0.036], [-0.43, 0, 0.31 * s], 11);
    for (let k = -1.5; k <= 1.5; k++)
      puff(
        arm,
        skin,
        [s * (0.373 + 0.032 * k), 0.391 + 0.009 * Math.abs(k), 0.114 - 0.013 * Math.abs(k)],
        [0.023, 0.052, 0.034],
        [-0.37, 0, 0.09 * s],
        10,
      );
  }
}

export function explorer(rig) {
  portrait(rig.head);
  outfit(rig);
  pack(rig);
}
