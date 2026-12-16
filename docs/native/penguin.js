// A young reef swimmer with a heart-shaped white mask, feathered flippers
// and a long coral scarf carried by the two independent flutter joints.
import { V, C, clamp, tau, line, puff, patch, horn, main, finish, trim, accent } from './skin.js';
import { eyes, skull } from './face.js';
import { leg, lock, scarf, band } from './kit.js';

const down = ['#111732', '#193059', '#264a76', '#508bc1'];
const snow = ['#92b9d0', '#edfaff', '#fffdeb'];
const orange = ['#db531a', '#ff9824', '#ffd152'];
const coral = ['#b31b42', '#ff5352'];

function face(head) {
  const f = skull({ width: 0.407, height: 0.356, y: 1.068, depth: 0.36, taper: -0.107 });
  puff(head, down, f.center, f.size, [], 50, f.taper, main.fur);
  // Wrap one continuous white face around both cheeks, with the dark
  // central feather dipping between the eyes.
  patch(
    head,
    snow,
    56,
    24,
    (u, t) => {
      const a = (u - 0.5) * 2.51,
        q = Math.abs(Math.sin(a));
      const arc = Math.sqrt(clamp(1 - ((u - 0.5) * 2) ** 2));
      const y = 0.986 + arc * (t * (0.355 + 0.133 * Math.sin(q * Math.PI) ** 0.76) - 0.219);
      const r = f.radius(y);
      return V((r * f.size[0] + 0.004) * Math.sin(a), y, f.center[2] + (r * f.size[2] + 0.004) * Math.cos(a));
    },
    accent.fur,
  );
  eyes(head, (x, y) => f.cheek(x, y) + 0.005, {
    x: 0.173,
    y: 1.086,
    width: 1.04,
    height: 1.04,
    pupil: 0.94,
    color: '#31daf4',
    rim: '#075276',
    brow: '#21315c',
  });
  // Rounded upper bill and a narrower lower half frame the smile.
  puff(head, '#55202b', [0, 0.961, 0.411], [0.126, 0.036, 0.097], [], 23);
  puff(head, orange, [0, 0.924, 0.404], [0.104, 0.044, 0.089], [-0.09, 0, 0], 25, 0.32);
  puff(
    head,
    ['#e66711', '#ffaa19', '#fff477'],
    [0, 0.991, 0.423],
    [0.134, 0.061, 0.103],
    [0.22, 0, 0],
    26,
    -0.22,
  );
  for (const s of [-1, 1]) puff(head, '#bc490d', [s * 0.045, 1.026, 0.467], [0.011, 0.006, 0.012], [], 10);
  for (const [x, y, z] of [
    [-0.117, 1.5, -0.023],
    [0.014, 1.51, -0.088],
    [0.143, 1.469, -0.14],
  ]) {
    lock(
      head,
      down,
      [0, 1.354, 0.055],
      [x * 0.55, 1.447, 0.105],
      [x, y, z],
      0.056,
      main.fur,
      [1, 0, 0],
      0.034,
    );
  }
}

function foot({ s, foot, ...side }) {
  leg({ s, ...side }, down, main.fur);
  puff(foot, orange, [s * 0.151, 0.091, 0.067], [0.139, 0.091, 0.181], [-0.23, s * 0.14, 0], 22, -0.26);
  for (let j = -1; j <= 1; j++) {
    const x = s * 0.171 + 0.092 * j,
      z = 0.159 - 0.041 * Math.abs(j);
    puff(foot, orange, [x, 0.049, z], [0.074, 0.055, 0.119], [-0.09, j * 0.35 + s * 0.12, 0], 18, -0.048);
    puff(foot, '#e66724', [x, 0.008, z], [0.052, 0.012, 0.092], [0, j * 0.35 + s * 0.12, 0], 12);
  }
}

function flipper({ s, arm }) {
  horn(
    arm,
    down,
    [
      [s * 0.168, 0.659, 0, 0],
      [s * 0.211, 0.646, -0.012, 0.077, 0.072],
      [s * 0.269, 0.617, -0.005, 0.091, 0.091],
      [s * 0.329, 0.563, 0.021, 0.095, 0.123],
      [s * 0.391, 0.478, 0.05, 0.078, 0.135],
      [s * 0.433, 0.391, 0.062, 0.056, 0.11],
      [s * 0.456, 0.334, 0.063, 0.034, 0.081],
      [s * 0.47, 0.295, 0.054, 0],
    ],
    24,
    main.fur,
    [1, s, 0],
  );
  for (let i = 0; i < 3; i++) {
    const q = i - 1;
    lock(
      arm,
      ['#17305c', '#4e83ac'],
      [s * 0.386, 0.489, 0.051 + q * 0.056],
      [s * 0.467, 0.425, 0.05 + q * 0.066],
      [s * 0.471, 0.301 + q * q * 0.015, 0.049 + q * 0.053],
      0.033,
      main.fur,
      [0, 0, 1],
      0.017,
    );
  }
}

function wrap({ spine, sides }) {
  scarf(spine, coral, { base: 0.698, tilt: 0.013, width: 0.297, depth: 0.266, stitch: '#fff8ad' });
  band(spine, '#fff4ab', [0, 0.729, 0], [0.291, 0.26], 0.007, [-0.045, 1, 0], finish.weave, 36);
  for (const { s, wing } of sides) {
    // The two scarf ends spread behind the swimmer as the arms paddle.
    const length = s === -1 ? 0.274 : 0.211;
    horn(
      wing,
      (t) => C((t > 0.66 && t < 0.74) || (t > 0.79 && t < 0.87) ? '#fff3bc' : '#f4364d'),
      line(32, (t) => [
        s * (0.002 + 0.112 * t + 0.018 * Math.sin(t * Math.PI)),
        0.7 - length * t,
        -0.241 - 0.094 * t - 0.023 * Math.sin(t * tau),
        0.069 - 0.012 * t,
        0.017,
      ]),
      10,
      trim.weave,
      [1, 0.38 * s, 0],
    );
    for (let i = -2; i <= 2; i++) {
      const x = 0.113 + i * 0.024;
      horn(
        wing,
        '#ffe785',
        [
          [s * x, 0.709 - length, -0.334, 0.01],
          [s * (x + 0.019), 0.672 - length, -0.346, 0.01],
          [s * (x + 0.026), 0.659 - length, -0.342, 0],
        ],
        8,
        finish.weave,
      );
    }
  }
  puff(spine, coral, [0, 0.679, -0.263], [0.093, 0.065, 0.055], [], 18, 0, trim.weave);
}

export function penguin(rig) {
  const { head, body, sides, tailBind } = rig;
  puff(body, down, [0, 0.536, 0], [0.302, 0.34, 0.259], [], 32, -0.204, main.fur);
  puff(body, snow, [0, 0.501, 0.106], [0.252, 0.284, 0.179], [], 32, -0.187, accent.fur);
  for (const side of sides) {
    foot(side);
    flipper(side);
  }
  for (let j = -1; j <= 1; j++)
    lock(
      tailBind,
      down,
      [j * 0.067, 0.391, -0.163],
      [j * 0.085, 0.391, -0.283],
      [j * 0.113, 0.303, -0.457 + 0.079 * Math.abs(j)],
      0.073,
      main.fur,
      [1, 0, 0],
      0.049,
    );
  face(head);
  wrap(rig);
}
