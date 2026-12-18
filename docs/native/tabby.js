// The golden tabby has a raised question-mark tail, curved stripes and a
// little bell. The scarf ends flutter on the same joints as the dragon wings.
import { CatmullRomCurve3 } from 'three';
import { V, C, clamp, dye, line, patch, horn, puff, finish, main, accent, trim } from './skin.js';
import { skull, eyes } from './face.js';
import { animal, scarf, cream, gold, nose, band } from './kit.js';

const fur = ['#c55517', '#ed8423', '#ffb336', '#ffd56a'];
const stripes = ['#943525', '#c95b1a', '#a32f18'];
const scarfDye = ['#03405d', '#11b5ac'];

// Conform the tapered markings to the head all the way around the nape.
function tabby(head, face, angle, turn, y, end, width) {
  patch(
    head,
    stripes,
    5,
    12,
    (u, t) => {
      const row = y + t * (end - y);
      const a = angle + turn * t + (u - 0.5) * width * Math.sin(Math.PI * t) ** 0.55;
      const r = face.radius(row);
      return V(
        (face.size[0] * r + 0.004) * Math.sin(a),
        row,
        face.center[2] + (face.size[2] * r + 0.004) * Math.cos(a),
      );
    },
    accent.fur,
    y > end,
  );
}

export function cat({ head, spine, sides, tailBind, ...body }) {
  const face = skull({ width: 0.42, height: 0.341, z: 0.02, depth: 0.356 });
  const arms = ['#a84322', '#feb32e', '#e56e21', '#ffe4b8', '#fff9de'];
  animal({ ...body, sides }, { coat: fur, chest: cream, arms, width: 0.268 });
  puff(
    head,
    (t, p, u) => {
      const a = Math.abs(u - 0.5) * Math.PI * 2;
      const dyeColor = dye(fur, clamp(t + 0.17 * p.z));
      const mask = 0.938 + 0.097 * clamp(1 - a * 1.5) ** 2 - 0.24 * clamp((a - 0.62) * 2);
      return dyeColor.lerp(C('#fff4d0'), clamp((mask - p.y) * 36 + 0.5));
    },
    face.center,
    face.size,
    [],
    56,
    face.taper,
    main.fur,
  );
  eyes(head, face.cheek, {
    x: 0.184,
    y: 1.121,
    width: 1.075,
    height: 1.02,
    pupil: 0.77,
    color: '#3ce59b',
    rim: '#12545e',
    brow: '#743126',
    tilt: 0.015,
  });

  tabby(head, face, 0, 0, 1.409, 1.235, 0.336);
  tabby(head, face, Math.PI, 0, 1.402, 1.04, 0.408);
  for (const s of [-1, 1]) {
    tabby(head, face, 0.58 * s, -0.29 * s, 1.398, 1.271, 0.25);
    tabby(head, face, 2.34 * s, 0.22 * s, 1.387, 1.091, 0.321);
    for (let k = 0; k < 3; k++) {
      patch(
        head,
        stripes,
        5,
        17,
        (u, t) => {
          const a = s * (0.832 + 0.132 * k + t * (1.248 - 0.137 * k));
          const row = 1.21 - 0.119 * k - 0.065 * t + 0.035 * (u * 2 - 1) * Math.sin(Math.PI * t) ** 0.66;
          const r = face.radius(row);
          return V(
            (face.size[0] * r + 0.004) * Math.sin(a),
            row,
            face.center[2] + (face.size[2] * r + 0.004) * Math.cos(a),
          );
        },
        accent.fur,
        s > 0,
      );
    }
    horn(
      head,
      fur,
      [
        [s * 0.247, 1.196, -0.012, 0.158, 0.112],
        [s * 0.267, 1.277, -0.019, 0.161, 0.112],
        [s * 0.295, 1.368, -0.021, 0.131, 0.093],
        [s * 0.331, 1.46, -0.019, 0.086, 0.059],
        [s * 0.362, 1.533, -0.008, 0.043, 0.029],
        [s * 0.37, 1.557, 0.002, 0.022, 0.016],
        [s * 0.369, 1.568, 0.006, 0],
      ],
      18,
      main.fur,
    );
    horn(
      head,
      ['#b73c31', '#ff8274', '#ffc38c'],
      [
        [0.263 * s, 1.265, 0.071, 0.116, 0.025],
        [s * 0.285, 1.316, 0.085, 0.099, 0.024],
        [s * 0.32, 1.397, 0.073, 0.068, 0.018],
        [s * 0.348, 1.454, 0.054, 0.037, 0.016],
        [s * 0.359, 1.505, 0.038, 0],
      ],
      14,
      finish.fur,
    );
    for (const [x, h] of [
      [0.278, 0.077],
      [0.33, 0.043],
    ]) {
      horn(
        head,
        cream,
        [
          [s * x, 1.279, 0.07, 0.042, 0.029],
          [s * x, 1.319, 0.097, 0.035, 0.023],
          [(x + 0.03) * s, 1.319 + h, 0.105, 0],
        ],
        9,
        finish.fur,
      );
    }
    puff(head, cream, [s * 0.057, 0.956, 0.342], [0.116, 0.079, 0.093], [], 21, -0.08, accent.fur);
    patch(
      head,
      '#4c1c2c',
      15,
      3,
      (u, v) => {
        const x = 0.108 * u,
          y = 0.943 - 0.028 * Math.sin(u * Math.PI) + 0.007 * u + (v - 0.5) * (0.013 - 0.01 * u ** 8);
        return V(
          s * x,
          y,
          0.346 + 0.093 * Math.sqrt(clamp(1 - ((x - 0.057) / 0.116) ** 2 - ((y - 0.956) / 0.079) ** 2)),
        );
      },
      finish.plain,
      s < 0,
    );
    for (const [h, l] of [
      [0.046, 0.325],
      [-0.019, 0.342],
      [-0.087, 0.296],
    ]) {
      horn(
        head,
        '#714241',
        line(10, (t) => {
          const x = 0.116 + l * t,
            y = 0.971 + h * (0.5 + t * 0.58) + Math.sin(t * Math.PI) * 0.018;
          return [s * x, y, 0.409 - 0.121 * t * t, 0.005 * (1 - 0.83 * t)];
        }),
        6,
      );
    }
  }
  puff(head, ['#ef3858', '#ff8782'], [0, 0.909, 0.402], [0.036, 0.03, 0.014], [], 13);
  nose(head, ['#b23848', '#f96068', '#ffb88a'], [0, 0.993, 0.43], 0.047);

  scarf(spine, scarfDye, { tilt: 0.043, width: 0.288 });
  band(spine, gold, [0, 0.676, 0.25], [0.036, 0.045], 0.011, [0, 0, 1]);
  puff(spine, gold, [0, 0.624, 0.269], [0.074, 0.074, 0.063], [], 18, 0, finish.gold);
  band(spine, '#ffd951', [0, 0.616, 0.269], [0.074, 0.063], 0.006);
  puff(spine, '#98421a', [0, 0.601, 0.329], [0.013, 0.013, 0.004], [], 10);
  horn(
    spine,
    '#98421a',
    [
      [0, 0.603, 0.329, 0.005],
      [0, 0.577, 0.319, 0.005],
      [0, 0.566, 0.31, 0],
    ],
    7,
  );
  for (const { s, wing } of sides) {
    horn(
      wing,
      scarfDye,
      [
        [0, 0.708, -0.21, 0.059, 0.035],
        [s * 0.097, 0.672, -0.255, 0.068, 0.031],
        [s * 0.161, 0.608, -0.275, 0.068, 0.025],
        [s * 0.182, 0.53, -0.286, 0.057, 0.023],
        [s * 0.215, 0.464, -0.322, 0.046, 0.015],
        [s * 0.268, 0.408, -0.379, 0],
      ],
      12,
      trim.weave,
    );
  }
  puff(spine, scarfDye, [0, 0.687, -0.253], [0.094, 0.073, 0.051], [], 14, 0, trim.weave);
  // The paw stamp echoes the pads on the soles.
  puff(spine, gold, [0, 0.672, -0.301], [0.031, 0.024, 0.008], [], 9, 0, finish.gold);
  for (let k = -1; k <= 1; k++)
    puff(
      spine,
      gold,
      [0.031 * k, 0.712 - 0.009 * Math.abs(k), -0.3],
      [0.012, 0.014, 0.008],
      [],
      8,
      0,
      finish.gold,
    );

  const path = new CatmullRomCurve3([
    V(0, 0.382, -0.139),
    V(0.008, 0.351, -0.353),
    V(0.105, 0.324, -0.564),
    V(0.325, 0.35, -0.665),
    V(0.472, 0.488, -0.657),
    V(0.514, 0.69, -0.641),
    V(0.487, 0.792, -0.639),
    V(0.405, 0.848, -0.635),
    V(0.337, 0.834, -0.635),
  ]);
  horn(
    tailBind,
    (t, p, u, tile) => {
      const rim = dye(tile === accent.fur ? stripes : fur, 0.35 + 0.37 * t);
      if (t >= 0.817) return dye(cream, (t - 0.818) * 4.9);
      return rim.multiplyScalar(0.95 + 0.06 * Math.cos((u + 0.02) * Math.PI * 2));
    },
    line(48, (t) => [
      ...path.getPointAt(t),
      (0.076 + 0.011 * Math.sin(t * Math.PI)) * Math.sqrt(clamp(1 - (Math.max(0, t - 0.93) / 0.07) ** 2)),
    ]),
    16,
    (t) => (t > 0.817 ? finish.fur : Math.floor(t * 12.4) % 2 ? accent.fur : main.fur),
  );
}
