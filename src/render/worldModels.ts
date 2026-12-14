/**
 * Low-poly models for obstacles (trees, rocks, coral, buildings) and decoration (grass,
 * flowers, mushrooms...). Each model is one merged, vertex-coloured geometry, drawn with one
 * instanced mesh per model for the whole world. Built in the frame described by
 * MODEL_FRAMES in obstacleLooks.ts.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { DecorKind } from './decor';
import { box, cone, cyl, gradientPart, ico, jitter, merge, part, sphere, tinted, torus } from './geometry';
import type { V3 } from './geometry';
import type { ObstacleLookId } from './obstacleLooks';

type G = THREE.BufferGeometry;

export type ObstacleModel = {
  build(): G;
  /** Faceted (flat-shaded) look. */
  flat: boolean;
  /**
   * Colours for the parts built `tinted`: each instance gets one, picked by a hash of its
   * place. null: instances only vary in brightness.
   */
  palette: readonly number[] | null;
  /** Sways in the current: sideways metres per metre of height (0: still). */
  sway: number;
};

const TRUNK = 0x7a4b2a;
const TRUNK_LIGHT = 0x94603a;

function trunk(rTop: number, rBottom: number, height: number): G[] {
  return [
    gradientPart(cyl(rTop, rBottom, height, 9), TRUNK, TRUNK_LIGHT, 0, height, { at: [0, height / 2, 0] }),
    part(cyl(rBottom, rBottom * 1.3, 0.3, 9), TRUNK, { at: [0, 0.15, 0] }),
  ];
}

function buildPine(): G {
  const dark = 0x1d6b3b;
  const light = 0x47a85c;
  return merge([
    // Branches start high enough that a child walking up to the trunk stays under them.
    ...trunk(0.32, 0.6, 2.5),
    gradientPart(cone(1.95, 2.1, 9), dark, 0x2f8a4a, 1.6, 3.6, { at: [0, 2.65, 0] }),
    gradientPart(cone(1.55, 1.9, 9), 0x24784a, 0x3d9c55, 2.7, 4.6, { at: [0, 3.65, 0], rot: [0, 0.35, 0] }),
    gradientPart(cone(1.05, 1.7, 9), 0x2c8550, light, 3.8, 5.5, { at: [0, 4.65, 0], rot: [0, 0.7, 0] }),
  ]);
}

function crown(
  blobs: readonly [number, number, number, number][],
  bottom: number,
  top: number,
  y0: number,
  y1: number,
): G[] {
  return blobs.map(([x, y, z, r]) => gradientPart(ico(r, 1), bottom, top, y0, y1, { at: [x, y, z] }));
}

function buildRoundTree(): G {
  return merge([
    ...trunk(0.34, 0.58, 2.9),
    part(cyl(0.12, 0.18, 1.1, 6), TRUNK, { at: [0.45, 2.5, 0.1], rot: [0, 0, -0.8] }),
    part(cyl(0.12, 0.18, 1.0, 6), TRUNK, { at: [-0.4, 2.4, -0.15], rot: [0.2, 0, 0.8] }),
    ...crown(
      [
        [0, 3.75, 0, 1.75],
        [1.05, 3.25, 0.35, 1.2],
        [-0.95, 3.35, -0.4, 1.25],
        [0.25, 4.6, -0.2, 1.15],
        [-0.2, 3.15, 0.95, 1.1],
      ],
      0x2e8a34,
      0x86d35c,
      2.2,
      5.6,
    ),
  ]);
}

function buildFruitTree(): G {
  const apples: G[] = [];
  const spots: [number, number, number][] = [
    [1.25, 3.2, 0.6],
    [-1.2, 3.4, 0.5],
    [0.4, 3.0, 1.35],
    [-0.5, 4.3, 1.0],
    [0.9, 4.1, -0.9],
    [-0.9, 2.9, -0.9],
    [0.1, 4.9, 0.5],
    [1.3, 3.6, -0.3],
  ];
  for (const at of spots) apples.push(part(ico(0.17, 0), 0xff3b3b, { at }));
  return merge([
    ...trunk(0.3, 0.55, 2.5),
    ...crown(
      [
        [0, 3.6, 0, 1.6],
        [0.9, 3.25, 0.4, 1.05],
        [-0.85, 3.3, -0.3, 1.1],
        [0.1, 4.35, 0.1, 1.15],
      ],
      0x3f9e3c,
      0x9be06a,
      2.2,
      5.2,
    ),
    ...apples,
  ]);
}

function buildBush(): G {
  const flowers: G[] = [];
  const spots: [number, number, number][] = [
    [0.55, 1.0, 0.55],
    [-0.6, 0.9, 0.45],
    [0.15, 1.3, 0.35],
    [-0.2, 0.8, -0.8],
    [0.8, 0.6, -0.4],
  ];
  for (const at of spots) flowers.push(part(ico(0.09, 0), 0xff7fb0, { at }));
  return merge([
    ...crown(
      [
        [0, 0.7, 0, 0.9],
        [0.62, 0.5, 0.2, 0.62],
        [-0.56, 0.55, -0.2, 0.66],
        [0.1, 0.5, -0.62, 0.56],
        [-0.25, 0.45, 0.6, 0.5],
      ],
      0x2a8238,
      0x6cc85a,
      0,
      1.5,
    ),
    ...flowers,
  ]);
}

function rock(
  seed: number,
  colorLow: number,
  colorHigh: number,
  place: { at: [number, number, number]; scale: [number, number, number] },
): G {
  return gradientPart(
    jitter(ico(1, 1), 0.16, seed),
    colorLow,
    colorHigh,
    place.at[1] - place.scale[1] * 0.4,
    place.at[1] + place.scale[1],
    place,
  );
}

function buildBoulder(): G {
  return merge([
    rock(3, 0x7d838c, 0xc2c7ce, { at: [0, 0.35, 0], scale: [1.05, 0.78, 1.05] }),
    gradientPart(jitter(ico(1, 1), 0.12, 9), 0x6a9a4a, 0x8fc15e, 0.9, 1.15, {
      at: [0.1, 0.95, 0.05],
      scale: [0.62, 0.2, 0.6],
    }),
  ]);
}

function buildFlatRock(): G {
  return merge([
    rock(5, 0x80868f, 0xc6cad1, { at: [0, 0.18, 0], scale: [1.05, 0.62, 1.0] }),
    rock(11, 0x8a9099, 0xcfd3d9, { at: [0.45, 0.5, -0.3], scale: [0.45, 0.4, 0.45] }),
  ]);
}

function buildSeaRock(): G {
  return merge([
    rock(7, 0x4d6b7b, 0x8fb2bf, { at: [0, 0.35, 0], scale: [1.05, 0.78, 1.05] }),
    part(sphere(0.18, 8, 6), 0xff7aa8, { at: [0.5, 0.95, 0.3] }),
    part(sphere(0.14, 8, 6), 0xffb347, { at: [-0.4, 0.9, -0.2] }),
    part(cyl(0.08, 0.12, 0.35, 6), 0xb57aff, { at: [0.1, 1.05, -0.4] }),
  ]);
}

function buildKelp(): G {
  const parts: G[] = [rock(13, 0x4d6b7b, 0x7f9eab, { at: [0, 0.15, 0], scale: [0.7, 0.45, 0.7] })];
  for (let s = 0; s < 3; s++) {
    const a = (s / 3) * Math.PI * 2;
    for (let i = 0; i < 6; i++) {
      parts.push(
        gradientPart(box(0.22, 0.6, 0.05), 0x2f7d4a, 0x8fd07a, 0, 3.6, {
          at: [Math.sin(a) * 0.3 + Math.sin(i * 1.3 + s) * 0.12, 0.4 + i * 0.55, Math.cos(a) * 0.3],
          rot: [0, a, Math.sin(i + s) * 0.25],
        }),
      );
    }
  }
  return merge(parts);
}

function buildPost(): G {
  return merge([
    part(cyl(0.22, 0.3, 0.25, 8), 0x55595f, { at: [0, 0.12, 0] }),
    part(cyl(0.09, 0.12, 2.8, 8), 0x6c7178, { at: [0, 1.5, 0] }),
    part(box(0.5, 0.08, 0.12), 0x6c7178, { at: [0.2, 2.9, 0] }),
    part(sphere(0.16, 8, 6), 0xfff1a8, { at: [0.42, 2.8, 0] }),
  ]);
}

// ---------- under the sea ----------

const CORAL_COLORS = [0xff7a9c, 0xffa060, 0xb98cff, 0xff6bd0, 0x5fe0c8, 0xffd23f];
const SAND_ROCK = 0x8a8f86;

/** Branching coral: thick arms with round tips on a low base. Built white; tinted per instance. */
function buildBranchCoral(): G {
  const branches: G[] = [];
  const arms: [number, number, number, number, number][] = [
    [0, 0, 0, 1.6, 0],
    [0.35, 0, 0.1, 1.25, -0.55],
    [-0.35, 0, -0.1, 1.35, 0.5],
    [0.1, 0, 0.4, 1.0, 0.4],
    [-0.15, 0, -0.45, 1.15, -0.4],
    [0.3, 0, -0.35, 0.85, -0.7],
  ];
  arms.forEach(([x, , z, h, tilt]) => {
    branches.push(
      tinted(
        gradientPart(cyl(0.1, 0.17, h, 7), 0xd8d0d4, 0xffffff, 0, h, {
          at: [x, h / 2, z],
          rot: [tilt * 0.5, 0, tilt],
        }),
      ),
    );
    branches.push(
      tinted(
        part(sphere(0.19, 8, 6), 0xffffff, {
          at: [x - Math.sin(tilt) * h * 0.5, h * Math.cos(tilt) * 0.98, z + Math.sin(tilt * 0.5) * h * 0.5],
        }),
      ),
    );
  });
  return merge([
    gradientPart(jitter(ico(1, 1), 0.1, 41), 0x6f7468, SAND_ROCK, 0, 0.4, {
      at: [0, 0.05, 0],
      scale: [0.7, 0.3, 0.7],
    }),
    ...branches,
  ]);
}

/** A round brain coral: a bumpy dome with winding ridges. */
function buildBrainCoral(): G {
  const ridges: G[] = [];
  for (let i = 0; i < 4; i++) {
    const r = 0.25 + i * 0.2;
    const y = Math.sqrt(Math.max(0, 1 - r * r)) * 0.95 + 0.02;
    ridges.push(
      tinted(
        part(torus(r, 0.06, Math.PI * 2, 24), 0xe8e0e4, {
          at: [0.05 * i, y, 0],
          rot: [Math.PI / 2 + 0.1 * (i - 1.5), 0, 0],
        }),
      ),
    );
  }
  return merge([
    tinted(gradientPart(jitter(sphere(1, 16, 10), 0.05, 43), 0xcfc8cc, 0xffffff, 0, 1, { scale: [1, 1, 1] })),
    ...ridges,
  ]);
}

/** A sea fan: flat, lacy fans standing up on a short stalk. */
function fanShape(): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(-0.08, 0);
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (0.08 + (0.84 * i) / n);
    const r = 1 + (i % 2 === 0 ? 0.08 : -0.06);
    shape.lineTo(-Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.lineTo(0.08, 0);
  shape.closePath();
  return shape;
}

function buildFanCoral(): G {
  const fan = (scale: number, yaw: number, lean: number): G => {
    const g = new THREE.ExtrudeGeometry(fanShape(), { depth: 0.06, bevelEnabled: false, curveSegments: 4 });
    g.translate(0, 0, -0.03);
    return tinted(
      gradientPart(g, 0xe6dde2, 0xffffff, 0.3, 2.1, { at: [0, 0.3, 0], rot: [lean, yaw, 0], scale }),
    );
  };
  const veins: G[] = [];
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    veins.push(
      part(cyl(0.025, 0.035, 1.6, 5), 0xfff4e0, {
        at: [Math.sin(a) * 0.7, 0.3 + Math.cos(a) * 0.75, 0.04],
        rot: [0, 0, -a],
      }),
    );
  }
  return merge([
    gradientPart(jitter(ico(1, 1), 0.1, 47), 0x6f7468, SAND_ROCK, 0, 0.4, {
      at: [0, 0.05, 0],
      scale: [0.5, 0.3, 0.5],
    }),
    part(cyl(0.08, 0.12, 0.4, 6), 0x8a6a5a, { at: [0, 0.2, 0] }),
    fan(1.9, 0, 0.05),
    ...veins,
    fan(1.4, 0.9, -0.15),
  ]);
}

/** Tube sponges: a bunch of open tubes of different heights. */
function buildTubeCoral(): G {
  const parts: G[] = [];
  const tubes: [number, number, number, number][] = [
    [0, 0, 0.3, 2.6],
    [0.42, 0.1, 0.24, 1.9],
    [-0.38, 0.2, 0.26, 2.2],
    [0.1, -0.42, 0.22, 1.5],
    [-0.2, 0.45, 0.2, 1.2],
  ];
  for (const [x, z, r, h] of tubes) {
    parts.push(tinted(gradientPart(cyl(r, r * 0.8, h, 10), 0xd8d0d4, 0xffffff, 0, h, { at: [x, h / 2, z] })));
    parts.push(
      tinted(
        part(torus(r * 0.92, r * 0.16, Math.PI * 2, 12), 0xffffff, {
          at: [x, h, z],
          rot: [Math.PI / 2, 0, 0],
        }),
      ),
    );
    parts.push(part(cyl(r * 0.8, r * 0.8, 0.02, 10), 0x3a2a3a, { at: [x, h - 0.04, z] }));
  }
  return merge([
    gradientPart(jitter(ico(1, 1), 0.1, 53), 0x6f7468, SAND_ROCK, 0, 0.4, {
      at: [0, 0.05, 0],
      scale: [0.75, 0.3, 0.75],
    }),
    ...parts,
  ]);
}

const WOOD_DARK = 0x5a3b24;
const WOOD_MID = 0x7d5434;
const WOOD_PALE = 0xa47448;
const ALGAE = 0x5f9a4a;

/**
 * A hull, length along z from -1 (stern, square) to +1 (bow, pointed), deck at y = 1, keel at
 * y = 0, half-width 1. Extruded from a cross-section and pinched toward the bow.
 */
function hullGeometry(): G {
  const shape = new THREE.Shape();
  shape.moveTo(-1, 1);
  shape.lineTo(1, 1);
  shape.bezierCurveTo(1, 0.45, 0.65, 0.05, 0, 0);
  shape.bezierCurveTo(-0.65, 0.05, -1, 0.45, -1, 1);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 2, steps: 10, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -1);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const t = (z + 1) / 2;
    const pinch = t > 0.45 ? Math.pow((t - 0.45) / 0.55, 1.6) : 0;
    pos.setX(i, pos.getX(i) * (1 - pinch * 0.97));
    // The bow rises a little.
    pos.setY(i, pos.getY(i) + pinch * pinch * 0.25 * (1 - pos.getY(i) * 0.5));
  }
  g.computeVertexNormals();
  return g;
}

/** A ship's wheel: a rim, spokes with handles and a hub. */
function shipWheel(at: V3, rot: V3, size: number): G[] {
  const parts: G[] = [
    part(torus(0.5 * size, 0.05 * size, Math.PI * 2, 18), WOOD_PALE, { at, rot }),
    part(cyl(0.1 * size, 0.1 * size, 0.1 * size, 8), 0xd9a441, {
      at,
      rot: [rot[0] + Math.PI / 2, rot[1], rot[2]],
    }),
  ];
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const d = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).applyQuaternion(q);
    const spokeRot = new THREE.Euler().setFromQuaternion(
      q
        .clone()
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a - Math.PI / 2)),
    );
    parts.push(
      part(cyl(0.03 * size, 0.03 * size, 0.8 * size, 5), WOOD_PALE, {
        at: [at[0] + d.x * 0.38 * size, at[1] + d.y * 0.38 * size, at[2] + d.z * 0.38 * size],
        rot: [spokeRot.x, spokeRot.y, spokeRot.z],
      }),
    );
  }
  return parts;
}

/** An old wooden ship lying on the sea floor, leaning on its side, its mast broken. */
function buildShipwreck(): G {
  const tilt = 0.32;
  const lean = (p: G): G => {
    p.rotateZ(tilt);
    p.translate(0.12, -0.12, 0);
    return p;
  };
  const planks: G[] = [];
  for (let i = 0; i < 4; i++) {
    planks.push(
      part(box(0.02, 0.05, 1.7), WOOD_DARK, { at: [0.985 - i * 0.012, 0.85 - i * 0.2, -0.15] }),
      part(box(0.02, 0.05, 1.7), WOOD_DARK, { at: [-0.985 + i * 0.012, 0.85 - i * 0.2, -0.15] }),
    );
  }
  const portholes: G[] = [];
  for (const side of [-1, 1]) {
    for (const z of [-0.6, -0.15, 0.3]) {
      portholes.push(
        part(torus(0.1, 0.03, Math.PI * 2, 12), 0xd9a441, {
          at: [side * 0.995, 0.72, z],
          rot: [0, Math.PI / 2, 0],
        }),
        part(cyl(0.09, 0.09, 0.02, 10), 0x1f3a4a, { at: [side * 0.99, 0.72, z], rot: [0, 0, Math.PI / 2] }),
      );
    }
    // A faded red stripe along the top of the hull.
    planks.push(part(box(0.025, 0.1, 1.75), 0xc8463a, { at: [side * 0.99, 0.93, -0.15] }));
  }
  const ship = merge([
    gradientPart(hullGeometry(), WOOD_DARK, WOOD_PALE, 0, 1, { scale: [0.95, 0.75, 1] }),
    ...planks.map((p) => {
      p.scale(0.95, 0.75, 1);
      return p;
    }),
    // The deck, with a dark open hatch.
    part(box(1.7, 0.04, 1.4), WOOD_PALE, { at: [0, 0.75, -0.25] }),
    part(box(0.6, 0.05, 0.45), 0x2a1d14, { at: [0.2, 0.765, -0.4] }),
    // A torn hole in the side.
    part(sphere(1, 10, 8), 0x22160f, { at: [-0.88, 0.35, 0.2], scale: [0.12, 0.2, 0.3] }),
    ...portholes.map((p) => {
      p.scale(0.95, 0.75, 1);
      return p;
    }),
    // The mast, snapped halfway, and its fallen top with a torn sail.
    part(cyl(0.07, 0.09, 0.75, 8), WOOD_MID, { at: [0, 1.1, 0.1] }),
    part(cone(0.09, 0.12, 5), WOOD_PALE, { at: [0, 1.5, 0.1] }),
    part(box(0.7, 0.04, 0.04), WOOD_MID, { at: [0, 1.25, 0.1] }),
    part(box(0.6, 0.35, 0.02), 0xf2e8d0, { at: [0.05, 1.05, 0.14], rot: [0.1, 0, 0.12] }),
    // Algae on the hull.
    gradientPart(jitter(ico(1, 1), 0.15, 61), 0x3f7a3a, ALGAE, 0, 0.3, {
      at: [0.6, 0.12, -0.6],
      scale: [0.35, 0.18, 0.3],
    }),
    gradientPart(jitter(ico(1, 1), 0.15, 63), 0x3f7a3a, ALGAE, 0, 0.3, {
      at: [-0.55, 0.15, 0.55],
      scale: [0.3, 0.15, 0.35],
    }),
    // An anchor leaning at the bow.
    part(cyl(0.035, 0.035, 0.6, 6), 0x5a6068, { at: [0.25, 0.4, 0.98], rot: [0.25, 0, 0] }),
    part(torus(0.18, 0.035, Math.PI, 10), 0x5a6068, { at: [0.25, 0.14, 0.92], rot: [Math.PI, 0, 0] }),
    part(torus(0.07, 0.025, Math.PI * 2, 8), 0x5a6068, { at: [0.25, 0.72, 1.06] }),
  ]);
  return merge([
    lean(ship),
    // A heap of sand along the side it leans on.
    gradientPart(jitter(ico(1, 1), 0.1, 65), 0xc9b17a, 0xe6d3a0, 0, 0.3, {
      at: [-0.9, 0, 0],
      scale: [0.35, 0.22, 0.95],
    }),
  ]);
}

/** A broken bow sticking up out of the sand, with the ship's wheel lying by it. */
function buildWreckPiece(): G {
  const bow = hullGeometry();
  bow.rotateX(-0.55);
  bow.translate(0, 0.0, 0.1);
  return merge([
    gradientPart(bow, WOOD_DARK, WOOD_PALE, 0, 1.2, { at: [0.1, -0.15, -0.3], scale: [0.7, 0.8, 0.75] }),
    part(cyl(0.06, 0.08, 1.6, 7), WOOD_MID, { at: [-0.5, 0.12, 0.3], rot: [Math.PI / 2, 0.6, 0] }),
    ...shipWheel([0.55, 0.5, 0.65], [-0.2, 0.6, 0.25], 0.9),
    gradientPart(jitter(ico(1, 1), 0.12, 67), 0xc9b17a, 0xe6d3a0, 0, 0.3, {
      at: [0.1, 0, -0.2],
      scale: [0.95, 0.2, 0.8],
    }),
    gradientPart(jitter(ico(1, 1), 0.15, 69), 0x3f7a3a, ALGAE, 0, 0.3, {
      at: [-0.3, 0.3, -0.25],
      scale: [0.25, 0.15, 0.25],
    }),
  ]);
}

/** A barrel: bulging staves, two dark hoops. Built light; tinted per instance. */
function buildBarrel(): G {
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    profile.push(new THREE.Vector2(0.42 + Math.sin(t * Math.PI) * 0.08, t * 1.05));
  }
  const body = new THREE.LatheGeometry(profile, 14);
  return merge([
    tinted(gradientPart(body, 0xd0d0d0, 0xffffff, 0, 1.05)),
    tinted(part(cyl(0.42, 0.42, 0.03, 14), 0xe8e8e8, { at: [0, 1.04, 0] })),
    part(torus(0.47, 0.03, Math.PI * 2, 18), 0x4a4a52, { at: [0, 0.24, 0], rot: [Math.PI / 2, 0, 0] }),
    part(torus(0.47, 0.03, Math.PI * 2, 18), 0x4a4a52, { at: [0, 0.8, 0], rot: [Math.PI / 2, 0, 0] }),
    part(torus(0.42, 0.03, Math.PI * 2, 18), 0x4a4a52, { at: [0, 1.04, 0], rot: [Math.PI / 2, 0, 0] }),
    // A rusty patch.
    part(sphere(1, 8, 6), 0xa0582a, { at: [0.43, 0.5, 0.12], scale: [0.04, 0.12, 0.1] }),
  ]);
}

/** An old street lamp, its top bent over, ivy climbing the pole. */
function buildLamp(): G {
  const pole = 0x4f6b5a;
  const parts: G[] = [
    part(cyl(0.2, 0.26, 0.3, 8), 0x3f5548, { at: [0, 0.15, 0] }),
    part(cyl(0.07, 0.09, 2.9, 8), pole, { at: [0, 1.6, 0] }),
  ];
  // The bend: segments turning over to one side, a little crooked.
  let x = 0;
  let y = 3.05;
  for (let i = 0; i < 5; i++) {
    const a = 0.3 + i * 0.32;
    const len = 0.22;
    parts.push(
      part(cyl(0.065, 0.065, len + 0.04, 7), pole, {
        at: [x + Math.sin(a) * len * 0.5, y + Math.cos(a) * len * 0.5, 0],
        rot: [0, 0, -a],
      }),
    );
    x += Math.sin(a) * len;
    y += Math.cos(a) * len;
  }
  parts.push(
    part(cone(0.24, 0.22, 8), 0x3f5548, { at: [x + 0.05, y - 0.08, 0], rot: [0, 0, -0.5] }),
    part(sphere(0.12, 8, 6), 0xfff1a8, { at: [x + 0.08, y - 0.2, 0] }),
  );
  for (let i = 0; i < 6; i++) {
    const a = i * 1.9;
    parts.push(
      part(sphere(1, 6, 4), i % 2 === 0 ? 0x4f9a3a : 0x6cbf4a, {
        at: [Math.cos(a) * 0.1, 0.6 + i * 0.32, Math.sin(a) * 0.1],
        scale: [0.11, 0.07, 0.11],
      }),
    );
  }
  return merge(parts);
}

/** A street sign: a red "no entry" disc on a pole, a blue street-name board, a little tilted. */
function buildSignPost(): G {
  return merge([
    part(cyl(0.15, 0.2, 0.2, 8), 0x6c7178, { at: [0, 0.1, 0] }),
    part(cyl(0.05, 0.05, 2.7, 7), 0x8a9098, { at: [0, 1.4, 0], rot: [0, 0, 0.06] }),
    part(cyl(0.38, 0.38, 0.05, 18), 0xe8343f, { at: [-0.13, 2.55, 0.03], rot: [Math.PI / 2, 0, 0.06] }),
    part(box(0.48, 0.12, 0.06), 0xffffff, { at: [-0.13, 2.55, 0.06], rot: [0, 0, 0.06] }),
    part(box(0.9, 0.24, 0.04), 0x2f6bd1, { at: [-0.1, 1.95, 0.06], rot: [0, 0, -0.12] }),
    part(box(0.82, 0.04, 0.05), 0xffffff, { at: [-0.1, 1.95, 0.07], rot: [0, 0, -0.12] }),
  ]);
}

// ---------- the abandoned city ----------

const BUILDING_COLORS = [0xf2c6a0, 0xc9dcec, 0xf0dc9c, 0xdcc0e0, 0xbfe0c8, 0xf4b8a8];
const BRICK_COLORS = [0xc8664a, 0xb5764f, 0xd08a5a, 0xa8604a];
const CAR_COLORS = [0xe25a4a, 0x3f86d8, 0xf2c23a, 0x5ab06a, 0x9a6ad0, 0xf08a3a];
const BARREL_COLORS = [0xe25a3a, 0x3f7fd0, 0xf2b63a, 0x5aa04a];
const WINDOW = 0x34465a;
const WINDOW_LIGHT = 0x8fb6cc;
const CONCRETE = 0xb7b1a5;
const IVY = 0x4f9a3a;
const IVY_LIGHT = 0x7cc455;

/** Leaves climbing a wall: a column of blobs from the ground up to `top`. */
function ivy(x: number, z: number, top: number, seed: number, size = 1): G[] {
  const parts: G[] = [];
  const n = Math.max(2, Math.round(top / (0.12 * size)));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const w = (0.1 + 0.05 * (1 - t)) * size;
    parts.push(
      part(sphere(1, 6, 4), i % 3 === 0 ? IVY_LIGHT : IVY, {
        at: [
          x + Math.sin(i * 1.7 + seed) * 0.05 * size,
          0.03 + t * top,
          z + Math.cos(i * 2.3 + seed) * 0.05 * size,
        ],
        scale: [w, 0.06 * size, w],
      }),
    );
  }
  return parts;
}

/**
 * An abandoned block of flats in a soft colour: rows of windows (a few broken, a few boarded
 * up), a door, a crumbled corner on the roof, plants on the roof and ivy up one corner.
 * Fills the box x, z in -1..1, y in 0..1; the walls take the instance's colour.
 */
function buildBuilding(): G {
  const parts: G[] = [
    tinted(gradientPart(box(2, 0.94, 2), 0xd8d8d8, 0xffffff, 0, 0.94, { at: [0, 0.47, 0] })),
    // The roof ledge, a crumbled corner and a water tank.
    part(box(2.04, 0.04, 2.04), CONCRETE, { at: [0, 0.95, 0] }),
    tinted(part(box(0.7, 0.06, 0.6), 0xffffff, { at: [-0.45, 0.99, 0.4] })),
    part(jitter(box(0.5, 0.06, 0.4), 0.02, 71), 0x9a948a, { at: [0.72, 0.95, 0.75] }),
    part(cyl(0.18, 0.18, 0.08, 10), 0x8a9098, { at: [0.4, 1.0, -0.45] }),
    // Plants growing on the roof.
    gradientPart(jitter(ico(1, 1), 0.12, 73), IVY, IVY_LIGHT, 0.95, 1.05, {
      at: [-0.5, 0.99, -0.5],
      scale: [0.3, 0.06, 0.3],
    }),
    gradientPart(jitter(ico(1, 1), 0.12, 75), IVY, IVY_LIGHT, 0.95, 1.05, {
      at: [0.0, 0.98, 0.6],
      scale: [0.25, 0.05, 0.2],
    }),
    // A band between floors.
    part(box(2.03, 0.012, 2.03), CONCRETE, { at: [0, 0.205, 0] }),
  ];
  const rows = [0.3, 0.48, 0.66, 0.84];
  const cols = [-0.6, 0, 0.6];
  let n = 0;
  for (const side of [0, 1, 2, 3]) {
    const yaw = (side * Math.PI) / 2;
    const q = new THREE.Euler(0, yaw, 0);
    const place = (u: number, y: number, out: number): V3 => {
      const v = new THREE.Vector3(u, y, out).applyEuler(q);
      return [v.x, v.y, v.z];
    };
    // A door on every side, at the middle.
    parts.push(part(box(0.32, 0.16, 0.03), 0x5a4030, { at: place(0, 0.08, 1.005), rot: [0, yaw, 0] }));
    parts.push(part(box(0.38, 0.025, 0.05), CONCRETE, { at: place(0, 0.17, 1.01), rot: [0, yaw, 0] }));
    for (const y of rows) {
      for (const u of cols) {
        n++;
        const kind = (n * 7 + side * 3) % 9;
        parts.push(
          part(box(0.32, 0.1, 0.04), CONCRETE, { at: place(u, y - 0.062, 1.005), rot: [0, yaw, 0] }),
        );
        if (kind === 2) {
          // Boarded up.
          parts.push(part(box(0.3, 0.12, 0.03), WINDOW, { at: place(u, y, 1.003), rot: [0, yaw, 0] }));
          parts.push(
            part(box(0.34, 0.03, 0.03), WOOD_PALE, { at: place(u, y + 0.02, 1.02), rot: [0, yaw, 0.25] }),
          );
          parts.push(
            part(box(0.34, 0.03, 0.03), WOOD_PALE, { at: place(u, y - 0.025, 1.02), rot: [0, yaw, -0.2] }),
          );
        } else if (kind === 5) {
          // Broken: dark, with a shard left in the corner.
          parts.push(part(box(0.3, 0.12, 0.03), 0x1d2530, { at: place(u, y, 1.003), rot: [0, yaw, 0] }));
          parts.push(
            part(cone(0.07, 0.1, 3), WINDOW_LIGHT, {
              at: place(u - 0.1, y + 0.02, 1.01),
              rot: [0, yaw, 2.6],
            }),
          );
        } else {
          parts.push(
            gradientPart(box(0.3, 0.12, 0.03), WINDOW, WINDOW_LIGHT, y - 0.06, y + 0.06, {
              at: place(u, y, 1.003),
              rot: [0, yaw, 0],
            }),
          );
          parts.push(part(box(0.02, 0.12, 0.035), 0xf0f0ea, { at: place(u, y, 1.006), rot: [0, yaw, 0] }));
        }
      }
    }
  }
  parts.push(...ivy(1.0, 1.0, 0.7, 1, 0.45), ...ivy(-1.0, -0.4, 0.35, 2, 0.45));
  // Rubble at the foot of one wall.
  parts.push(
    gradientPart(jitter(ico(1, 1), 0.15, 77), 0x8a857b, 0xb3ad9f, 0, 0.1, {
      at: [0.6, 0, 1.08],
      scale: [0.3, 0.06, 0.12],
    }),
  );
  return merge(parts);
}

/** What is left of a house: low broken walls with empty window holes, a plant inside. */
function buildRuin(): G {
  return merge([
    tinted(gradientPart(box(2, 0.12, 2), 0xd0d0d0, 0xf0f0f0, 0, 0.12, { at: [0, 0.06, 0] })),
    // Back wall, broken at the top, with a window hole.
    tinted(gradientPart(box(2, 0.7, 0.2), 0xd0d0d0, 0xffffff, 0, 0.7, { at: [0, 0.35, -0.9] })),
    tinted(gradientPart(box(1.1, 0.25, 0.2), 0xd0d0d0, 0xffffff, 0.7, 0.95, { at: [-0.45, 0.82, -0.9] })),
    part(box(0.4, 0.22, 0.22), WINDOW, { at: [0.4, 0.45, -0.9] }),
    // Side wall, lower, stepped.
    tinted(gradientPart(box(0.2, 0.55, 1.6), 0xd0d0d0, 0xffffff, 0, 0.55, { at: [-0.9, 0.275, 0.1] })),
    tinted(gradientPart(box(0.2, 0.2, 0.7), 0xd0d0d0, 0xffffff, 0.55, 0.75, { at: [-0.9, 0.65, -0.35] })),
    // A short front stub and a doorway.
    tinted(gradientPart(box(0.7, 0.35, 0.2), 0xd0d0d0, 0xffffff, 0, 0.35, { at: [0.65, 0.175, 0.9] })),
    part(box(2.02, 0.03, 0.22), CONCRETE, { at: [0, 0.7, -0.9] }),
    // Rubble and a little tree growing inside.
    gradientPart(jitter(ico(1, 1), 0.15, 79), 0x8a857b, 0xb3ad9f, 0, 0.2, {
      at: [0.4, 0.1, 0.2],
      scale: [0.4, 0.12, 0.3],
    }),
    part(cyl(0.03, 0.05, 0.45, 6), TRUNK, { at: [-0.3, 0.3, -0.3] }),
    gradientPart(ico(1, 1), 0x3f8a33, 0x86d35c, 0.4, 0.8, { at: [-0.3, 0.6, -0.3], scale: [0.3, 0.2, 0.3] }),
    ...ivy(0.95, -1.0, 0.6, 3),
  ]);
}

/** A crumbling brick wall, length along z: a stepped broken top, a hole, ivy. */
function buildRuinWall(): G {
  const parts: G[] = [];
  const steps: [number, number, number][] = [
    [-0.8, 0.4, 0.95],
    [-0.35, 0.5, 0.8],
    [0.1, 0.4, 1.0],
    [0.5, 0.4, 0.62],
    [0.85, 0.3, 0.42],
  ];
  for (const [z, len, h] of steps) {
    parts.push(
      tinted(gradientPart(box(1.6, h, len + 0.01), 0xd0d0d0, 0xffffff, 0, 1, { at: [0, h / 2, z] })),
    );
    // Brick courses: thin pale mortar lines on both faces.
    for (let y = 0.12; y < h - 0.04; y += 0.12) {
      parts.push(part(box(1.62, 0.012, len), 0xe8dcc8, { at: [0, y, z] }));
    }
  }
  // A hole through the wall and a few loose bricks on the ground.
  parts.push(part(box(1.64, 0.18, 0.2), 0x2a2420, { at: [0, 0.48, 0.12] }));
  for (let i = 0; i < 4; i++) {
    parts.push(
      tinted(
        part(box(0.3, 0.07, 0.14), 0xffffff, {
          at: [1.1 - (i % 2) * 2.2, 0.035, -0.6 + i * 0.4],
          rot: [0, i * 0.7, 0],
        }),
      ),
    );
  }
  parts.push(...ivy(0.82, -0.6, 0.85, 4), ...ivy(-0.82, 0.3, 0.7, 5));
  return merge(parts);
}

/**
 * An old car left in the street, length along z: rounded body in the instance's colour, a
 * cabin with dusty windows (one cracked), round headlights, a flat tyre, rust spots, and a
 * plant growing out of the bonnet.
 */
function buildCar(): G {
  const body = new RoundedBoxGeometry(1.8, 0.45, 1.9, 2, 0.15);
  const cabin = new RoundedBoxGeometry(1.5, 0.4, 1.0, 2, 0.14);
  const wheels: G[] = [];
  for (const [x, z, flat] of [
    [0.85, 0.6, 0],
    [-0.85, 0.6, 0],
    [0.85, -0.62, 1],
    [-0.85, -0.62, 0],
  ] as const) {
    wheels.push(
      part(cyl(0.22, 0.22, 0.2, 12), 0x2a2a30, {
        at: [x, flat === 1 ? 0.16 : 0.22, z],
        rot: [0, 0, Math.PI / 2],
        scale: flat === 1 ? [1, 1, 0.75] : 1,
      }),
      part(cyl(0.1, 0.1, 0.21, 8), 0xb8bcc4, {
        at: [x, flat === 1 ? 0.16 : 0.22, z],
        rot: [0, 0, Math.PI / 2],
      }),
    );
  }
  return merge([
    tinted(gradientPart(body, 0xc8c8c8, 0xffffff, 0.2, 0.65, { at: [0, 0.42, 0], scale: [1, 1, 1] })),
    tinted(gradientPart(cabin, 0xd8d8d8, 0xffffff, 0.6, 1.0, { at: [0, 0.82, -0.2] })),
    // Windows: front, back, sides.
    gradientPart(box(1.3, 0.26, 0.02), WINDOW, WINDOW_LIGHT, 0.7, 0.95, {
      at: [0, 0.84, 0.305],
      rot: [-0.25, 0, 0],
    }),
    gradientPart(box(1.3, 0.26, 0.02), WINDOW, WINDOW_LIGHT, 0.7, 0.95, {
      at: [0, 0.84, -0.705],
      rot: [0.25, 0, 0],
    }),
    gradientPart(box(0.02, 0.24, 0.75), WINDOW, WINDOW_LIGHT, 0.7, 0.95, { at: [0.755, 0.84, -0.2] }),
    gradientPart(box(0.02, 0.24, 0.75), WINDOW, WINDOW_LIGHT, 0.7, 0.95, { at: [-0.755, 0.84, -0.2] }),
    part(box(0.02, 0.2, 0.012), 0xffffff, { at: [-0.1, 0.85, 0.32], rot: [-0.25, 0, 0.7] }),
    part(box(0.02, 0.14, 0.012), 0xffffff, { at: [-0.02, 0.83, 0.322], rot: [-0.25, 0, -0.5] }),
    // Headlights, bumpers, rust.
    part(cyl(0.11, 0.11, 0.04, 10), 0xfff4c0, { at: [0.55, 0.47, 0.96], rot: [Math.PI / 2, 0, 0] }),
    part(cyl(0.11, 0.11, 0.04, 10), 0xfff4c0, { at: [-0.55, 0.47, 0.96], rot: [Math.PI / 2, 0, 0] }),
    part(box(1.84, 0.1, 0.08), 0x9a9ea6, { at: [0, 0.27, 0.97] }),
    part(box(1.84, 0.1, 0.08), 0x9a9ea6, { at: [0, 0.27, -0.97] }),
    part(sphere(1, 8, 6), 0xa0582a, { at: [0.9, 0.45, -0.3], scale: [0.03, 0.1, 0.18] }),
    part(sphere(1, 8, 6), 0xa0582a, { at: [-0.5, 0.65, 0.6], scale: [0.16, 0.02, 0.12] }),
    part(sphere(1, 8, 6), 0x8a4a22, { at: [-0.9, 0.38, 0.4], scale: [0.03, 0.08, 0.12] }),
    // A little bush with a flower growing out of the bonnet.
    gradientPart(jitter(ico(1, 1), 0.12, 81), IVY, IVY_LIGHT, 0.6, 0.85, {
      at: [0.35, 0.66, 0.55],
      scale: [0.22, 0.14, 0.2],
    }),
    part(sphere(0.05, 6, 4), 0xffd23f, { at: [0.4, 0.8, 0.6] }),
    ...wheels,
  ]);
}

/** A wooden crate with a dark frame and a cross brace on each side. */
function buildCrate(): G {
  const parts: G[] = [gradientPart(box(1.9, 0.95, 1.9), 0xb07c48, 0xd4a46a, 0, 0.95, { at: [0, 0.475, 0] })];
  const frame = 0x7d5434;
  for (const [x, z] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    parts.push(part(box(0.14, 1.0, 0.14), frame, { at: [x * 0.95, 0.5, z * 0.95] }));
  }
  for (const y of [0.03, 0.97]) {
    parts.push(
      part(box(2, 0.08, 0.12), frame, { at: [0, y, 0.95] }),
      part(box(2, 0.08, 0.12), frame, { at: [0, y, -0.95] }),
    );
    parts.push(
      part(box(0.12, 0.08, 2), frame, { at: [0.95, y, 0] }),
      part(box(0.12, 0.08, 2), frame, { at: [-0.95, y, 0] }),
    );
  }
  parts.push(part(box(2.2, 0.1, 0.05), frame, { at: [0, 0.5, 0.97], rot: [0, 0, 0.42] }));
  parts.push(part(box(2.2, 0.1, 0.05), frame, { at: [0, 0.5, -0.97], rot: [0, 0, -0.42] }));
  parts.push(part(box(0.05, 0.1, 2.2), frame, { at: [0.97, 0.5, 0], rot: [0.42, 0, 0] }));
  parts.push(part(box(0.05, 0.1, 2.2), frame, { at: [-0.97, 0.5, 0], rot: [-0.42, 0, 0] }));
  return merge(parts);
}

/** Keyed by ObstacleLookId, so a new look fails typecheck until it has a model. */
export const OBSTACLE_MODELS: Record<ObstacleLookId, ObstacleModel> = {
  pine: { build: buildPine, flat: true, palette: null, sway: 0 },
  roundTree: { build: buildRoundTree, flat: true, palette: null, sway: 0 },
  fruitTree: { build: buildFruitTree, flat: true, palette: null, sway: 0 },
  bush: { build: buildBush, flat: true, palette: null, sway: 0 },
  boulder: { build: buildBoulder, flat: true, palette: null, sway: 0 },
  flatRock: { build: buildFlatRock, flat: true, palette: null, sway: 0 },
  seaRock: { build: buildSeaRock, flat: true, palette: null, sway: 0 },
  coral: { build: buildBranchCoral, flat: false, palette: CORAL_COLORS, sway: 0 },
  brainCoral: { build: buildBrainCoral, flat: false, palette: CORAL_COLORS, sway: 0 },
  fanCoral: { build: buildFanCoral, flat: false, palette: CORAL_COLORS, sway: 0.03 },
  tubeCoral: { build: buildTubeCoral, flat: false, palette: CORAL_COLORS, sway: 0 },
  kelp: { build: buildKelp, flat: true, palette: null, sway: 0.08 },
  shipwreck: { build: buildShipwreck, flat: true, palette: null, sway: 0 },
  wreckPiece: { build: buildWreckPiece, flat: true, palette: null, sway: 0 },
  building: { build: buildBuilding, flat: true, palette: BUILDING_COLORS, sway: 0 },
  ruin: { build: buildRuin, flat: true, palette: BUILDING_COLORS, sway: 0 },
  ruinWall: { build: buildRuinWall, flat: true, palette: BRICK_COLORS, sway: 0 },
  car: { build: buildCar, flat: false, palette: CAR_COLORS, sway: 0 },
  crate: { build: buildCrate, flat: true, palette: null, sway: 0 },
  barrel: { build: buildBarrel, flat: false, palette: BARREL_COLORS, sway: 0 },
  lamp: { build: buildLamp, flat: false, palette: null, sway: 0 },
  signPost: { build: buildSignPost, flat: false, palette: null, sway: 0 },
  post: { build: buildPost, flat: false, palette: null, sway: 0 },
};

/** The edge of a world that has no sea: a ring of these marks where you cannot go further. */
export type BorderKind = 'reef' | 'barrier';

/** A low reef: a rock heaped with coral. Built for a 2 m wide piece. */
function buildReefPiece(): G {
  return merge([
    gradientPart(jitter(ico(1, 1), 0.2, 91), 0x3f5f6b, 0x7f9eab, 0, 1.4, {
      at: [0, 0.3, 0],
      scale: [1.4, 1.1, 1.1],
    }),
    gradientPart(jitter(ico(1, 1), 0.2, 93), 0x3f5f6b, 0x7f9eab, 0, 1.4, {
      at: [0.9, 0.2, 0.3],
      scale: [0.8, 0.8, 0.8],
    }),
    part(sphere(0.28, 8, 6), 0xff7aa8, { at: [0.2, 1.3, 0.1] }),
    part(sphere(0.2, 8, 6), 0xffb347, { at: [-0.6, 1.05, 0.3] }),
    part(cyl(0.09, 0.14, 0.5, 6), 0xb57aff, { at: [0.8, 1.0, 0.2] }),
    part(cyl(0.08, 0.12, 0.4, 6), 0x5fe0c8, { at: [-0.3, 1.25, -0.3] }),
  ]);
}

/** A striped road barrier, 2 m long along x. */
function buildBarrier(): G {
  const parts: G[] = [
    part(box(0.1, 0.9, 0.1), 0x6c7178, { at: [-0.85, 0.45, 0] }),
    part(box(0.1, 0.9, 0.1), 0x6c7178, { at: [0.85, 0.45, 0] }),
    part(box(0.4, 0.06, 0.4), 0x55595f, { at: [-0.85, 0.03, 0] }),
    part(box(0.4, 0.06, 0.4), 0x55595f, { at: [0.85, 0.03, 0] }),
  ];
  for (let i = 0; i < 6; i++) {
    parts.push(
      part(box(0.3, 0.26, 0.06), i % 2 === 0 ? 0xe8343f : 0xffffff, { at: [-0.75 + i * 0.3, 0.72, 0] }),
    );
  }
  parts.push(part(cyl(0.07, 0.07, 0.06, 8), 0xffa21f, { at: [-0.85, 0.94, 0] }));
  return merge(parts);
}

export const BORDER_MODELS: Record<BorderKind, { build(): G; spacing: number; flat: boolean }> = {
  reef: { build: buildReefPiece, spacing: 2.6, flat: true },
  barrier: { build: buildBarrier, spacing: 2.0, flat: false },
};

/**
 * A decoration model: one or two meshes. A mesh with a `palette` gets a colour per item
 * (multiplying its vertex colours, so build it white); otherwise items vary in brightness.
 * `sway`: moves in the current like seaweed (see swayMod).
 */
export type DecorMesh = { build(): G; palette: readonly number[] | null; sway?: number };
export type DecorModel = { meshes: DecorMesh[] };

/** A grass blade: an open three-sided spike (no base, never seen from below). */
const blade = (r: number, h: number): G => new THREE.ConeGeometry(r, h, 3, 1, true);

function buildGrass(): G {
  const blades: G[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    blades.push(
      gradientPart(blade(0.05, 0.4), 0x3d8a33, 0x9bdc5f, 0, 0.42, {
        at: [Math.sin(a) * 0.06, 0.18, Math.cos(a) * 0.06],
        rot: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35],
      }),
    );
  }
  return merge(blades);
}

function buildFlowerStem(): G {
  return merge([
    part(cyl(0.015, 0.02, 0.34, 3), 0x3f9a3a, { at: [0, 0.17, 0] }),
    part(blade(0.03, 0.14), 0x4fae45, { at: [0.05, 0.1, 0], rot: [0, 0, -1.0] }),
    part(sphere(0.045, 6, 4), 0xffd23f, { at: [0, 0.37, 0] }),
  ]);
}

/** Five round petals as one flat shape, facing up, slightly cupped by two layers. */
function buildFlowerPetals(): G {
  const shape = new THREE.Shape();
  const petals = 5;
  for (let i = 0; i <= petals * 4; i++) {
    const a = (i / (petals * 4)) * Math.PI * 2;
    const r = 0.06 + 0.06 * Math.abs(Math.sin((a * petals) / 2));
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return merge([
    part(new THREE.ShapeGeometry(shape, 1), 0xffffff, { at: [0, 0.355, 0], rot: [-Math.PI / 2, 0, 0] }),
    part(new THREE.ShapeGeometry(shape, 1), 0xe6e6e6, {
      at: [0, 0.35, 0],
      rot: [Math.PI / 2, 0, 0],
      scale: 0.9,
    }),
  ]);
}

function buildMushroom(): G {
  return merge([
    part(cyl(0.05, 0.065, 0.18, 7), 0xfff4e0, { at: [0, 0.09, 0] }),
    part(sphere(0.15, 8, 5), 0xe8392e, { at: [0, 0.17, 0], scale: [1, 0.7, 1] }),
    part(sphere(0.028, 5, 3), 0xffffff, { at: [0.07, 0.25, 0.04] }),
    part(sphere(0.024, 5, 3), 0xffffff, { at: [-0.06, 0.26, -0.03] }),
    part(sphere(0.022, 5, 3), 0xffffff, { at: [0.0, 0.27, -0.08] }),
    part(sphere(0.02, 5, 3), 0xffffff, { at: [-0.03, 0.24, 0.1] }),
  ]);
}

function buildSmallBush(): G {
  return merge(
    crown(
      [
        [0, 0.32, 0, 0.42],
        [0.32, 0.22, 0.1, 0.3],
        [-0.28, 0.24, -0.08, 0.32],
      ],
      0x2f8a3a,
      0x74cc5e,
      0,
      0.75,
    ),
  );
}

function buildPebble(): G {
  return merge([
    gradientPart(jitter(ico(0.16, 0), 0.04, 21), 0x8a8f96, 0xc9ccd2, 0, 0.18, {
      at: [0, 0.05, 0],
      scale: [1, 0.6, 1],
    }),
    gradientPart(jitter(ico(0.1, 0), 0.03, 23), 0x8a8f96, 0xc9ccd2, 0, 0.14, {
      at: [0.18, 0.03, 0.08],
      scale: [1, 0.6, 1],
    }),
  ]);
}

function buildSeaweed(): G {
  const parts: G[] = [];
  for (let i = 0; i < 4; i++) {
    parts.push(
      gradientPart(box(0.1, 0.3, 0.03), 0x2f7d4a, 0x8fd07a, 0, 1.1, {
        at: [Math.sin(i * 1.7) * 0.05, 0.15 + i * 0.26, 0],
        rot: [0, i * 0.6, Math.sin(i * 2.1) * 0.3],
      }),
    );
  }
  return merge(parts);
}

function buildShell(): G {
  const ribs: G[] = [];
  for (let i = 0; i < 5; i++) {
    const a = -0.8 + i * 0.4;
    ribs.push(
      part(sphere(1, 6, 4), 0xffffff, {
        at: [Math.sin(a) * 0.08, 0.04, Math.cos(a) * 0.08],
        scale: [0.04, 0.03, 0.1],
        rot: [0, a, 0],
      }),
    );
  }
  return merge(ribs);
}

function buildRubble(): G {
  return merge([
    gradientPart(jitter(box(0.3, 0.16, 0.24), 0.03, 31), 0x8a857b, 0xb3ad9f, 0, 0.16, { at: [0, 0.07, 0] }),
    gradientPart(jitter(box(0.18, 0.1, 0.16), 0.02, 33), 0x8a857b, 0xb3ad9f, 0, 0.1, {
      at: [0.22, 0.04, 0.12],
      rot: [0, 0.6, 0],
    }),
  ]);
}

function buildWeed(): G {
  const blades: G[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    blades.push(
      gradientPart(blade(0.04, 0.32), 0x7a7a3a, 0xc9c46a, 0, 0.34, {
        at: [Math.sin(a) * 0.05, 0.15, Math.cos(a) * 0.05],
        rot: [Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45],
      }),
    );
  }
  return merge(blades);
}

/** A starfish lying on the sand: five fat arms and little bumps. Built white; tinted. */
function buildStarfish(): G {
  const parts: G[] = [part(sphere(0.07, 8, 5), 0xffffff, { at: [0, 0.03, 0], scale: [1, 0.5, 1] })];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    parts.push(
      // An arm pointing out along +z, then turned to its place around the middle.
      part(cone(0.06, 0.2, 6), 0xffffff, {
        at: [0, 0.03, 0.1],
        rot: [Math.PI / 2, 0, 0],
        scale: [1, 1, 0.45],
      }).rotateY(a),
    );
    parts.push(part(sphere(0.014, 4, 3), 0xf0f0f0, { at: [Math.sin(a) * 0.08, 0.055, Math.cos(a) * 0.08] }));
  }
  return merge(parts);
}

/** A little coral sprig. Built white; tinted. */
function buildCoralBit(): G {
  return merge([
    part(cyl(0.035, 0.05, 0.32, 5), 0xf0f0f0, { at: [0, 0.16, 0] }),
    part(cyl(0.03, 0.04, 0.22, 5), 0xf0f0f0, { at: [0.07, 0.2, 0], rot: [0, 0, -0.6] }),
    part(cyl(0.03, 0.04, 0.2, 5), 0xf0f0f0, { at: [-0.06, 0.18, 0.03], rot: [0.3, 0, 0.6] }),
    part(sphere(0.05, 6, 4), 0xffffff, { at: [0, 0.33, 0] }),
    part(sphere(0.045, 6, 4), 0xffffff, { at: [0.13, 0.28, 0] }),
    part(sphere(0.045, 6, 4), 0xffffff, { at: [-0.12, 0.26, 0.06] }),
  ]);
}

/** Two loose bricks. Built light; tinted. */
function buildBrick(): G {
  return merge([
    part(box(0.24, 0.07, 0.12), 0xffffff, { at: [0, 0.035, 0] }),
    part(box(0.24, 0.07, 0.12), 0xe8e8e8, { at: [0.08, 0.06, 0.13], rot: [0.3, 0.7, 0.2] }),
  ]);
}

/** A traffic cone, fallen over or standing, orange with a white band. */
function buildCone(): G {
  return merge([
    part(box(0.36, 0.03, 0.36), 0xe0661f, { at: [0, 0.015, 0] }),
    part(cyl(0.035, 0.14, 0.42, 10), 0xff7a1f, { at: [0, 0.24, 0] }),
    part(cyl(0.085, 0.105, 0.08, 10), 0xffffff, { at: [0, 0.25, 0] }),
  ]);
}

const FLOWER_COLORS = [0xffffff, 0xffe14a, 0xff7fb0, 0xb98cff, 0xff5a5a, 0x7fc8ff];
const SHELL_COLORS = [0xffc9d9, 0xfff0c9, 0xffb38a, 0xe0c9ff];
const STARFISH_COLORS = [0xff8a3a, 0xff5a6a, 0xffc23a, 0xc06aff, 0xff6ab0];

/** Keyed by DecorKind, so a new decoration fails typecheck until it has a model. */
export const DECOR_MODELS: Record<DecorKind, DecorModel> = {
  grass: { meshes: [{ build: buildGrass, palette: null }] },
  flower: {
    meshes: [
      { build: buildFlowerStem, palette: null },
      { build: buildFlowerPetals, palette: FLOWER_COLORS },
    ],
  },
  mushroom: { meshes: [{ build: buildMushroom, palette: null }] },
  bush: { meshes: [{ build: buildSmallBush, palette: null }] },
  pebble: { meshes: [{ build: buildPebble, palette: null }] },
  seaweed: { meshes: [{ build: buildSeaweed, palette: null, sway: 0.18 }] },
  shell: { meshes: [{ build: buildShell, palette: SHELL_COLORS }] },
  starfish: { meshes: [{ build: buildStarfish, palette: STARFISH_COLORS }] },
  coralBit: { meshes: [{ build: buildCoralBit, palette: CORAL_COLORS }] },
  rubble: { meshes: [{ build: buildRubble, palette: null }] },
  weed: { meshes: [{ build: buildWeed, palette: null }] },
  brick: { meshes: [{ build: buildBrick, palette: BRICK_COLORS }] },
  cone: { meshes: [{ build: buildCone, palette: null }] },
};
