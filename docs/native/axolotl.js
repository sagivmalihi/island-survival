// The fronds sit behind a broad, flattened smiling face. A continuous fin
// wraps the tapering tail, with a brighter rim and a paler belly underneath.
import { CatmullRomCurve3 } from 'three';
import { V, C, tau, clamp, line, puff, horn, plate, patch, main, accent, trim, finish } from './skin.js';
import { eyes, skull } from './face.js';
import { leg, arm, smile, scarf, gold } from './kit.js';

const pink = ['#db5189', '#ff92ae', '#ffc3bd', '#ffded0'];
const coral = ['#ac1657', '#ee1d71', '#ff6083', '#ffb182'];
const ocean = ['#045891', '#1ab4be', '#62f2d6'];

function gill(head, s, x, y, dx, dy, curve) {
  const direction = V(s * dx, dy, 0).normalize();
  const across = V(-s * direction.y, Math.abs(direction.x), 0);
  const pole = (t) =>
    V(s * (x + t * dx), y + t * dy, -0.051 - 0.093 * t * t).addScaledVector(
      across,
      curve * Math.sin(Math.PI * t),
    );
  horn(
    head,
    coral,
    line(10, (t) => [...pole(t), 0.043 * Math.sqrt(1 - t ** 4)]),
    12,
    accent.sail,
  );
  for (const sign of [-1, 1]) {
    for (const t of [0.24, 0.44, 0.646]) {
      const p = pole(t);
      const length = 0.092 + 0.043 * t;
      horn(
        head,
        ['#e31e66', '#fe4484', '#ff8786', '#ffcc91'],
        line(6, (u) => {
          const q = p
            .clone()
            .addScaledVector(direction, u * u * 0.078 + 0.03 * u)
            .addScaledVector(across, sign * length * u);
          q.z += 0.017 * Math.sin(u * Math.PI);
          const r = 0.034 * Math.sqrt(1 - u ** 3);
          return [...q, r, r * 0.82];
        }),
        8,
        accent.sail,
      );
    }
  }
}

function fin(bind) {
  const path = new CatmullRomCurve3([
    V(0, 0.379, -0.093),
    V(0, 0.345, -0.297),
    V(0.054, 0.321, -0.507),
    V(0.149, 0.334, -0.648),
    V(0.281, 0.389, -0.726),
    V(0.397, 0.516, -0.772),
    V(0.526, 0.625, -0.797),
  ]);
  const section = (t) => {
    const center = path.getPointAt(t),
      forward = path.getTangentAt(t);
    const side = V(0, 1, 0).cross(forward).normalize();
    return { center, side, up: forward.clone().cross(side) };
  };
  horn(
    bind,
    pink,
    line(18, (t) => [...path.getPointAt(t), 0.126 * (1 - t) ** 0.87]),
    17,
    main.plain,
  );
  patch(
    bind,
    (t, p, u) => {
      const h = Math.abs(Math.sin(u * tau));
      return C('#b91d65')
        .lerp(C('#f9468e'), h)
        .lerp(C('#ffca9f'), clamp((h - 0.87) * 7));
    },
    24,
    24,
    (u, t) => {
      const { center, side, up } = section(t);
      const a = u * tau,
        wave = Math.sin(t * Math.PI) ** 0.62;
      const ridge = 0.177 + 0.052 * Math.cos((t - 0.25) * tau * 1.74);
      const width = wave * (Math.sin(a) > 0 ? ridge : 0.122);
      return center
        .addScaledVector(up, width * Math.sin(a))
        .addScaledVector(side, 0.029 * wave * Math.cos(a));
    },
    accent.sail,
  );
  for (let i = 0; i < 6; i++) {
    const t = 0.24 + i * 0.096,
      { center, side, up } = section(t);
    const z = 0.125 * (1 - t) ** 0.87;
    for (const s of [-1, 1]) {
      const p = center
        .clone()
        .addScaledVector(up, 0.021)
        .addScaledVector(side, s * z * 0.93);
      const r = 0.016 - 0.0014 * i;
      puff(bind, '#fff8c0', p.toArray(), [r, r, r], [], 7, 0, finish.glint);
    }
  }
}

export function axolotl(rig) {
  const { head, body, spine, tailBind, sides } = rig;
  const f = skull({ width: 0.467, height: 0.29, depth: 0.336, taper: -0.112, y: 1.051, z: 0.045 });
  puff(head, pink, f.center, f.size, [], 54, f.taper, main.plain);
  eyes(head, f.cheek, {
    x: 0.222,
    y: 1.077,
    width: 0.95,
    height: 0.97,
    color: '#48dafa',
    rim: '#312573',
    blush: false,
  });
  smile(head, f.cheek, { half: 0.154, rise: 0.024, y: 0.962, open: 0.048 });
  for (const s of [-1, 1]) {
    gill(head, s, 0.343, 1.168, 0.16, 0.336, 0.012);
    gill(head, s, 0.397, 1.087, 0.295, 0.125, -0.034);
    gill(head, s, 0.372, 1.018, 0.263, -0.131, -0.035);
    puff(head, '#b14c65', [s * 0.023, 1.018, f.cheek(0.023, 1.018)], [0.008, 0.009, 0.006], [], 9);
    puff(
      head,
      ['#e33f70', '#ff7391'],
      [0.324 * s, 0.989, f.cheek(0.324, 0.989) - 0.005],
      [0.075, 0.038, 0.018],
      [0.12, s * 0.69, 0],
      16,
    );
    for (const [dx, dy, r] of [
      [0.301, 0.992, 0.009],
      [0.327, 1.003, 0.007],
      [0.342, 0.988, 0.006],
    ]) {
      puff(head, '#fff6ca', [dx * s, dy, f.cheek(dx, dy) + 0.014], [r, r, r], [], 7, 0, finish.glint);
    }
    // A constellation of pearls arcs over the back of the head.
    for (let i = 0; i < 8; i++) {
      const a = 1.9 + 0.162 * i,
        y = 1.029 + 0.091 * Math.sin(i * 0.664),
        r = 0.012 + 0.012 * (i % 2);
      const radius = f.radius(y),
        x = s * 0.467 * radius * Math.sin(a),
        z = 0.045 + 0.336 * radius * Math.cos(a);
      puff(head, i % 3 === 0 ? '#ec5888' : '#fff1b2', [x, y, z], [r, r, r * 0.38], [0, s * a, 0], 9);
    }
  }
  puff(body, pink, [0, 0.526, 0], [0.277, 0.315, 0.244], [], 27, -0.125, main.plain);
  puff(body, ['#ee919f', '#ffe5cb', '#fffdee'], [0, 0.508, 0.138], [0.211, 0.25, 0.133], [], 24);
  for (const side of sides) {
    const { foot, s, arm: hand, wing } = side;
    leg(side, pink, main.plain);
    arm(side, ['#f072a8', '#fcc3b9', '#ff879a'], main.plain);
    puff(foot, pink, [s * 0.153, 0.09, 0.052], [0.134, 0.101, 0.156], [], 18, -0.102, main.plain);
    for (let j = -1; j <= 1; j++) {
      const px = s * 0.165 + j * 0.066,
        pz = 0.18 - Math.abs(j) * 0.021;
      puff(
        foot,
        ['#d83871', '#f86e92', '#ffb19b'],
        [px, 0.052, pz],
        [0.04, 0.05, 0.076],
        [0, j * 0.23, 0],
        11,
        0,
        accent.plain,
      );
      puff(
        hand,
        ['#e92d6b', '#ff7497', '#ffb8aa'],
        [s * (0.383 + 0.052 * j), 0.379, 0.116 - Math.abs(j) * 0.016],
        [0.032, 0.069, 0.043],
        [-0.475, 0, j * s * 0.29],
        11,
        0,
        accent.plain,
      );
    }
    puff(hand, pink, [s * 0.333, 0.446, 0.131], [0.044, 0.053, 0.055], [], 10, 0, main.plain);
    horn(
      wing,
      ocean,
      [
        [s * 0.079, 0.697, -0.198, 0.059, 0.03],
        [s * 0.162, 0.659, -0.244, 0.083, 0.037],
        [s * 0.21, 0.588, -0.264, 0.094, 0.041],
        [s * 0.273, 0.546, -0.268, 0.061, 0.028],
        [s * 0.339, 0.519, -0.307, 0],
      ],
      12,
      trim.sail,
    );
  }
  scarf(spine, ['#0e7895', '#56e6da'], { base: 0.709, width: 0.288, depth: 0.25, tilt: -0.025 });
  for (const s of [-1, 1]) {
    // A five-armed starfish clasp at the front and back of the collar.
    const contour = Array.from({ length: 10 }, (_, i) => {
      const a = (tau * i) / 10,
        r = i % 2 ? 0.049 : 0.093;
      return [Math.sin(a) * r, 0.654 + Math.cos(a) * r];
    });
    plate(spine, gold, contour, s * 0.271, 0.015, 0.008, finish.gold);
    puff(spine, ['#ff8a73', '#fff1ae'], [0, 0.654, 0.289 * s], [0.037, 0.037, 0.019], [], 12, 0, trim.gold);
  }
  fin(tailBind);
}
