// The fox costume keeps the dragon's skeleton. Tufts, ear lining and the
// brush move with the head and tail. The two wing bones carry scarf ends.
import { C, V, tau, clamp, finish, main, accent, trim, puff, horn, patch } from './skin.js';

const fur = ['#e44515', '#ff7925', '#ffa43e'];
const flax = ['#f7b16f', '#ffe5b1', '#fff6d9'];
const cocoa = ['#321327', '#56213a', '#87372e'];

// Fade the red coat into a short white chin and let the mask turn up at
// the outer corners. Streaks of cinnamon curl around the nape.
export function foxCoat(t, p, u) {
  const x = Math.abs(p.x);
  const side = Math.abs(u - 0.5) * tau;
  const warm = clamp(0.32 + p.z * 2);
  const root = C('#a82915').lerp(C('#ff6a1c'), warm);
  const crown = C('#ff9829').lerp(C('#ffad42'), warm);
  const ginger = root.lerp(crown, clamp(t + 0.046 * Math.cos(15 * p.x - 9 * p.y)));
  // Tawny chevrons fade into the orange at each side of the head.
  const curl = clamp((side - 1.4) * 1.38);
  const fold = p.y - 0.91 - 0.28 * x - 1.03 * (x + 0.032) ** 2;
  const band = Math.exp(-((fold / 0.076) ** 2)) + 0.8 * Math.exp(-(((fold - 0.156) / 0.061) ** 2));
  ginger.lerp(C('#c33412'), clamp(band) * curl * 0.63);
  ginger.lerp(C('#ffc65b'), curl * clamp((p.y - 1.165) * 3.8) * 0.57);
  const tip = 0.934 + 0.12 * Math.sin(side * 1.07) ** 2 - 0.24 * clamp((side - 1.46) * 1.6);
  const cream = C('#f6a85c').lerp(C('#fff4d5'), clamp((p.y - 0.771) * 3.9));
  return ginger.lerp(cream, clamp(0.5 + (tip - p.y) * 21));
}

export function foxFace(head) {
  for (const s of [-1, 1]) {
    // Stagger the whiskers so the silhouette sweeps back from the muzzle.
    for (const [y, z, drift, span, r] of [
      [1, 0.071, 0.102, 0.223, 0.067],
      [0.948, 0.116, 0.07, 0.268, 0.093],
      [0.911, 0.073, -0.061, 0.187, 0.083],
    ]) {
      horn(
        head,
        flax,
        [
          [0.186 * s, y, z + 0.071, 0],
          [0.251 * s, y, z + 0.066, r * 1.24, r * 1.58],
          [(0.251 + span * 0.39) * s, y + drift * 0.17, z + 0.045, r, r * 1.44],
          [(0.251 + span * 0.7) * s, y + drift * 0.48, z - 0.03, r * 0.74, r * 0.98],
          [(0.251 + span * 0.92) * s, y + drift * 0.79, z - 0.079, r * 0.31, r * 0.38],
          [(0.251 + span) * s, y + drift, z - 0.117, 0],
        ],
        14,
        accent.fur,
        [0, 1, 0],
      );
    }
    // Swept, satin-tipped ears and a nested peach lining.
    horn(
      head,
      (t) => {
        if (t < 0.57) return C('#ec4d1f').lerp(C('#ff852e'), t * 1.64);
        return C('#30192f').lerp(C('#703335'), (1 - t) * 2.3);
      },
      [
        [0.221 * s, 1.213, 0.004, 0.179, 0.123],
        [0.244 * s, 1.287, 0, 0.171, 0.127],
        [0.273 * s, 1.364, -0.009, 0.149, 0.118],
        [0.296 * s, 1.425, -0.018, 0.124, 0.099],
        [0.316 * s, 1.473, -0.027, 0.107, 0.083],
        [0.321 * s, 1.485, -0.032, 0.101, 0.08],
        [0.338 * s, 1.525, -0.04, 0.081, 0.068],
        [0.352 * s, 1.563, -0.054, 0.055, 0.046],
        [0.358 * s, 1.592, -0.074, 0.025, 0.023],
        [0.357 * s, 1.603, -0.085, 0],
      ],
      20,
      main.fur,
    );
    horn(
      head,
      ['#cd4030', '#fc8171', '#ffb48a'],
      [
        [0.239 * s, 1.271, 0.098, 0.116, 0.023],
        [0.27 * s, 1.322, 0.106, 0.101, 0.026],
        [0.295 * s, 1.397, 0.086, 0.078, 0.024],
        [0.32 * s, 1.474, 0.062, 0.044, 0.014],
        [0.343 * s, 1.534, 0.033, 0],
      ],
      14,
      finish.fur,
    );
    for (const [x, h] of [
      [0.235, 0.06],
      [0.281, 0.091],
      [0.316, 0.052],
    ]) {
      horn(
        head,
        flax,
        [
          [x * s, 1.264, 0.068, 0],
          [x * s, 1.291, 0.102, 0.037, 0.031],
          [x * s, 1.326, 0.122, 0.033, 0.02],
          [(x + 0.016) * s, 1.326 + h * 0.55, 0.131, 0.017, 0.012],
          [(x + 0.041) * s, 1.326 + h, 0.117, 0],
        ],
        10,
        accent.fur,
      );
    }

    // Two long red whiskers curl behind each cheek.
    for (const [y, width, h] of [
      [1.097, 0.183, 0.108],
      [1.012, 0.221, 0.045],
    ]) {
      horn(
        head,
        fur,
        [
          [0.19 * s, y, -0.018, 0],
          [0.264 * s, y, -0.029, 0.115, 0.144],
          [(0.264 + width * 0.54) * s, y + h * 0.25, -0.092, 0.082, 0.109],
          [(0.264 + width * 0.88) * s, y + h * 0.63, -0.161, 0.046, 0.051],
          [(0.264 + width) * s, y + h, -0.24, 0],
        ],
        14,
        main.fur,
        [0, 1, 0],
      );
    }
    puff(head, flax, [s * 0.068, 0.954, 0.342], [0.123, 0.087, 0.098], [], 20, -0.039, accent.fur);
    // A subtle double crescent smile, following the round pads of the muzzle.
    patch(
      head,
      '#431629',
      16,
      3,
      (u, v) => {
        const x = u * 0.109;
        const y = 0.941 - 0.024 * Math.sin(u * Math.PI) + 0.011 * u + (v - 0.5) * (0.015 - 0.009 * u ** 7);
        const z =
          0.342 + 0.098 * Math.sqrt(clamp(1 - ((x - 0.068) / 0.123) ** 2 - ((y - 0.954) / 0.087) ** 2));
        return V(s * x, y, z + 0.003);
      },
      finish.plain,
      s < 0,
    );
    for (const [dx, dy] of [
      [0.094, 0.02],
      [0.121, 0.001],
      [0.089, -0.006],
    ]) {
      const z = 0.342 + 0.098 * Math.sqrt(clamp(1 - ((dx - 0.068) / 0.123) ** 2 - (dy / 0.087) ** 2));
      puff(head, '#ba6d42', [s * dx, 0.954 + dy, z], [0.006, 0.005, 0.006], [], 7);
    }
  }
  puff(head, cocoa, [0, 0.997, 0.434], [0.067, 0.047, 0.041], [-0.12, 0, 0], 18, 0.33, finish.glass);
  puff(head, '#ffe5d8', [-0.021, 1.018, 0.469], [0.018, 0.007, 0.005], [], 10, 0, finish.glint);
  // A flame-shaped forelock silhouetted against the trees.
  for (let k = -1; k <= 1; k++) {
    const x = k * 0.066,
      h = 0.055 * Math.abs(k);
    horn(
      head,
      k === 0 ? ['#fb661f', '#ffa431', '#ffcf61'] : fur,
      [
        [x, 1.321, 0.151, 0.079, 0.061],
        [x + 0.008, 1.385 - 0.21 * h, 0.152, 0.068, 0.072],
        [x + 0.018, 1.441 - 0.5 * h, 0.133, 0.057, 0.058],
        [x + 0.038, 1.478 - 0.89 * h, 0.081, 0.041, 0.044],
        [x + 0.072, 1.504 - h, 0.023, 0.025, 0.027],
        [x + 0.112, 1.505 - h, -0.034, 0],
      ],
      13,
      main.fur,
    );
  }
}

export function foxTail(bind, sides) {
  // A single curving brush with a jagged white tip. Move the two meeting
  // rings up and down together so the edge stays sharp at any tessellation.
  function center(t) {
    const sn = Math.sin(t * 1.71);
    return V(0.39 * sn ** 1.83, 0.388 - 0.14 * Math.sin(t * Math.PI) + 0.53 * t * t, -0.16 - 0.573 * sn);
  }
  function brush(t, u) {
    const along = center(t + 0.001)
      .sub(center(Math.max(0, t - 0.001)))
      .normalize();
    const normal = along
      .clone()
      .cross(V(1, 0, 0))
      .normalize();
    const across = normal.clone().cross(along);
    const a = u * tau + t * 0.47;
    const radius =
      (0.083 * (1 - t ** 4) + 0.139 * Math.sin(t * Math.PI) ** 1.35) *
      (1 + 0.021 * Math.cos(a * 8) + 0.013 * Math.cos(a * 5 - 0.3 * t));
    return center(t)
      .addScaledVector(normal, radius * Math.sin(a))
      .addScaledVector(across, radius * Math.cos(a));
  }
  patch(
    bind,
    (v, p, u) => {
      const furColor =
        v < 0.5 ? C('#a9261d').lerp(C('#ff8624'), v * 1.85) : C('#ffd895').lerp(C('#fff9e1'), v);
      return furColor.multiplyScalar(0.95 + 0.063 * Math.cos(u * tau * 8 + v * 5));
    },
    52,
    23,
    (u, v) => {
      const a = u * tau;
      const edge = 0.619 + 0.065 * Math.cos(7 * a + Math.sin(3 * a) + 0.3) + 0.018 * Math.sin(11 * a);
      const t = v < 0.5 ? v * 2.08 * edge : 1 - (1 - v) * 2.08 * (1 - edge);
      return brush(t, u);
    },
    (v) => (v < 0.5 ? main.fur : accent.fur),
  );
  for (const { s, wing } of sides) {
    const end = s > 0 ? 0.038 : 0;
    horn(
      wing,
      (t) => {
        if (t >= 0.7 && t <= 0.8) return C('#ffb333');
        return C('#055469').lerp(C('#16ada8'), Math.sin(t * Math.PI) ** 0.57);
      },
      [
        [0.027 * s, 0.649, -0.201, 0],
        [0.087 * s, 0.642, -0.226, 0.077, 0.032],
        [0.133 * s, 0.604, -0.263, 0.071, 0.033],
        [0.161 * s, 0.566 + end, -0.279, 0.063, 0.031],
        [0.173 * s, 0.512 + end, -0.287, 0.064, 0.025],
        [0.198 * s, 0.471 + end, -0.286, 0.067, 0.024],
        [0.22 * s, 0.449 + end, -0.29, 0.061, 0.023],
        [0.226 * s, 0.444 + end, -0.293, 0.06, 0.021],
        [0.238 * s, 0.433 + end, -0.299, 0.059, 0.021],
        [0.246 * s, 0.423 + end, -0.307, 0.052, 0.018],
        [0.299 * s, 0.38 + end, -0.353, 0],
      ],
      12,
      trim.weave,
    );
  }
}
