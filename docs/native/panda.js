// The mountain keeper has a soft ivory face, ink markings, a wrapped jacket
// and a bundle of bamboo lashed diagonally across the back.
import { V, C, clamp, tau, line, puff, horn, patch, finish, main, accent, trim } from './skin.js';
import { skull, eyes } from './face.js';
import { animal, band, gold, lock, nose, smile } from './kit.js';

const ivory = ['#aca3bc', '#fff0db', '#ffffed'];
const charcoal = ['#101229', '#23243d', '#434562'];
const jade = ['#005352', '#087c68', '#39c284'];
const bamboo = ['#6e821c', '#acc839', '#fae65c'];
const red = ['#922034', '#e9423b', '#fe9956'];

function face(head) {
  const f = skull({ width: 0.439, height: 0.346, depth: 0.356, y: 1.066, taper: -0.069 });
  puff(head, ivory, f.center, f.size, [], 49, f.taper, main.fur);
  for (const s of [-1, 1]) {
    puff(
      head,
      charcoal,
      [s * 0.302, 1.333, -0.037],
      [0.158, 0.151, 0.119],
      [-0.134, s * 0.25, 0],
      21,
      0,
      accent.fur,
    );
    puff(
      head,
      ['#392338', '#873c56', '#c58383'],
      [s * 0.326, 1.347, 0.058],
      [0.097, 0.092, 0.041],
      [-0.134, s * 0.25, 0],
      19,
    );
    // Follow the skull here, including the part revealed while blinking.
    patch(
      head,
      (t, p) => C('#111024').lerp(C('#424563'), clamp((p.y - 0.96) * 3.7)),
      26,
      5,
      (u, v) => {
        const a = u * tau;
        const x = 0.191 + v * (0.125 * Math.sin(a) - 0.039 * Math.cos(a));
        const y = 1.078 + v * (0.15 * Math.cos(a) + 0.038 * Math.sin(a));
        return V(s * x, y, f.cheek(x, y) + 0.005);
      },
      finish.fur,
      s < 0,
    );
    puff(
      head,
      ['#e76768', '#ffa280'],
      [s * 0.298, 0.97, f.cheek(0.298, 0.97) - 0.006],
      [0.057, 0.026, 0.016],
      [0.31, s * 0.68, 0],
      14,
    );
  }
  eyes(head, (x, y) => f.cheek(x, y) + 0.005, {
    x: 0.182,
    y: 1.101,
    width: 0.92,
    height: 0.95,
    color: '#67e6a7',
    rim: '#155857',
    brow: '#393044',
    blush: false,
  });
  puff(head, ivory, [0, 0.951, 0.326], [0.165, 0.103, 0.119], [], 22, -0.074, main.fur);
  nose(head, charcoal, [0, 0.987, 0.435], 0.057);
  smile(head, (x, y) => 0.326 + 0.119 * Math.sqrt(clamp(1 - (x / 0.165) ** 2 - ((y - 0.951) / 0.103) ** 2)), {
    half: 0.081,
    y: 0.932,
    open: 0.042,
    rise: 0.019,
  });
  for (const [x, y, z] of [
    [0.081, 1.501, 0.045],
    [0.305, 1.523, 0.092],
    [0.404, 1.41, 0.137],
  ]) {
    lock(
      head,
      bamboo,
      [0.214, 1.354, 0.097],
      [0.239 + (x - 0.237) * 0.48, 1.467, 0.09],
      [x, y, z],
      0.043,
      trim.plain,
      [1, 0.49, 0],
      0.02,
    );
  }
  puff(head, red, [0.229, 1.387, 0.097], [0.035, 0.035, 0.035], [], 12);
}

function jacket({ body, sides }) {
  puff(body, jade, [0, 0.536, 0], [0.302, 0.318, 0.249], [], 29, -0.178, trim.weave);
  const front = (x, y) => {
    const h = (y - 0.536) / 0.318;
    return 0.249 * Math.sqrt(clamp((1 - h * h) * (1 - 0.178 * h) ** 2 - (x / 0.302) ** 2));
  };
  patch(
    body,
    ivory,
    10,
    10,
    (u, v) => {
      const y = 0.542 + v * 0.208,
        x = (2 * u - 1) * (y - 0.536) * 0.84;
      return V(x, y, front(x, y) + 0.004);
    },
    finish.weave,
  );
  for (const { s, wing } of sides) {
    horn(
      body,
      ['#02434f', '#0e9d75', '#74d88d'],
      line(12, (t) => {
        const y = 0.477 + 0.275 * t,
          x = s * 0.857 * (y - 0.536);
        return [x, y, front(x, y) + 0.012 - 0.029 * clamp((0.524 - y) * 23), 0.034, 0.017];
      }),
      12,
      trim.weave,
      [1, -s, 0],
    );
    horn(
      wing,
      red,
      [
        [s * 0.021, 0.579, -0.228, 0.041, 0.022],
        [s * 0.109, 0.546, -0.255, 0.062, 0.031],
        [s * 0.173, 0.479, -0.275, 0.046, 0.026],
        [s * 0.23, 0.365, -0.304, 0],
      ],
      12,
      finish.weave,
    );
  }
  band(body, red, [0, 0.447, 0], [0.286, 0.238], 0.034, [0, 1, 0], finish.weave, 34);
  band(body, gold, [0, 0.454, 0], [0.318, 0.271], 0.005, [0, 1, 0], finish.gold, 34);
  for (const y of [0.499, 0.551]) {
    // Keep both buttons and their braid proud of the crossed lapels.
    const z = y < 0.52 ? 0.266 : 0.263;
    horn(
      body,
      gold,
      [
        [-0.066, y, z, 0.008],
        [0, y, z + 0.011, 0.012],
        [0.066, y, z, 0.008],
      ],
      9,
      finish.gold,
    );
    for (const s of [-1, 1])
      puff(body, gold, [s * 0.062, y, z + 0.002], [0.017, 0.017, 0.015], [], 9, 0, finish.gold);
  }
  puff(body, gold, [0, 0.449, 0.271], [0.047, 0.041, 0.021], [], 13, 0, finish.gold);
  puff(body, jade, [0, 0.449, 0.287], [0.026, 0.024, 0.013], [], 11, 0, trim.gold);
}

function bundle(spine) {
  const axis = V(0.474, 0.288, 0),
    start = V(-0.236, 0.434, -0.28);
  const p = (t, dy = 0) =>
    start
      .clone()
      .addScaledVector(axis, t)
      .add(V(0, dy, 0));
  for (const [off, end] of [
    [-0.049, 1],
    [0.049, 0.926],
  ]) {
    horn(
      spine,
      bamboo,
      [
        [...p(0, off), 0],
        [...p(0.01, off), 0.052],
        [...p(0.051, off), 0.053],
        [...p(end - 0.06, off), 0.052],
        [...p(end - 0.01, off), 0.053],
        [...p(end, off), 0],
      ],
      13,
      finish.plain,
      [0, 0, 1],
    );
    for (const t of [0.093, 0.49, end - 0.102])
      band(spine, '#6c8c21', p(t, off).toArray(), [0.054, 0.054], 0.009, axis.toArray(), finish.plain, 14);
  }
  for (const t of [0.257, 0.721])
    band(
      spine,
      ['#964428', '#ffe28a'],
      p(t).toArray(),
      [0.102, 0.054],
      0.013,
      axis.toArray(),
      finish.weave,
      18,
    );
  for (const [x, y] of [
    [0.316, 0.782],
    [0.386, 0.655],
    [0.352, 0.562],
  ]) {
    lock(
      spine,
      ['#15864b', '#a0ce48'],
      p(0.863).toArray(),
      [0.263, 0.698, -0.31],
      [x, y, -0.312],
      0.047,
      finish.plain,
      [0, 1, 0],
      0.016,
    );
  }
}

export function panda(rig) {
  const { head, tailBind, spine } = rig;
  animal(rig, { coat: charcoal, foot: charcoal, paw: charcoal, material: accent.fur, width: 0.275 });
  face(head);
  jacket(rig);
  bundle(spine);
  puff(tailBind, ivory, [0, 0.342, -0.273], [0.106, 0.101, 0.128], [], 18, 0, main.fur);
}
