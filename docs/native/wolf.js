// An alpine pup. The gray temple guard hairs sweep back above a white ruff,
// with a narrow blaze between the eyes and a windswept silver brush.
import { CatmullRomCurve3 } from 'three';
import { V, C, clamp, dye, tau, puff, horn, patch, finish, main, accent, trim } from './skin.js';
import { skull, eyes } from './face.js';
import { animal, lock, scarf, nose, smile, band, gold } from './kit.js';

const coat = ['#1e264e', '#344879', '#6578ac', '#b4c9ec'];
const silver = ['#6a88b8', '#c2d4ee', '#fff8e8'];
const slate = ['#191c3a', '#334167', '#5b76a0'];
const silk = ['#bd3819', '#ff9b1d', '#ffd052'];

function mask(t, p, u) {
  const x = Math.abs(p.x),
    a = Math.abs(0.5 - u) * tau;
  const ink = dye(coat, clamp(0.15 + t * 0.56 - 0.23 * Math.cos(a * 3)));
  const blaze = Math.exp(-((x / 0.126) ** 2));
  const arch = Math.exp(-(((x - 0.19) / 0.132) ** 2));
  const margin = 1.017 + 0.122 * blaze + 0.191 * arch + 0.055 * Math.sin(a * 3);
  const muzzle = clamp((margin - p.y) * 12 + 0.55) * clamp((p.z + 0.032) * 4.6);
  const ridge = Math.abs(a - Math.PI);
  const nape = p.y - 0.932 - 0.134 * ridge - 0.033 * Math.cos(ridge * 9);
  const band = Math.exp(-((nape / 0.063) ** 2)) + 0.55 * Math.exp(-(((nape - 0.172) / 0.057) ** 2));
  ink.lerp(C('#8ca7d3'), clamp(band) * clamp((a - 1.7) * 1.8) * 0.57);
  return ink.lerp(dye(silver, clamp(0.84 - 0.43 * Math.cos(a * 2))), muzzle);
}

function brush(bind) {
  const path = new CatmullRomCurve3([
    V(0, 0.374, -0.133),
    V(-0.056, 0.357, -0.326),
    V(-0.153, 0.359, -0.503),
    V(-0.316, 0.369, -0.656),
    V(-0.502, 0.435, -0.705),
    V(-0.644, 0.573, -0.631),
  ]);
  function surface(u, t) {
    const p = path.getPointAt(t),
      along = path.getTangentAt(t);
    const right = V(0, 1, 0).cross(along).normalize();
    const up = along.clone().cross(right);
    const theta = tau * u;
    const w = 0.071 * (1 - t ** 3) + 0.124 * Math.sin(t * Math.PI) ** 1.16;
    const width = w * (1 + 0.027 * Math.sin(theta * 7 + 3 * t));
    return p
      .addScaledVector(right, Math.cos(theta) * width)
      .addScaledVector(up, Math.sin(theta) * width * 1.11);
  }
  // One continuous brush. The white zigzag follows the same underlying
  // surface and fur direction as the dark coat.
  const split = 0.6;
  patch(
    bind,
    (v, p, u, tile) => {
      const y = 0.5 + 0.5 * Math.sin(tau * u);
      if (tile === accent.fur) return dye(silver, 0.45 + (0.39 * (v - split)) / (1 - split) + 0.16 * y);
      return dye(coat, clamp(0.68 - 0.57 * y + 0.19 * Math.cos((v / split) * tau * 1.39 + 0.97 * y)));
    },
    36,
    20,
    (u, v) => {
      const edge = 0.659 + 0.093 * Math.cos(5 * tau * u + 0.64) + 0.026 * Math.sin(8 * tau * u);
      return surface(u, v < split ? (edge * v) / split : edge + ((1 - edge) * (v - split)) / (1 - split));
    },
    (v) => (v < split ? main.fur : accent.fur),
  );
}

export function wolf(rig) {
  const { head, spine, tailBind, sides } = rig;
  const f = skull({ width: 0.416, depth: 0.367, height: 0.357, taper: -0.024 });
  animal(rig, {
    coat,
    chest: silver,
    arms: ['#586992', '#9fadd2', '#486093', '#222543'],
    legs: coat,
    foot: slate,
    socks: main.fur,
    pad: ['#65475b', '#3f2749'],
  });
  puff(head, mask, f.center, f.size, [], 68, f.taper, main.fur);
  eyes(head, f.cheek, {
    x: 0.181,
    y: 1.132,
    brow: '#1c2544',
    color: '#ffc13a',
    rim: '#80382b',
    tilt: 0.035,
    width: 0.96,
    height: 0.94,
    blush: false,
  });
  for (const s of [-1, 1]) {
    horn(
      head,
      slate,
      [
        [0.237 * s, 1.215, 0.002, 0.14, 0.124],
        [0.253 * s, 1.298, -0.038, 0.154, 0.129],
        [0.27 * s, 1.397, -0.064, 0.135, 0.101],
        [0.286 * s, 1.52, -0.075, 0.098, 0.072],
        [0.31 * s, 1.601, -0.061, 0.056, 0.04],
        [0.315 * s, 1.663, -0.033, 0.023, 0.019],
        [0.311 * s, 1.691, -0.022, 0],
      ],
      18,
      main.fur,
    );
    horn(
      head,
      ['#a05c80', '#e89398', '#f6b897'],
      [
        [0.239 * s, 1.295, 0.059, 0.104, 0.033],
        [0.269 * s, 1.38, 0.044, 0.103, 0.029],
        [0.286 * s, 1.466, 0.023, 0.076, 0.026],
        [0.315 * s, 1.596, -0.002, 0],
      ],
      15,
      finish.fur,
    );
    for (const [x, h] of [
      [0.239, 0.109],
      [0.288, 0.138],
      [0.334, 0.075],
    ]) {
      lock(
        head,
        silver,
        [x * s, 1.29, 0.019],
        [x * s, 1.338, 0.115],
        [(x + 0.009) * s, 1.296 + h, 0.079],
        0.036,
        accent.fur,
      );
    }
    for (const [y, height, reach, z] of [
      [1.169, -0.028, 0.527, -0.137],
      [1.081, -0.076, 0.542, -0.182],
    ]) {
      lock(
        head,
        coat,
        [0.263 * s, y, 0.068],
        [0.409 * s, y + 0.014, 0.024],
        [reach * s, y + height, z],
        0.114,
        main.fur,
        [0, 1, 0],
        0.129,
      );
    }
    for (const [y, h, x, z] of [
      [1.034, -0.091, 0.551, -0.116],
      [0.953, -0.134, 0.452, -0.139],
    ]) {
      lock(
        head,
        silver,
        [0.196 * s, y, 0.146],
        [0.378 * s, y - 0.026, 0.128],
        [x * s, y + h, z],
        0.113,
        accent.fur,
        [0, 1, 0],
        0.142,
      );
    }
    for (const [x, y] of [
      [0.264, 1.016],
      [0.299, 1.04],
      [0.287, 0.995],
    ]) {
      puff(head, '#43587b', [s * x, y, f.cheek(x, y)], [0.011, 0.009, 0.01], [], 7);
    }
  }
  lock(
    head,
    coat,
    [-0.082, 1.321, 0.069],
    [0.099, 1.536, 0.135],
    [0.2, 1.481, -0.034],
    0.106,
    main.fur,
    [0, 1, 0],
  );
  lock(
    head,
    slate,
    [-0.046, 1.298, 0.129],
    [0.06, 1.467, 0.241],
    [0.171, 1.365, 0.243],
    0.064,
    main.fur,
    [0, 1, 0],
  );

  const snout = (x, y) => 0.351 + 0.187 * Math.sqrt(clamp(1 - (x / 0.17) ** 2 - ((y - 0.963) / 0.114) ** 2));
  puff(
    head,
    ['#8699c0', '#f2ece4', '#c1cfe7'],
    [0, 0.963, 0.351],
    [0.17, 0.114, 0.187],
    [],
    29,
    0,
    accent.fur,
  );
  nose(head, ['#130e23', '#242541', '#535078'], [0, 1.012, 0.515], 0.069);
  smile(head, snout, { half: 0.11, rise: 0.018, open: 0.043, y: 0.927 });
  scarf(spine, ['#be3218', '#ffad28'], { tilt: 0.027, width: 0.309, depth: 0.271, stitch: '#ffdc59' });
  for (const { s, wing } of sides) {
    horn(
      wing,
      silk,
      [
        [0, 0.693, -0.214, 0.045, 0.035],
        [0.103 * s, 0.659, -0.245, 0.084, 0.048],
        [0.186 * s, 0.568, -0.274, 0.1, 0.033],
        [0.246 * s, 0.471, -0.309, 0.093, 0.029],
        [0.289 * s, 0.431, -0.372, 0.071, 0.014],
        [0.305 * s, 0.395, -0.455, 0],
      ],
      12,
      trim.weave,
    );
  }
  // Enamel compass at the knot of the scarf.
  for (const s of [-1, 1]) {
    puff(spine, slate, [0, 0.653, 0.264 * s], [0.079, 0.079, 0.027], [], 15, 0, finish.gold);
    band(spine, gold, [0, 0.653, 0.28 * s], [0.066, 0.066], 0.011, [0, 0, 1]);
    for (const dir of [-1, 1])
      horn(
        spine,
        dir > 0 ? '#fff7ce' : '#ff8235',
        [
          [0, 0.653, 0.291 * s, 0.026, 0.011],
          [0.026 * dir, 0.653 + 0.049 * dir, 0.29 * s, 0],
        ],
        8,
        finish.gold,
      );
  }
  brush(tailBind);
}
