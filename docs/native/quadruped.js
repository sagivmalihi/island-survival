// Four-legged animals. Each species gets the contract skeleton from a few numbers,
// sculpting parts driven by the same numbers, and gaits solved with two-bone IK so
// planted paws stay put. A species is a spec, a coat and a few unique parts: see
// ANIMALS.md, and species/wolf.js for the reference animal. Metres, +Y up, nose toward +Z,
// +X is the animal's left, feet on Y = 0.
import * as T from 'three';
import {
  V,
  C,
  tau,
  clamp,
  patch,
  puff,
  horn,
  expression,
  finish,
  main,
  accent,
  iris,
  sculpt,
  dye,
} from './skin.js';

export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => C(a).lerp(C(b), clamp(t));
const frac = (x) => x - Math.floor(x);
const X = V(1, 0, 0),
  Z = V(0, 0, 1);
const rx = (a) => new T.Quaternion().setFromAxisAngle(X, a);
const euler = ([x = 0, y = 0, z = 0] = []) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'));
// Angle of a downward-pointing (y, z) direction: 0 straight down, positive forward.
const down = (y, z) => Math.atan2(z, -y);

// Catmull-Rom through rows of numbers, sampled at a fractional row index.
export function spline(rows) {
  const n = rows.length - 1;
  return (t) => {
    const i = Math.min(n - 1, Math.max(0, Math.floor(t))),
      f = t - i;
    const a = rows[Math.max(0, i - 1)],
      b = rows[i],
      c = rows[i + 1],
      d = rows[Math.min(n, i + 2)];
    return b.map(
      (_, k) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * f +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f),
    );
  };
}
// Piecewise smooth interpolation through [x, ...values] rows sorted by x.
export function ease(rows) {
  return (x) => {
    let i = 0;
    while (i < rows.length - 2 && x > rows[i + 1][0]) i++;
    const a = rows[i],
      b = rows[i + 1];
    const t = smooth(a[0], b[0], x);
    return Array.from({ length: Math.max(a.length, b.length) - 1 }, (_, k) => {
      const v = a[k + 1] ?? 0;
      return v + ((b[k + 1] ?? 0) - v) * t;
    });
  };
}

// Two-bone IK in a vertical plane: the middle joint for a limb from h to a ([y, z]).
// bend +1 puts it in front of the line (knee), -1 behind it (elbow).
function middle(h, a, la, lb, bend) {
  const d = Math.hypot(a[0] - h[0], a[1] - h[1]);
  if (d > la + lb) throw new Error(`limb of ${la + lb} m cannot reach ${d.toFixed(3)} m`);
  const psi = down(a[0] - h[0], a[1] - h[1]) + bend * Math.acos((la * la + d * d - lb * lb) / (2 * la * d));
  return [h[0] - la * Math.cos(psi), h[1] + la * Math.sin(psi)];
}

// Two-bone skin weights along a chain of [joint, position] links. Each inner joint
// splits space with the plane bisecting the bones that meet there; weights cross
// over within ±radius of that plane. `end` gives the direction of the last bone.
export function chain(links, end, radii) {
  const planes = links.slice(1).map(([, p], i) => {
    const before = p.clone().sub(links[i][1]).normalize();
    const after = (links[i + 2]?.[1] ?? end).clone().sub(p).normalize();
    return { p, n: before.add(after).normalize(), r: radii[i] };
  });
  return (q) => {
    const d = planes.map(({ p, n }) => q.clone().sub(p).dot(n));
    for (let k = 0; k < planes.length; k++)
      if (Math.abs(d[k]) < planes[k].r)
        return [links[k][0], links[k + 1][0], smooth(-planes[k].r, planes[k].r, d[k])];
    const i = d.findIndex((x) => x < 0);
    return [links[i < 0 ? planes.length : i][0], 0, 0];
  };
}

// The skeleton. `k` holds bind positions as [y, z] in the symmetry plane:
//   hip (Root, the pelvis), chest (where the spine bends), neck (its base), head (Hood,
//   the back of the skull), tail and tip; ear [x, y, z] adds EarL/R; hind and fore legs
//   { x, hip|shoulder: [y, z], thigh|arm, shin|fore: lengths, hock|wrist: [y, z], toe: z
//   of the front of the paw on the ground }; sockets: withers [y, z] and saddle scale,
//   crown { top, bridge } ([y, z] of the skull top and the bridge of the nose), rump scale.
// All joints rest unrotated except the sockets, whose rest transform is their meaning.
// Optional: `joints` adds a species' own joints after the contract ones, each
// [name, parent, position]: position is a model-space [x, y, z] or a function (p, s) of
// the rig's world-position look-up p(name). A name ending in '*' makes a mirrored pair:
// '*' becomes L (x as given, s = 1) and R (x mirrored, s = -1), and a '*' in the parent's
// name takes the same side. `wings: true` makes WingL/R real joints: they can carry
// weights and are keyed in every clip (their rest stays the socket's).
export function rig(k) {
  const bones = [],
    world = [],
    j = {};
  function joint(name, parent, local, q, s = 1) {
    const b = new T.Bone();
    b.name = name;
    b.position.copy(local);
    if (q) b.quaternion.copy(q);
    b.scale.setScalar(s);
    b.updateMatrix();
    world.push(parent ? world[j[parent]].clone().multiply(b.matrix) : b.matrix.clone());
    if (parent) bones[j[parent]].add(b);
    j[name] = bones.length;
    bones.push(b);
    return bones.length - 1;
  }
  const p = (name) => V().setFromMatrixPosition(world[j[name]]);
  const yz = ([y, z], x = 0) => V(x, y, z);
  const at = (name, parent, pos) => joint(name, parent, pos.clone().sub(p(parent)));

  joint('Root', null, yz(k.hip));
  at('Chest', 'Root', yz(k.chest));
  at('Neck', 'Chest', yz(k.neck));
  at('Hood', 'Neck', yz(k.head));
  if (k.ear)
    for (const s of [1, -1]) at(s > 0 ? 'EarL' : 'EarR', 'Hood', V(s * k.ear[0], k.ear[1], k.ear[2]));
  at('Tail', 'Root', yz(k.tail));
  at('Tip', 'Tail', yz(k.tip));

  const legs = [];
  for (const fore of [true, false])
    for (const s of [1, -1]) {
      const g = fore ? k.fore : k.hind,
        side = s > 0 ? 'L' : 'R';
      const [la, lb] = fore ? [g.arm, g.fore] : [g.thigh, g.shin];
      const top = fore ? g.shoulder : g.hip,
        end = fore ? g.wrist : g.hock;
      const mid = middle(top, end, la, lb, fore ? -1 : 1);
      const names = (fore ? ['Arm', 'Fore', 'Paw'] : ['Thigh', 'Shin', 'Foot']).map((n) => n + side);
      const parent = fore ? 'Chest' : 'Root';
      at(names[0], parent, yz(top, s * g.x));
      at(names[1], names[0], yz(mid, s * g.x));
      at(names[2], names[1], yz(end, s * g.x));
      const [hip, knee, ankle] = names.map(p);
      legs.push({
        id: side + (fore ? 'F' : 'H'),
        s,
        fore,
        parent,
        names,
        la,
        lb,
        bend: fore ? -1 : 1,
        hip,
        knee,
        ankle,
        o: hip.clone().sub(p(parent)),
        toe: V(s * g.x, 0, g.toe),
        psiK: down(knee.y - hip.y, knee.z - hip.z),
        psiS: down(ankle.y - knee.y, ankle.z - knee.z),
        weight: chain(
          [
            [j[parent], hip.clone().add(V(0, 0.1, 0))],
            [j[names[0]], hip],
            [j[names[1]], knee],
            [j[names[2]], ankle],
          ],
          V(s * g.x, 0.02, g.toe - 0.03),
          g.blend ?? [fore ? 0.08 : 0.1, 0.035, 0.022],
        ),
      });
    }

  // Sockets, in the old biped's joint spaces (see ANIMALS-CONTRACT.md).
  const head = k.crown,
    cs = (head.bridge[1] - head.top[1]) / 0.37;
  const crownY = 0.65 * (head.top[0] - 0.576 * cs) + 0.35 * (head.bridge[0] - 0.32 * cs);
  joint('Crown', 'Hood', V(0, crownY, head.top[1]).sub(p('Hood')), null, cs);
  const saddle = yz(k.withers).sub(V(0, 0.253, 0.208).multiplyScalar(k.saddle));
  joint('Saddle', 'Chest', saddle.sub(p('Chest')), rx(Math.PI / 2), k.saddle);
  joint('WingL', 'Saddle', V(0.15, 0.129, -0.165));
  joint('WingR', 'Saddle', V(-0.15, 0.129, -0.165));
  const rump = yz(k.tail).sub(V(0, -0.018, -0.173).multiplyScalar(k.rump));
  joint('Rump', 'Root', rump.sub(p('Root')), null, k.rump);

  // The species' own joints, placed in model space under any parent (also a rotated,
  // scaled socket such as WingL), resting unrotated in their parent's frame.
  for (const [name, parent, where] of k.joints ?? [])
    for (const s of name.endsWith('*') ? [1, -1] : [1]) {
      const side = name.endsWith('*') ? (s > 0 ? 'L' : 'R') : '';
      const n = name.replace('*', side),
        up = parent.replace('*', side);
      if (j[up] === undefined) throw new Error(`joint ${n}: no parent ${up} (list parents first)`);
      if (j[n] !== undefined) throw new Error(`joint ${n} exists already`);
      const at = typeof where === 'function' ? V(...where(p, s)) : V(s * where[0], where[1], where[2]);
      joint(n, up, at.applyMatrix4(world[j[up]].clone().invert()));
    }

  const spine = chain(
    [
      [j.Root, p('Root').add(V(0, 0, -0.2))],
      [j.Root, p('Root')],
      [j.Chest, p('Chest')],
      [j.Neck, p('Neck')],
      [j.Hood, p('Hood')],
    ],
    p('Hood').add(V(0, -0.02, 0.2)),
    [0.001, ...(k.blend ?? [0.13, 0.08, 0.05])],
  );
  const tail = chain(
    [
      [j.Tail, p('Tail')],
      [j.Tip, p('Tip')],
    ],
    p('Tip').multiplyScalar(2).sub(p('Tail')),
    [0.07],
  );
  const ear = (s) => {
    const e = s > 0 ? 'EarL' : 'EarR';
    if (!k.ear) return () => [j.Hood, 0, 0];
    return chain(
      [
        [j.Hood, p(e).add(V(0, -0.05, 0))],
        [j[e], p(e)],
      ],
      p(e).add(V(0, 0.1, 0)),
      [0.012],
    );
  };
  // The trunk's skin: the spine's weights, with the skin over each shoulder and haunch
  // shared with that leg's upper bone (up to k.flesh, default 0.6), so the muscle mass
  // moves with the leg and the leg never shows where it enters the body. Bind the torso
  // loft to r.flesh and the legs to their own weights.
  const flesh = (q) => {
    const [a, b, t] = spine(q);
    let f = 0,
      leg = null;
    for (const l of legs) {
      const d = q.clone().sub(l.hip);
      const g =
        (k.flesh ?? 0.6) *
        smooth(0, 0.07, l.s * q.x) *
        smooth(-0.03, -0.16, d.y) *
        Math.exp(-((d.z / (l.fore ? 0.13 : 0.16)) ** 2));
      if (g > f) [f, leg] = [g, l];
    }
    if (!leg) return [a, b, t];
    const w = new Map();
    const put = (i, x) => w.set(i, (w.get(i) ?? 0) + x);
    put(a, (1 - t) * (1 - f));
    put(b, t * (1 - f));
    put(j[leg.names[0]], f);
    const [[i1, w1], [i2, w2] = [0, 0]] = [...w].sort((x, y) => y[1] - x[1]);
    return [i1, i2, w2 / (w1 + w2)];
  };
  return {
    k,
    bones,
    j,
    p,
    legs,
    spine,
    flesh,
    tail,
    ear,
    sockets: k.wings ? ['Crown', 'Saddle', 'Rump'] : ['Crown', 'Saddle', 'WingL', 'WingR', 'Rump'],
  };
}

// ---------------------------------------------------------------- sculpting parts

// A lofted body along a centre line in the symmetry plane. Knot rows are
// [y, z, halfWidth, top, bottom, edge, square?]: the section centre, its half-width,
// its reach above and below the centre line, and the angle from the top (radians) where
// the coat (`tiles[0]`, main) meets the pale underside (`tiles[1]`, accent). coat(p,
// { a, theta, pale }) colours it; a is the fractional knot index, theta 0 on top, ±PI
// underneath. `back` runs the line backward (a tail hanging from the rump: its top faces
// back); `upright` (0..1) keeps sections closer to vertical where the line bends up (a
// neck). `swell` adds muscle masses to the sides: [{ at: [y, z], size: [y, z], out,
// down }] pushes the flanks out by `out` metres (and the underside down by `down`) under a
// soft bump centred at `at`, so a haunch or a shoulder is part of the same surface: no
// seam, no ring, the same colour and shading. U runs around the body and v along it, so
// the shader's fur strands lie along the body; the pale underside is its own patch,
// sharing its edge with the coat.
export function loft(
  bind,
  knots,
  coat,
  {
    per = 6,
    around = 32,
    square = 2.2,
    keel = 0,
    back = false,
    upright = 0,
    swell = [],
    tiles = [main.fur, accent.fur],
  } = {},
) {
  const at = spline(knots),
    n = knots.length - 1;
  const mean = knots.reduce((sum, row) => sum + row[5], 0) / knots.length;
  const edge = (a) => Math.min(Math.PI - 1e-4, Math.max(1e-4, at(a)[5]));
  function section(a, theta) {
    a = Math.min(n, Math.max(0, a));
    const [y, z, w, top, bottom, , sq = square] = at(a);
    const [y1, z1] = at(Math.max(0, a - 0.01)),
      [y2, z2] = at(Math.min(n, a + 0.01));
    const t = V(0, y2 - y1, z2 - z1).normalize();
    if (back) t.negate();
    t.lerp(Z, upright).normalize();
    const s = Math.sin(theta),
      c = Math.cos(theta),
      e = 2 / sq;
    const narrow = 1 - keel * Math.max(0, -c) ** 2;
    const p = V(
      (back ? -1 : 1) * Math.max(0, w) * Math.sign(s) * Math.abs(s) ** e * narrow,
      y,
      z,
    ).addScaledVector(V(0, t.z, -t.y), Math.max(0, c > 0 ? top : bottom) * Math.sign(c) * Math.abs(c) ** e);
    for (const m of swell) {
      const g = Math.exp(-(((p.y - m.at[0]) / m.size[0]) ** 2) - ((p.z - m.at[1]) / m.size[1]) ** 2);
      p.x += Math.sign(p.x) * (m.out ?? 0) * g * Math.abs(s);
      p.y -= (m.down ?? 0) * g * Math.abs(s) * Math.max(0, -c);
    }
    return p;
  }
  const bands =
    tiles[0] === tiles[1]
      ? [[() => -Math.PI, () => Math.PI, around, tiles[0]]]
      : [
          [(a) => -edge(a), edge, Math.max(2, Math.round((around * mean) / Math.PI)), tiles[0]],
          [edge, (a) => tau - edge(a), around - Math.max(2, Math.round((around * mean) / Math.PI)), tiles[1]],
        ];
  for (const [from, to, columns, tile] of bands) {
    const angle = (u, a) => from(a) + (to(a) - from(a)) * u;
    patch(
      bind,
      (v, p, u) => {
        const t = angle(u, v * n);
        return coat(p, { a: v * n, theta: Math.atan2(Math.sin(t), Math.cos(t)), pale: tile === tiles[1] });
      },
      columns,
      n * per,
      (u, v) => section(v * n, angle(u, v * n)),
      tile,
      true,
    );
  }
  return { section, n };
}

// A point on a lofted surface with its outward normal and the direction along the body:
// on(body)(a, theta, h) -> { p, n, along }. Fur and other parts are placed with it.
export function on(body) {
  const S = body.section,
    e = 1e-3;
  return (a, theta, h = 0) => {
    const along = S(a + e, theta).sub(S(a - e, theta));
    const n = along
      .clone()
      .cross(S(a, theta + e).sub(S(a, theta - e)))
      .normalize();
    if (n.dot(S(a, theta).sub(S(a, theta + Math.PI))) < 0) n.negate();
    return { p: S(a, theta).addScaledVector(n, h), n, along: along.normalize() };
  };
}

// Local coordinates on a lofted surface near (a, theta): x forward along the body, y up,
// h out along the surface normal, all in metres. The frame is turned about the normal so
// that y points as near world up as the surface allows (an eye on the sloping front of a
// face keeps its lid on top); pass upright: false for the raw (along, around) frame.
// Eyes and marks are set with it.
export function decal(body, a0, theta0, { upright = true } = {}) {
  const S = body.section,
    e = 1e-3;
  const da = S(a0 + e, theta0).distanceTo(S(a0 - e, theta0)) / (2 * e);
  const dt = S(a0, theta0 + e).distanceTo(S(a0, theta0 - e)) / (2 * e);
  const side = Math.sign(theta0) || 1;
  let roll = 0;
  if (upright) {
    const X = S(a0 + e, theta0)
      .sub(S(a0 - e, theta0))
      .normalize();
    const Y = S(a0, theta0 - side * e)
      .sub(S(a0, theta0 + side * e))
      .normalize();
    const up = V(0, 1, 0);
    roll = Math.atan2(-up.dot(X), up.dot(Y));
  }
  const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
  // x runs forward and y up on both sides, so the frame is mirrored on the -X side and a
  // patch drawn through it must reverse its winding (at.flip) to face outward.
  const at = (x0, y0, h = 0) => {
    const x = x0 * cr - y0 * sr,
      y = x0 * sr + y0 * cr;
    const a = a0 + x / da,
      t = theta0 - (side * y) / dt;
    const p = S(a, t);
    const n = S(a + e, t)
      .sub(S(a - e, t))
      .cross(S(a, t + e).sub(S(a, t - e)))
      .normalize();
    return p.addScaledVector(n, h);
  };
  at.flip = side < 0;
  return at;
}

// A big glossy eye set into a lofted head, drawn like the cast's (face.js): round pupil
// (or a slit), an iris that runs from `rim` at the top to `color` with a lighter crescent
// at the bottom, a dark ring, a thin white, a dark lash line that thickens toward the
// outer corner and ends in a flick, two catchlights and a small brow. `at` is a decal
// centred on the eye; r is half the eye's height (about 15% of the head's height at the
// eye line, so the eye is 30% of it), wide its width over its height. Blink (morph 0)
// folds it all onto a closed lash line. Bind it to the head joint only.
export function eye(
  bind,
  at,
  {
    r = 0.035,
    wide = 0.92,
    color,
    rim = '#3a1d10',
    ring = '#1c1328',
    pupil = 0.4,
    slit = 1,
    white = '#fff8dc',
    lash = '#1d1730',
    flick = 1,
    brow = null,
    tilt = 0.08,
    bulge = 0.45,
  },
) {
  const rx = r * wide;
  const lift = (x) => tilt * r * (-x / rx);
  // The closed lid: a gentle downward curve a little below the centre.
  const shut = (x) => -0.18 * r * (1 - (x / rx) ** 2) - 0.08 * r + lift(x);
  const queue = [];
  const closer = () => {
    let i = 0;
    return () => queue[i++];
  };
  // Rings from the centre (in r): pupil, iris to 0.72, dark ring, white, lid.
  const I = 0.72;
  const rows = [0, 0.18, pupil * 0.75, pupil, pupil + 0.08, 0.55, 0.65, I, I + 0.05, 0.86, 0.95, 1];
  const ny = rows.length - 1;
  const ellipse = (u) => {
    const a = u * tau;
    return [rx * Math.cos(a), r * Math.sin(a)];
  };
  function cap(u, v) {
    const rho = rows[Math.round(v * ny)],
      a = u * tau;
    let x = r * Math.cos(a) * Math.min(rho, I),
      y = r * Math.sin(a) * Math.min(rho, I);
    if (rho < pupil + 0.01) x *= slit + (1 - slit) * (rho / pupil) ** 4;
    if (rho > I) {
      const [ex, ey] = ellipse(u),
        f = (rho - I) / (1 - I);
      x += (ex - x) * f;
      y += (ey - y) * f;
    }
    y += lift(x);
    const h = bulge * r * Math.max(0, 1 - (x / rx) ** 2 - ((y - lift(x)) / r) ** 2) + 0.0006;
    queue.push(at(x * 0.95, shut(x * 0.95), -0.004));
    return at(x, y, h);
  }
  const top = C(rim),
    mid = C(color),
    light = C(color).lerp(C('#fffbe8'), 0.5);
  expression(
    () =>
      patch(
        bind,
        (v, p, u, tile) => {
          const rho = rows[Math.round(v * ny)],
            below = -Math.sin(u * tau);
          if (tile === iris.glass) {
            const t = (rho - pupil) / (I - pupil);
            return top
              .clone()
              .lerp(mid, clamp(0.5 + 0.75 * below * Math.min(1, rho / I) + 0.2 * t))
              .lerp(light, 0.8 * smooth(0.1, 0.75, below) * smooth(0.15, 0.55, t) * smooth(1.05, 0.7, t))
              .lerp(C(ring), smooth(0.7, 1, t) * 0.8);
          }
          if (rho <= pupil) return C('#0b0910');
          if (rho <= I + 0.05) return C(ring);
          if (rho < 0.97) return C('#b9c2e0').lerp(C(white), clamp(0.75 + below));
          return C(lash);
        },
        24,
        ny,
        cap,
        (v) => {
          const i = v * ny;
          return i > 3 && i < 7 ? iris.glass : finish.glass;
        },
        at.flip,
      ),
    closer(),
  );
  // The lid: a dark line all round, thick along the top and toward the outer corner
  // (x < 0, the back of the head), sinking into the fur at its outer edge.
  const thick = (u) => {
    const a = u * tau,
      above = Math.max(0, Math.sin(a));
    return 0.08 + above * (0.17 + 0.17 * smooth(0.3, -0.9, Math.cos(a)));
  };
  queue.length = 0;
  expression(
    () =>
      patch(
        bind,
        lash,
        48,
        2,
        (u, v) => {
          const k = 1 + v * thick(u);
          const [ex, ey] = ellipse(u);
          const x = ex * k,
            y = ey * k + lift(ex * k);
          const above = Math.sin(u * tau) > 0 ? 1 : -1;
          queue.push(at(x * 0.97, shut(x * 0.97) + above * (k - 1) * 0.3 * r, 0.0014));
          return at(x, y, 0.0024 - v * 0.0012);
        },
        finish.plain,
        at.flip,
      ),
    closer(),
  );
  // The flick: a short tapered lash past the outer corner, curling up and back.
  if (flick) {
    queue.length = 0;
    const path = Array.from({ length: 6 }, (_, i) => {
      const t = i / 5;
      const x = -rx * (0.92 + 0.38 * t * flick),
        y = r * (0.12 + 0.36 * t * t * flick) + lift(-rx);
      const p = at(x, y, 0.002);
      queue.push(at(x * 0.97, shut(-rx) + 0.15 * r * t, 0.002));
      return [...p.toArray(), r * 0.09 * (1 - t) + 0.0008, r * 0.03 * (1 - t) + 0.0005];
    });
    const shift = queue.slice();
    queue.length = 0;
    // Every ring of a horn shares its centre's closed position, shifted the same way.
    expression(
      () => horn(bind, lash, path, 5, finish.plain),
      (p) => {
        let best = 0;
        for (let i = 1; i < path.length; i++)
          if (p.distanceToSquared(V(...path[i])) < p.distanceToSquared(V(...path[best]))) best = i;
        return p.clone().add(shift[best].clone().sub(V(...path[best])));
      },
    );
  }
  for (const [dx, dy, size] of [
    [0.28, 0.32, 0.3],
    [-0.34, -0.36, 0.13],
  ]) {
    const x = dx * rx,
      y = dy * r + lift(dx * rx);
    const c = at(x, y, bulge * r * Math.max(0, 1 - dx ** 2 - dy ** 2) + 0.0014);
    const hide = at(x * 0.9, shut(x * 0.9), -0.008).sub(c);
    expression(
      () =>
        puff(
          bind,
          '#fffaf0',
          c.toArray(),
          [size * r, size * r * 1.05, size * r * 0.22],
          [],
          10,
          0,
          finish.glint,
        ),
      (p) => p.clone().add(hide),
    );
  }
  // A small soft brow over the inner half of the eye.
  if (brow)
    horn(
      bind,
      brow,
      Array.from({ length: 6 }, (_, i) => {
        const t = i / 5;
        const x = rx * (0.6 - 0.8 * t),
          y = r * (1.55 + 0.08 * Math.sin(Math.PI * t)) + lift(x);
        return [
          ...at(x, y, 0.002).toArray(),
          r * 0.03,
          r * 0.075 * Math.sin(Math.PI * (0.1 + 0.8 * t)) + 0.001,
        ];
      }),
      6,
      finish.fur,
    );
}

// A shiny nose leather with a highlight. color is one colour or a dark-to-light list;
// it keeps a fixed colour (region 0) like the old cast's noses.
export function nose(bind, [x, y, z], size, color = '#201c1c', tile = finish.glass) {
  puff(
    bind,
    Array.isArray(color) ? color : [color, '#3a3433'],
    [x, y, z],
    [size * 1.15, size * 0.78, size * 0.8],
    [-0.25, 0, 0],
    14,
    0.25,
    tile,
  );
  puff(
    bind,
    '#f4ecea',
    [x - size * 0.35, y + size * 0.42, z + size * 0.45],
    [size * 0.25, size * 0.12, size * 0.12],
    [],
    7,
    0,
    finish.glint,
  );
}

// A band painted onto a lofted surface between knot params a0 and a1, centred on the
// angle theta(a) and w metres wide. Lips, masks and stripes.
export function stripe(bind, body, [a0, a1], theta, w, paint, tile = finish.plain, h = 0.0012) {
  const S = body.section,
    e = 1e-3;
  patch(
    bind,
    paint,
    24,
    2,
    (u, v) => {
      const a = a0 + (a1 - a0) * u,
        t = theta(a);
      const dt = S(a, t + e).distanceTo(S(a, t - e)) / (2 * e);
      const width = typeof w === 'function' ? w(u) : w;
      const q = t + ((v - 0.5) * width) / dt;
      const n = S(a + e, q)
        .sub(S(a - e, q))
        .cross(S(a, q + e).sub(S(a, q - e)))
        .normalize();
      return S(a, q).addScaledVector(n, h);
    },
    tile,
  );
}

// The mouth on a lofted head, side s: a lip line from the nose end (a1) back to the
// corner (a0) along theta(a), turning up at the corner into a small smile. `up` is how
// far the corner climbs (radians of the section), w the line's width in metres.
export function smile(bind, body, s, [a0, a1], theta, { up = 0.35, w = 0.005, color = '#24182a' } = {}) {
  const hook = (a) => up * smooth(a0 + 0.35 * (a1 - a0), a0, a) ** 1.6;
  stripe(
    bind,
    body,
    [a0, a1],
    (a) => s * (theta(a) - hook(a)),
    (u) => w * (0.7 + 0.5 * Math.sin(Math.PI * u)),
    color,
  );
}

// Fur as shape. A lock is a soft, flame-shaped clump of fur: broad and flat at the root,
// with full sides and a soft point. It grows from `root` (sunk into the skin) toward
// `tip`, lying on the skin like a roof tile (arched off it by `lift` of its length), so
// rows of locks overlap and fair into the surface; put the tip a little off the skin to
// break the outline. `normal` is the skin's
// outward direction at the root. Its weights are the skin's at the root, so the whole
// lock moves with the skin it grows from (bind: a joint index or a weight function such
// as r.flesh, r.tail, leg.weight). paint(v, p) colours it from root (v 0) to tip (v 1);
// use the coat's tile (main.fur, accent.fur, trim.fur) so the studio's recolouring and
// patterns reach it. About 2 x n x (k + 1) triangles.
export function lock(
  bind,
  paint,
  root,
  tip,
  normal,
  { width = 0.08, thick = 0.32, lift = 0.08, bend = null, tile = main.fur, n = 6, k = 5, sink = 0.01 } = {},
) {
  const N = V(...normal).normalize();
  const a = V(...root).addScaledVector(N, -sink),
    b = V(...tip);
  const c = a
    .clone()
    .add(b)
    .multiplyScalar(0.5)
    .addScaledVector(N, lift * a.distanceTo(b));
  if (bend) c.add(V(...bend));
  const w = typeof bind === 'function' ? bind(V(...root)) : [bind, 0, 0];
  const at = (t) =>
    a
      .clone()
      .multiplyScalar((1 - t) ** 2)
      .addScaledVector(c, 2 * t * (1 - t))
      .addScaledVector(b, t * t);
  // A closed root buried under the skin, then the flame. The root steps back along the
  // lock, not along the normal, so the blade keeps lying flat on the skin.
  const knots = [[...at(0).addScaledVector(c.clone().sub(a).normalize(), -0.008).toArray(), 0.0005, 0.0005]];
  for (let i = 0; i <= k; i++) {
    const t = i / k;
    const half = (width / 2) * (1 - t) ** 0.75 * (1 + 0.8 * t);
    knots.push([...at(t).toArray(), Math.max(0.0006, half * thick), Math.max(0.0008, half)]);
  }
  horn(
    () => w,
    (v, p, u, tile) => dye(paint, Math.max(0, (v * (k + 1) - 1) / k), p, u, tile),
    knots,
    n,
    tile,
    N.toArray(),
  );
}

// A row of locks: place(s, i) for s in [0, 1] returns { root, tip, normal, width?, lift?,
// bend? } (arrays or Vector3s). Cheek ruffs, a chest ruff, elbow and haunch feathering,
// tail tufts, a mane. Few and broad reads as fur; many and thin reads as thorns.
export function ruff(bind, paint, count, place, options = {}) {
  const arr = (x) => (Array.isArray(x) ? x : x.toArray());
  for (let i = 0; i < count; i++) {
    const s = count > 1 ? i / (count - 1) : 0.5;
    const q = place(s, i);
    lock(bind, paint, arr(q.root), arr(q.tip), arr(q.normal), {
      ...options,
      ...(q.width ? { width: q.width } : {}),
      ...(q.lift !== undefined ? { lift: q.lift } : {}),
      ...(q.bend ? { bend: arr(q.bend) } : {}),
    });
  }
}

// An ear on joint `bind` from `base` ([x, y, z], left side; mirrored by s). `shape`
// is 'pointed', 'round' or 'long'. lean [out, back] tilts it in radians.
export function ear(
  bind,
  s,
  base,
  {
    height,
    width,
    depth = width * 0.3,
    lean = [0.2, 0.15],
    shape = 'pointed',
    coat,
    lining,
    tiles = [main.fur, accent.fur],
  },
) {
  const profile = {
    pointed: (v) => (1 - v) ** 0.85 * (1 + 0.25 * Math.sin(Math.PI * v)),
    round: (v) => Math.sqrt(Math.max(0, 1 - v ** 2.2)),
    long: (v) => Math.sqrt(Math.max(0, 1 - v ** 3)) * (1 - 0.25 * v),
  }[shape];
  const q = new T.Quaternion().setFromEuler(new T.Euler(-lean[1], 0, -s * lean[0]));
  const o = V(s * base[0], base[1], base[2]);
  const point = (x, y, z) => V(x, y, z).applyQuaternion(q).add(o);
  const knots = (k, f, push) =>
    Array.from({ length: 13 }, (_, i) => {
      const v = (i / 12) * k;
      const w = width * profile(v / k) * (i === 12 ? 0 : 1);
      return [
        ...point(0, -0.02 + height * v, push).toArray(),
        w * f,
        Math.max(0.002, depth * profile(v / k)) * f,
      ];
    });
  horn(bind, coat, knots(1, 1, 0), 14, tiles[0], [1, 0, 0]);
  if (lining) horn(bind, lining, knots(0.74, 0.6, depth * 0.55), 12, tiles[1], [1, 0, 0]);
}

// A leg as one tube from inside the body through hip, knee and hock (or shoulder, elbow
// and wrist) to the paw. Profile rows are [t, halfWidth, halfDepth, forwardShift, inward]
// with t along the chain: 0 inside the body, 1 hip, 2 knee or elbow, 3 hock or wrist,
// 4 paw. `inward` moves the centre toward the spine (keep the top inside the body).
// coat(p, { t, u, pale }) colours it (u runs around the leg); rows past `sock` use
// tiles[1]. To fade a sock in, darken the coat toward the sock colour over the rows
// just above `sock`, raggedly with u, so the tile change sits under a soft edge.
export function leg(
  leg,
  coat,
  profile,
  { sock = 3.3, tiles = [main.fur, accent.fur], n = 12, pawTop = 0.035, top = 0.07 } = {},
) {
  const up = leg.hip.clone().sub(leg.knee).normalize();
  const pts = [
    leg.hip.clone().addScaledVector(up, top),
    leg.hip,
    leg.knee,
    leg.ankle,
    V(leg.toe.x, pawTop, leg.toe.z - 0.045),
  ];
  const path = spline(pts.map((p) => p.toArray()));
  const shape = ease(profile);
  const knots = Array.from({ length: 33 }, (_, i) => {
    const t = i / 8;
    const p = V(...path(t)),
      a = V(...path(Math.max(0, t - 0.02))),
      b = V(...path(Math.min(4, t + 0.02)));
    const d = b.sub(a).normalize();
    const [w, h, shift, inward = 0] = shape(t);
    // Round the closed top end inside the body.
    const cap = Math.sqrt(Math.sin((Math.PI / 2) * Math.min(1, t / 0.6)));
    return [
      ...p
        .addScaledVector(V(0, d.z, -d.y), shift)
        .add(V(-leg.s * inward, 0, 0))
        .toArray(),
      w * cap,
      h * cap,
    ];
  });
  horn(
    leg.weight,
    (v, p, u, tile) => coat(p, { t: v * 4, u, pale: tile === tiles[1] }),
    knots,
    n,
    (v) => (v * 4 > sock ? tiles[1] : tiles[0]),
  );
}

// A paw on the ground: a soft oval, four toes, claws, and dark pads underneath. The paw
// takes `tile` (the sock's region); pads and claws keep fixed colours (region 0).
export function paw(
  leg,
  {
    len = 0.075,
    wide = 0.055,
    high = 0.04,
    color,
    claw = '#4a403b',
    pad = '#352c2a',
    tile = accent.fur,
    hard = finish.plain,
  },
) {
  const { x } = leg.toe,
    z = leg.toe.z - len * 0.5;
  const w = leg.weight;
  puff(w, color, [x, high * 0.5, z], [wide * 0.5, high * 0.5, len * 0.5], [], 12, -0.25, tile);
  puff(w, pad, [x, 0.006, z - len * 0.12], [wide * 0.28, 0.006, len * 0.2], [], 7, 0, hard);
  for (let i = 0; i < 4; i++) {
    const across = (i - 1.5) * 0.27 * wide,
      back = Math.abs(i - 1.5) > 1 ? 0.18 * len : 0;
    const tz = z + len * 0.3 - back;
    puff(
      w,
      color,
      [x + across, high * 0.36, tz + len * 0.05],
      [wide * 0.165, high * 0.4, len * 0.25],
      [],
      8,
      0,
      tile,
    );
    puff(w, pad, [x + across, 0.004, tz + len * 0.03], [wide * 0.1, 0.004, len * 0.09], [], 5, 0, hard);
    puff(
      w,
      claw,
      [x + across * 1.05, high * 0.16, tz + len * 0.18],
      [wide * 0.05, high * 0.1, len * 0.07],
      [0.5, 0, 0],
      5,
      0,
      hard,
    );
  }
}

// A tail from the Tail joint out past Tip, lofted along `path` ([y, z] points in the
// symmetry plane, base first; it hangs back, so its pale side faces down). Kinds:
// 'brush' (bushy, widest past the middle: wolf, fox), 'whip' (long and thin: cat),
// 'paddle' (tall and flat: axolotl), 'stub' (short and round: panda, capybara). A
// bunny's pompom is a puff (skin.js) bound to r.tail instead. coat as for loft, with
// a running 0 to 9 from base to tip (0 to 5 for a stub).
const tails = {
  brush: [0, 0.72, 0.88, 0.97, 1, 0.97, 0.88, 0.7, 0.42, 0],
  whip: [0, 0.75, 0.68, 0.6, 0.55, 0.5, 0.46, 0.42, 0.3, 0],
  paddle: [0, 0.6, 0.85, 1, 1, 0.95, 0.85, 0.65, 0.35, 0],
  stub: [0, 0.8, 1, 0.95, 0.7, 0],
};
export function tail(
  r,
  kind,
  coat,
  { path, radius, flat = kind === 'paddle' ? 0.3 : 1, edge = 1.9, around = 22, per = 4, tiles },
) {
  const shape = tails[kind],
    line = spline(path);
  const knots = shape.map((f, i) => {
    const [y, z] = line((i / (shape.length - 1)) * (path.length - 1));
    return [y, z, radius * f * flat, radius * f, radius * f, edge];
  });
  return loft(r.tail, knots, coat, { per, around, back: true, tiles });
}

// ---------------------------------------------------------------- motion

// Pose the rig: the local rotation of every animated joint plus the IK legs.
// A frame is { root: [dx, dy, dz], rot: { Joint: [x, y, z] (YXZ Euler) }, legs: { LF:
// { W, Q } } } where W is the wrist or hock target in model space and Q the paw's
// rotation in model space; or { rel: [dy, dz], fold } to place it from its bind position
// in the parent's frame (body-relative poses: Leap, Swim). A rotation may also be a
// THREE.Quaternion (the joint's local rotation).
function solve(r, frame) {
  const out = new Map();
  const root = r.p('Root').add(V(...(frame.root ?? [0, 0, 0])));
  for (const b of r.bones)
    if (!r.sockets.includes(b.name)) {
      const v = frame.rot?.[b.name];
      out.set(b.name, v?.isQuaternion ? v.clone() : euler(v));
    }
  const qRoot = out.get('Root'),
    qChest = qRoot.clone().multiply(out.get('Chest'));
  const mRoot = new T.Matrix4().compose(root, qRoot, V(1, 1, 1));
  const mChest = mRoot
    .clone()
    .multiply(new T.Matrix4().compose(r.p('Chest').sub(r.p('Root')), out.get('Chest'), V(1, 1, 1)));
  const stretch = {},
    planted = {};
  for (const leg of r.legs) {
    const fore = leg.fore,
      m = fore ? mChest : mRoot,
      q = fore ? qChest : qRoot;
    const goal = frame.legs?.[leg.id] ?? { W: leg.ankle, Q: new T.Quaternion() };
    let W = goal.W,
      Q = goal.Q;
    planted[leg.id] = !!goal.planted;
    if (!W) {
      const [dy, dz] = goal.rel;
      const pivot = leg.toe.clone().sub(r.p(leg.parent));
      const turn = rx(goal.fold ?? 0);
      const local = leg.ankle
        .clone()
        .sub(r.p(leg.parent))
        .sub(pivot)
        .applyQuaternion(turn)
        .add(pivot)
        .add(V(0, dy, dz));
      W = local.applyMatrix4(m);
      Q = q.clone().multiply(turn);
    }
    const d = W.clone().applyMatrix4(m.clone().invert()).sub(leg.o);
    const g = Math.atan2(d.x, -d.y);
    d.applyAxisAngle(Z, -g);
    const raw = Math.hypot(d.y, d.z);
    stretch[leg.id] = raw / (leg.la + leg.lb);
    const D = Math.min(leg.la + leg.lb - 1e-4, Math.max(Math.abs(leg.la - leg.lb) + 1e-4, raw));
    const psiT = down(d.y, d.z);
    const cos = (leg.la ** 2 + D ** 2 - leg.lb ** 2) / (2 * leg.la * D);
    const psiK = psiT + leg.bend * Math.acos(Math.min(1, Math.max(-1, cos)));
    const ky = -leg.la * Math.cos(psiK),
      kz = leg.la * Math.sin(psiK);
    const ty = (d.y * D) / raw,
      tz = (d.z * D) / raw;
    const psiS = down(ty - ky, tz - kz);
    const a = leg.psiK - psiK,
      b = leg.psiS - psiS - a;
    const qa = new T.Quaternion().setFromAxisAngle(Z, g).multiply(rx(a)),
      qb = rx(b);
    out.set(leg.names[0], qa);
    out.set(leg.names[1], qb);
    out.set(
      leg.names[2],
      q
        .clone()
        .multiply(qa)
        .multiply(qb)
        .invert()
        .multiply(Q ?? new T.Quaternion()),
    );
  }
  return { root, out, stretch, planted };
}

// Bake a clip from frame(t) with t in [0, 1]. Loops repeat the first key at the end
// so they close exactly. Every animated joint gets a rotation track.
function bake(r, name, duration, keys, loop, frame) {
  const times = Array.from({ length: keys }, (_, i) => (duration * i) / (keys - 1));
  const poses = times.map((_, i) => solve(r, frame(i / (keys - 1))));
  if (loop) poses[keys - 1] = poses[0];
  const animated = r.bones.filter((b) => !r.sockets.includes(b.name)).map((b) => b.name);
  const tracks = [
    new T.VectorKeyframeTrack(
      'Root.position',
      times,
      poses.flatMap((p) => p.root.toArray()),
    ),
  ];
  for (const n of animated) {
    let prev = null;
    const values = poses.flatMap((p) => {
      const q = p.out.get(n).clone();
      if (prev && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      prev = q;
      return q.toArray();
    });
    tracks.push(new T.QuaternionKeyframeTrack(n + '.quaternion', times, values));
  }
  const clip = new T.AnimationClip(name, duration, tracks);
  // Reach report for authors: the most a leg is asked to stretch (over 1 cannot be met,
  // so the paw lags and slides) and at which normalised time.
  clip.reach = r.legs.map(({ id }) => {
    const all = poses.map((p) => p.stretch[id]);
    const most = Math.max(...all);
    return `${id} ${most.toFixed(2)}@${(all.indexOf(most) / (keys - 1)).toFixed(2)}`;
  });
  clip.stretch = Math.max(...poses.flatMap((p) => Object.values(p.stretch)));
  // The same while the paw is on the ground (keep it at most 0.97: a straight leg pops).
  clip.ground = Math.max(
    0,
    ...poses.flatMap((p) => r.legs.filter((l) => p.planted[l.id]).map((l) => p.stretch[l.id])),
  );
  return clip;
}

const wave = (t, k = 1, phase = 0) => Math.sin(tau * (k * t + phase));

// A looping gait at `speed` m/s. Legs plant at their phase, the ground carries the
// paw back for `duty` of the cycle, the paw rolls over its toes, then swings forward on
// a Hermite arc that leaves and meets the ground at ground speed: nothing slides.
// legs: { LF: { phase, duty, reach, lift, fold: [toeOff, swing, reachBack] } }.
// Distance covered while easing from speed 1 to 0 over x in [0, 1]: its slope is (1 - x)^2.
const glide = (x) => {
  x = Math.min(1, Math.max(0, x));
  return x - x * x + x ** 3 / 3;
};

function stepper(r, cycle, speed, legs) {
  const ground = speed * cycle;
  return (t) => {
    const out = {};
    for (const leg of r.legs) {
      const g = legs[leg.id];
      const d = g.duty,
        S = ground * d;
      const lam = frac(t - g.phase);
      const off = leg.ankle.clone().sub(leg.toe);
      const stance = (l) => {
        const c = leg.toe.clone().add(V(0, 0, g.reach + S / 2 - ground * l));
        const th = g.fold[0] * smooth(d * (1 - (g.roll ?? 0.25)), d, l);
        return { W: c.add(off.clone().applyQuaternion(rx(th))), th };
      };
      if (lam < d) {
        const { W, th } = stance(lam);
        out[leg.id] = { W, Q: rx(th), planted: true };
        continue;
      }
      // Swing: a smootherstep from lift-off to touch-down, plus two short windows that
      // carry the ground's speed through both ends, so the paw leaves and meets the
      // ground at rest relative to it (no skid) with only a small overshoot.
      const s = (lam - d) / (1 - d);
      const p0 = stance(d).W,
        p1 = stance(0).W;
      const w = g.window ?? 0.12;
      const m = V(0, 0, -ground * (1 - d));
      const W = p0
        .addScaledVector(
          p1
            .clone()
            .sub(p0)
            .addScaledVector(m, (-2 * w) / 3),
          s ** 3 * (10 - 15 * s + 6 * s * s),
        )
        .addScaledVector(m, w * (glide(s / w) + 1 / 3 - glide((1 - s) / w)))
        .add(V(0, g.lift * Math.sin(Math.PI * s ** (g.peak ?? 0.85)) ** 0.6, 0));
      const th = ease([
        [0, g.fold[0]],
        [0.38, g.fold[1]],
        [0.8, g.fold[2]],
        [1, 0],
      ])(s)[0];
      out[leg.id] = { W, Q: rx(th) };
    }
    return out;
  };
}

// Default motion for a species, from its rig. Override any field in spec.motion. The
// clips were written for a tail hanging back from the rump; `carry` (radians, added to the
// Tail joint's pitch) suits a tail sculpted higher or lower: one number for every clip
// but Idle, or { scamper, gallop, leap, swim }. Negative lowers the tail, so a tail
// carried up streams back at speed instead of curling over the back.
// `sway` ({ root, chest, neck, head, tail, tip }) in scamper, gallop and swim sets the
// side-to-side (yaw) amplitude of each joint, in radians; `swim.tuck` holds legs folded
// instead of paddling; `pose(clip, t, frame, r)` is the species' own hook (ANIMALS.md).
export function motion(r, o = {}) {
  const hipY = r.k.hip[0];
  const yaw = (a, w) => (a ? a * w : 0);
  // The species' hook, after the kit has posed each key: it returns rotations to add, by
  // joint name ([x, y, z] YXZ Euler offsets, or a quaternion applied after the kit's
  // rotation), and may also change `frame` itself. Without a hook the frames are as before.
  const hooked = (clip, f) =>
    o.pose
      ? (t) => {
          const frame = f(t);
          frame.rot ??= {};
          for (const [name, v] of Object.entries(o.pose(clip, t, frame, r) ?? {})) {
            if (r.j[name] === undefined || r.sockets.includes(name))
              throw new Error(`motion.pose: ${name} is not an animated joint`);
            const base = frame.rot[name];
            if (v?.isQuaternion || base?.isQuaternion)
              frame.rot[name] = (base?.isQuaternion ? base.clone() : euler(base)).multiply(
                v?.isQuaternion ? v : euler(v),
              );
            else frame.rot[name] = [0, 1, 2].map((i) => (base?.[i] ?? 0) + (v?.[i] ?? 0));
          }
          return frame;
        }
      : f;
  const lower = (clip) => (typeof o.carry === 'number' ? o.carry : (o.carry?.[clip] ?? 0));
  const has = (n) => r.j[n] !== undefined;
  const ears = (x, y = 0) => (has('EarL') ? { EarL: [x, y, 0], EarR: [x, -y, 0] } : {});
  const clips = [];

  // Idle: breathing, a weight shift, the head looks about, tail and ears alive.
  const idle = { duration: 3, ...o.idle };
  clips.push(
    bake(
      r,
      'Idle',
      idle.duration,
      25,
      true,
      hooked('Idle', (t) => ({
        root: [0.012 * wave(t), 0.004 * wave(t, 2), 0],
        rot: {
          Root: [0.01 * wave(t, 2, 0.1), 0.02 * wave(t), -0.025 * wave(t)],
          Chest: [-0.012 * wave(t, 2), -0.03 * wave(t), 0.02 * wave(t)],
          // Neutral at t = 0, so the first frame is the bind pose.
          Neck: [0.05 * wave(t, 2), 0.22 * wave(t), 0],
          Hood: [-0.04 * wave(t, 2), 0.16 * wave(t), 0.1 * wave(t, 1, 0.5)],
          Tail: [0.03 * wave(t, 2), 0.16 * wave(t), 0],
          Tip: [0.05 * wave(t, 2), 0.22 * wave(t, 1, 0.5) * -1, 0],
          ...(has('EarL')
            ? {
                EarL: [-0.1 * smooth(0.5, 0.65, t) * smooth(0.95, 0.75, t), 0.1 * wave(t), 0],
                EarR: [0.04 * wave(t, 2), -0.1 * wave(t), 0],
              }
            : {}),
        },
      })),
    ),
  );

  // Scamper: a trot (diagonal pairs) by default, at 4.5 m/s.
  const sc = {
    kind: 'trot',
    cycle: 0.3,
    duty: 0.3,
    lift: [0.1, 0.075],
    fold: [
      [0.5, 1.9, 0],
      [0.45, 0.9, 0],
    ],
    reach: [-0.02, 0],
    bob: 0.012,
    lean: 0.04,
    neck: 0.32,
    head: -0.22,
    tail: 0.25,
    ...o.scamper,
    sway: { root: 0.03, chest: -0.05, neck: 0.02, head: -0.02, tail: 0.12, tip: 0.16, ...o.scamper?.sway },
  };
  const phases = {
    trot: { LF: 0, RH: 0, RF: 0.5, LH: 0.5 },
    amble: { LH: 0, LF: 0.25, RH: 0.5, RF: 0.75 },
    hop: { LH: 0, RH: 0.04, LF: 0.42, RF: 0.5 },
    sprawl: { LF: 0, RH: 0, RF: 0.5, LH: 0.5 },
  }[sc.kind];
  const legSet = (c, phase) =>
    Object.fromEntries(
      r.legs.map((l) => [
        l.id,
        {
          phase: phase[l.id],
          duty: c.duty,
          reach: c.reach[l.fore ? 0 : 1],
          lift: c.lift[l.fore ? 0 : 1],
          fold: c.fold[l.fore ? 0 : 1],
          peak: l.fore ? 0.75 : 0.9,
        },
      ]),
    );
  const trot = stepper(r, sc.cycle, 4.5, legSet(sc, phases));
  const beats = sc.kind === 'amble' ? 4 : 2;
  clips.push(
    bake(
      r,
      'Scamper',
      sc.cycle,
      33,
      true,
      hooked('Scamper', (t) => ({
        root: [0, -sc.bob * Math.cos(tau * beats * (t - sc.duty / 2)) - 0.01, 0],
        rot: {
          Root: [sc.lean + 0.012 * wave(t, beats, 0.1), yaw(sc.sway.root, wave(t)), 0.025 * wave(t, 1, 0.25)],
          Chest: [-0.01 * wave(t, beats), yaw(sc.sway.chest, wave(t)), -0.02 * wave(t, 1, 0.25)],
          Neck: [sc.neck + 0.02 * wave(t, beats, 0.2), yaw(sc.sway.neck, wave(t)), 0],
          Hood: [sc.head - 0.04 * wave(t, beats, 0.15), yaw(sc.sway.head, wave(t)), 0],
          Tail: [
            lower('scamper') + sc.tail + 0.04 * wave(t, beats, -0.1),
            yaw(sc.sway.tail, wave(t, 1, -0.1)),
            0,
          ],
          Tip: [0.06 * wave(t, beats, -0.2), yaw(sc.sway.tip, wave(t, 1, -0.25)), 0],
          ...ears(-0.12 + 0.06 * wave(t, beats, 0.3)),
        },
        legs: trot(t),
      })),
    ),
  );

  // Gallop: a rotary gallop at 7.2 m/s; the spine flexes, the hind legs reach under the
  // body, and the animal flies with its legs gathered.
  if (o.gallop !== false) {
    const ga = {
      cycle: 0.3,
      duty: 0.22,
      flex: 0.16,
      pitch: 0.06,
      bob: 0.03,
      lift: [0.13, 0.12],
      fold: [
        [0.6, 2.1, 0],
        [0.6, 1.3, 0],
      ],
      reach: [0, 0.05],
      phase: { LH: 0.81, RH: 0.9, RF: 0.19, LF: 0.28 },
      ...o.gallop,
      sway: { root: 0.02, chest: -0.02, neck: 0, head: 0, tail: 0.05, tip: 0.08, ...o.gallop?.sway },
    };
    const legsG = stepper(
      r,
      ga.cycle,
      7.2,
      Object.fromEntries(
        r.legs.map((l) => [
          l.id,
          {
            phase: ga.phase[l.id],
            duty: ga.duty,
            reach: ga.reach[l.fore ? 0 : 1],
            lift: ga.lift[l.fore ? 0 : 1],
            fold: ga.fold[l.fore ? 0 : 1],
            peak: l.fore ? 0.7 : 0.8,
          },
        ]),
      ),
    );
    clips.push(
      bake(
        r,
        'Gallop',
        ga.cycle,
        33,
        true,
        hooked('Gallop', (time) => {
          // The legs land at ga.phase; the body curves below are written from the first
          // hind landing, so they run 0.19 of a cycle ahead (LH lands at 0.81).
          const t = frac(time + 0.19);
          const flex = Math.cos(tau * (t - 0.9));
          const pitch = ga.pitch * Math.sin(tau * (t - 0.05));
          return {
            root: [0, ga.bob * Math.cos(tau * (t - 0.88)) - 0.02, 0],
            rot: {
              Root: [pitch - ga.flex * flex, yaw(ga.sway.root, wave(t)), 0],
              Chest: [2 * ga.flex * flex, yaw(ga.sway.chest, wave(t)), 0],
              Neck: [0.45 - ga.flex * flex - pitch, yaw(ga.sway.neck, wave(t)), 0],
              Hood: [-0.3 - 0.5 * pitch, yaw(ga.sway.head, wave(t)), 0],
              Tail: [lower('gallop') + 0.7 + 0.15 * Math.cos(tau * (t - 0.1)), yaw(ga.sway.tail, wave(t)), 0],
              Tip: [0.1 + 0.15 * Math.cos(tau * (t - 0.25)), yaw(ga.sway.tip, wave(t, 1, -0.2)), 0],
              ...ears(-0.45),
            },
            legs: legsG(time),
          };
        }),
      ),
    );
  }

  // Leap: 0 crouch and push off, 0.5 tucked at the top, 1 reaching for the ground.
  const pose = ease([
    // t, rootY, pitch, flex, neck, head, tail, foreY, foreZ, foreFold, hindY, hindZ, hindFold
    [0, -0.16 * hipY, -0.04, -0.04, 0.05, 0.12, 0.3, 0.08, 0, 0.5, 0.09, 0.04, 0.3],
    [0.18, -0.02 * hipY, -0.22, -0.12, -0.1, 0.05, 0.5, 0.2, 0.08, 1.6, 0.07, -0.17, 0.6],
    [0.5, 0, -0.05, 0.12, 0.15, -0.1, 0.7, 0.24, 0.0, 2.0, 0.1, -0.02, 1.1],
    [0.78, 0, 0.08, -0.05, 0.25, -0.25, 0.8, 0.12, 0.16, 0.2, 0.1, -0.1, 1.0],
    [1, 0, 0.1, -0.06, 0.28, -0.3, 0.75, 0.08, 0.14, -0.1, 0.1, -0.02, 0.8],
  ]);
  clips.push(
    bake(
      r,
      'Leap',
      1,
      25,
      false,
      hooked('Leap', (t) => {
        const [y, pitch, flex, neck, head, tail, fy, fz, ff, hy, hz, hf] = pose(t);
        const legs = {};
        for (const l of r.legs)
          legs[l.id] = l.fore ? { rel: [fy, fz], fold: ff } : { rel: [hy, hz], fold: hf };
        return {
          root: [0, y, 0],
          rot: {
            Root: [pitch - flex, 0, 0],
            Chest: [2 * flex, 0, 0],
            Neck: [neck, 0, 0],
            Hood: [head, 0, 0],
            Tail: [lower('leap') + tail, 0, 0],
            Tip: [0.1, 0, 0],
            ...ears(-0.3),
          },
          legs,
        };
      }),
    ),
  );

  // Swim: body level, legs paddle in diagonal pairs, the tail steers. fold scales how far
  // the [fore, hind] paws curl (long legs need less). tuck: [fore, hind], each null (paddle)
  // or [dy, dz, fold]: hold that pair there (rel and fold as in a frame), plus `paddle`
  // ([fore, hind], default 0 for a tucked pair) of the stroke on top.
  const sw = {
    duration: 1.1,
    fold: [1, 1],
    ...o.swim,
    sway: { root: 0.04, chest: -0.05, neck: 0.03, head: 0, tail: 0.3, tip: 0.35, ...o.swim?.sway },
  };
  clips.push(
    bake(
      r,
      'Swim',
      sw.duration,
      25,
      true,
      hooked('Swim', (t) => {
        const legs = {};
        for (const l of r.legs) {
          const ph = tau * (t + ({ LF: 0, RH: 0, RF: 0.5, LH: 0.5 }[l.id] ?? 0));
          const tuck = sw.tuck?.[l.fore ? 0 : 1];
          if (tuck) {
            const [dy, dz, f] = tuck,
              k = sw.paddle?.[l.fore ? 0 : 1] ?? 0;
            legs[l.id] = l.fore
              ? {
                  rel: [dy + k * 0.07 * Math.sin(ph), dz + k * 0.08 * Math.cos(ph)],
                  fold: f + k * 0.6 * Math.sin(ph),
                }
              : {
                  rel: [dy + k * 0.05 * Math.sin(ph), dz + k * 0.09 * Math.cos(ph)],
                  fold: f + k * 0.4 * Math.sin(ph),
                };
            continue;
          }
          legs[l.id] = l.fore
            ? {
                rel: [0.1 + 0.07 * Math.sin(ph), 0.08 * Math.cos(ph)],
                fold: sw.fold[0] * (0.7 + 0.6 * Math.sin(ph)),
              }
            : {
                rel: [0.08 + 0.05 * Math.sin(ph), -0.06 + 0.09 * Math.cos(ph)],
                fold: sw.fold[1] * (0.6 + 0.4 * Math.sin(ph)),
              };
        }
        return {
          root: [0, 0.01 * wave(t, 2), 0],
          rot: {
            Root: [-0.06 + 0.02 * wave(t, 2), yaw(sw.sway.root, wave(t)), 0.03 * wave(t, 1, 0.25)],
            Chest: [0.02 * wave(t, 2, 0.2), yaw(sw.sway.chest, wave(t)), 0],
            Neck: [-0.15, yaw(sw.sway.neck, wave(t)), 0],
            Hood: [0.15, yaw(sw.sway.head, wave(t)), 0],
            Tail: [lower('swim') + 0.5, yaw(sw.sway.tail, wave(t, 1, -0.15)), 0],
            Tip: [0.1, yaw(sw.sway.tip, wave(t, 1, -0.3)), 0],
            ...ears(-0.25),
          },
          legs,
        };
      }),
    ),
  );
  return clips;
}

// Build a species: rig, sculpt, skin, clips. spec = { name, skeleton, sculpt(r), motion?, ao? }.
export function animal(spec) {
  const r = rig(spec.skeleton);
  spec.sculpt(r);
  // The occlusion bake sees a square 1/scale metres wide round height y: 2.5 m by default.
  const g = sculpt({ y: 0.55, scale: 0.4, strength: 0.62, ...spec.ao });
  if (!g.attributes.color.array.every((c) => c >= 0 && c <= 1))
    throw new Error(`${spec.name}: part of it lies outside the occlusion bake; lower spec.ao.scale`);
  const skin = new T.SkinnedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }));
  skin.name = 'Island' + spec.name;
  skin.material.name = 'DyedFelt';
  skin.add(r.bones[0]);
  skin.updateMatrixWorld(true);
  skin.bind(new T.Skeleton(r.bones));
  const clips = motion(r, spec.motion);
  return { skin, clips, r };
}
