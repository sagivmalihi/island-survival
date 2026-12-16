// Facial surfaces use the same bind coordinates as the body. Blinking is
// a single glTF morph target, including eyelashes, highlights and brows.
import { V, C, tau as TAU, clamp, patch, puff, horn, expression, finish, iris, line } from './skin.js';

const ink = '#35172d';

export function skull({
  width = 0.422,
  height = 0.351,
  depth = 0.369,
  y = 1.071,
  z = 0.027,
  taper = -0.102,
} = {}) {
  const radius = (h) => {
    const t = (h - y) / height;
    return (1 + taper * t) * Math.sqrt(clamp(1 - t * t));
  };
  const cheek = (x, h) => z + depth * Math.sqrt(clamp(radius(h) ** 2 - (x / width) ** 2));
  return { center: [0, y, z], size: [width, height, depth], radius, cheek, taper };
}

export function eyes(head, cheek, settings) {
  for (const side of [-1, 1]) eye(head, cheek, side, settings);
}

// Curved iris, warm eyelid and a pair of sculpted catchlights. Blinking folds
// the eye into the face, leaving the upper lash as a gently curved crease.
function eye(
  head,
  cheek,
  s,
  {
    color,
    rim,
    brow,
    x: offset = 0.187,
    y: cy = 1.119,
    width = 1,
    height = 1,
    pupil = 1,
    blush = true,
    lashes = false,
    tilt = 0,
  },
) {
  const cx = offset * s;
  const localX = (x) => (x - cx) / (0.081 * width);
  const lid = (x) => cy + 0.098 * height * Math.sqrt(clamp(1 - localX(x) ** 2)) + 0.003;
  const closed = (x) => cy - 0.014 + 0.023 * (1 - localX(x) ** 2);
  const arc = [
    [0, 0, 0.034],
    [0.031, 0.048, 0.033],
    [0.043, 0.057, 0.031],
    [0.047, 0.06, 0.029],
    [0.058, 0.071, 0.025],
    [0.062, 0.075, 0.022],
    [0.066, 0.079, 0.019],
    [0.068, 0.081, 0.018],
    [0.075, 0.092, 0.012],
    [0.078, 0.096, 0.009],
    [0.081, 0.099, 0.004],
    [0.085, 0.102, -0.006],
  ];
  expression(
    () => {
      // Only the iris responds to eye-color prompts. The pupil and sclera
      // retain their original colors on opposite sides of that band.
      const rows = arc.length - 1;
      patch(
        head,
        (v, p) => {
          const t = (cy - p.y) / (0.095 * height);
          const i = Math.round(v * rows);
          if (i <= 2) return C('#140c21').lerp(C('#19132d'), clamp(0.34 - t));
          if (i <= 4) return C(rim).lerp(C(color), clamp(t * 1.52 + 0.19));
          if (i <= 6) return C('#1c1328').lerp(C(color), clamp(t * 0.17));
          if (i <= 8) return C('#d09787').lerp(C('#fff8dc'), clamp(0.74 + t));
          return C(ink);
        },
        28,
        rows,
        (u, v) => {
          const i = Math.round(v * rows);
          const [rx, ry, h] = arc[i];
          const inside = Math.max(0, 1 - v * 1.35);
          const x = cx + width * (Math.sin(u * TAU) * rx * (i <= 2 ? pupil : 1) - 0.009 * s * inside);
          const y = cy + height * (Math.cos(u * TAU) * ry + 0.009 * inside);
          return V(x, y, cheek(x, y) + h);
        },
        (v) => (v * rows > 2 && v * rows < 6 ? iris.glass : finish.glass),
      );
      for (const [dx, dy, r] of [
        [-0.02, 0.033, 0.021],
        [0.015, 0.053, 0.008],
        [0.019, -0.039, 0.006],
      ]) {
        const x = cx + dx * width,
          y = cy + dy * height;
        puff(
          head,
          '#fffdf3',
          [x, y, cheek(x, y) + 0.033],
          [r, r * 1.04, r * 0.5],
          [-0.18, s * 0.47, 0],
          10,
          0,
          finish.glint,
        );
      }
    },
    (p) => {
      const y = closed(p.x) + 0.04 * (p.y - cy);
      return V(p.x, y, cheek(p.x, y) - 0.009);
    },
  );
  expression(
    () => {
      if (lashes) {
        for (const [x, y] of [
          [0.068, 0.053],
          [0.074, 0.033],
        ]) {
          horn(
            head,
            ink,
            line(5, (t) => {
              const xx = cx + s * width * (x + t * 0.035),
                yy = cy + height * (y + 0.022 * t * t);
              return [xx, yy, cheek(xx, yy) + 0.007, 0.011 * (1 - t)];
            }),
            7,
          );
        }
      }
      patch(head, ink, 20, 3, (u, v) => {
        const x = cx + 0.08 * width * (u * 2 - 1);
        const y = lid(x) + (v - 0.5) * (0.004 + 0.015 * Math.sin(Math.PI * u));
        return V(x, y, cheek(x, y) + 0.005);
      });
    },
    (p) => {
      const y = closed(p.x) + clamp((p.y - lid(p.x)) / 0.03 + 0.5) * 0.03 - 0.015;
      return V(p.x, y, cheek(p.x, y) + 0.006);
    },
  );
  if (brow)
    expression(
      () =>
        horn(
          head,
          brow,
          line(10, (t) => {
            const x = cx + s * width * (-0.057 + 0.113 * t),
              y = cy + 0.135 * height + 0.017 * Math.sin(t * Math.PI) - 0.005 * t + tilt * (t - 0.5);
            return [x, y, cheek(x, y) + 0.002, 0.015 * Math.pow(Math.sin(t * Math.PI), 0.55)];
          }),
          8,
        ),
      (p) => V(p.x, p.y - 0.012, cheek(p.x, p.y - 0.012) + p.z - cheek(p.x, p.y)),
    );

  if (!blush) return;
  // Cheek paint hugs the surface, with tiny cream freckles sitting on top.
  puff(
    head,
    ['#ee5b4a', '#ff9475'],
    [s * 0.304, 1.022, cheek(0.304, 1.022) - 0.006],
    [0.066, 0.031, 0.015],
    [0, s * 0.726, 0],
    16,
  );
  for (const [dx, dy] of [
    [-0.016, 0.006],
    [0.006, 0.009],
    [0.019, -0.003],
  ]) {
    const x = (0.304 + dx) * s,
      y = 1.022 + dy;
    puff(head, '#ffe4ad', [x, y, cheek(x, y) + 0.011], [0.006, 0.006, 0.005], [], 7);
  }
}
