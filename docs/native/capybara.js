// River guide. Tiny round ears, a broad square-ended nose, paired nostrils
// and warm cinnamon guard hairs give the face its shape from the side too.
import { V, tau, line, puff, horn, main, accent, trim, finish } from './skin.js';
import { skull, eyes } from './face.js';
import { animal, cushion, lock, scarf, gold, band } from './kit.js';

const cinnamon = ['#8e4025', '#bf6931', '#dd8a40', '#f8b962'];
const dark = ['#361e2e', '#60332a', '#87432d'];
const sand = ['#aa5b33', '#e3a354', '#ffe494'];
const river = ['#005070', '#10c9b3'];

function face(head) {
  const f = skull({ width: 0.407, height: 0.339, depth: 0.369, y: 1.068, z: 0.021, taper: -0.064 });
  puff(head, cinnamon, f.center, f.size, [], 54, f.taper, main.fur);
  for (const s of [-1, 1]) {
    puff(
      head,
      dark,
      [s * 0.275, 1.326, -0.015],
      [0.099, 0.128, 0.089],
      [-0.08, s * 0.46, -s * 0.35],
      24,
      0,
      main.fur,
    );
    puff(
      head,
      ['#4a2132', '#a64e36', '#ffc185'],
      [s * 0.296, 1.337, 0.046],
      [0.064, 0.077, 0.035],
      [-0.08, s * 0.42, -s * 0.35],
      18,
    );
    puff(head, sand, [s * 0.282, 1.309, 0.062], [0.055, 0.03, 0.034], [], 16, 0, accent.fur);
    // Small tufts behind each ear break up the silhouette from the back.
    for (let j = 0; j < 3; j++) {
      const x = s * (0.162 + j * 0.049);
      lock(
        head,
        cinnamon,
        [x, 1.27, -0.114],
        [x + 0.021 * s, 1.325 - j * 0.035, -0.17],
        [x + 0.045 * s, 1.336 - j * 0.031, -0.215],
        0.045,
        main.fur,
      );
    }
  }
  eyes(head, f.cheek, {
    x: 0.219,
    y: 1.12,
    width: 0.84,
    height: 0.88,
    pupil: 0.94,
    color: '#ffad4f',
    rim: '#673137',
    brow: '#642d24',
    blush: false,
    tilt: -0.02,
  });
  // The flat muzzle stays warm and dark on a dyed animal. Its offset face
  // has room for the snout, dimples, whiskers and a small forked smile.
  puff(head, sand, [0, 0.919, 0.292], [0.239, 0.165, 0.173], [], 34, -0.05, accent.fur);
  cushion(
    head,
    ['#4a2928', '#773e2d', '#ad6134'],
    [0, 0.963, 0.389],
    [0.19, 0.128, 0.119],
    0.63,
    finish.fur,
    40,
  );
  for (const s of [-1, 1]) {
    puff(
      head,
      '#27142a',
      [s * 0.091, 1.012, 0.503],
      [0.034, 0.021, 0.011],
      [0, s * 0.23, s * 0.29],
      16,
      0,
      finish.glass,
    );
    puff(head, '#ffcc85', [s * 0.096, 1.036, 0.498], [0.026, 0.005, 0.006], [0, s * 0.23, s * 0.29], 10);
    for (const [dx, dy] of [
      [0.111, 0.955],
      [0.135, 0.93],
      [0.142, 0.967],
    ]) {
      puff(head, '#4e2530', [s * dx, dy, 0.508 - 0.012 * (dx / 0.14) ** 3], [0.008, 0.008, 0.007], [], 9);
    }
    puff(
      head,
      ['#d86b54', '#ffa877'],
      [s * 0.293, 1.012, f.cheek(0.293, 1.012)],
      [0.054, 0.024, 0.012],
      [0.18, s * 0.78, 0],
      16,
    );
    horn(
      head,
      '#31192a',
      line(9, (t) => [
        s * 0.08 * t,
        0.922 - 0.019 * Math.sin(t * Math.PI) + 0.006 * t,
        0.507 - 0.004 * t,
        0.0075 * (1.1 - 0.47 * t),
      ]),
      8,
    );
  }
  horn(
    head,
    '#31192a',
    [
      [0, 0.967, 0.506, 0.006],
      [0, 0.953, 0.508, 0.008],
      [0, 0.919, 0.507, 0.007],
    ],
    8,
  );
  for (let i = 0; i < 3; i++)
    lock(
      head,
      cinnamon,
      [0.036 + i * 0.025, 1.366, 0.047],
      [-0.046 + i * 0.056, 1.427, 0.073],
      [-0.118 + i * 0.084, 1.453 - i * 0.014, 0.078],
      0.037,
      main.fur,
    );
}

// A little citrus slice at the knot of a travel scarf.
function scarfPin(spine) {
  scarf(spine, river, { base: 0.691, depth: 0.268, tilt: -0.029, stitch: '#ffde75' });
  puff(spine, gold, [0, 0.636, 0.268], [0.075, 0.076, 0.027], [], 22, 0, finish.gold);
  puff(spine, '#ff9422', [0, 0.636, 0.286], [0.064, 0.064, 0.019], [], 20);
  band(spine, '#ffec97', [0, 0.636, 0.297], [0.055, 0.055], 0.005, [0, 0, 1], finish.plain, 20);
  for (let i = 0; i < 7; i++) {
    const a = (i * tau) / 7;
    horn(
      spine,
      '#fff9c2',
      line(4, (t) => [
        0.054 * Math.cos(a) * t,
        0.636 + 0.054 * Math.sin(a) * t,
        0.306 - 0.008 * t * t,
        0.0035,
      ]),
      6,
    );
  }
  const root = V(0.024, 0.697, 0.281);
  lock(
    spine,
    ['#16864d', '#a8d636'],
    root.toArray(),
    [0.066, 0.723, 0.284],
    [0.121, 0.701, 0.279],
    0.024,
    finish.plain,
    [0, 1, 0],
    0.009,
  );
}

export function capybara(rig) {
  const { head, spine, sides } = rig;
  animal(rig, {
    coat: cinnamon,
    chest: sand,
    foot: dark,
    paw: dark,
    pad: '#673245',
    socks: finish.fur,
    width: 0.297,
    depth: 0.256,
  });
  face(head);
  scarfPin(spine);
  for (const { s, wing } of sides) {
    horn(
      wing,
      river,
      [
        [s * 0.012, 0.708, -0.21, 0.028, 0.015],
        [s * 0.048, 0.685, -0.257, 0.064, 0.02],
        [s * 0.097, 0.627, -0.276, 0.076, 0.018],
        [s * 0.141, 0.569, -0.292, 0.052, 0.012],
        [s * 0.217, 0.537, -0.304, 0],
      ],
      13,
      trim.weave,
      [1, s, 0],
    );
    horn(
      wing,
      '#ffca51',
      [
        [s * 0.124, 0.596, -0.307, 0.007],
        [s * 0.165, 0.596, -0.302, 0.01],
        [s * 0.168, 0.604, -0.286, 0.006],
      ],
      7,
    );
  }
  puff(spine, river, [0, 0.691, -0.254], [0.074, 0.054, 0.057], [], 15, 0, trim.weave);
}
