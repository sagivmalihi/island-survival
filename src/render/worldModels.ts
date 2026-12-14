/**
 * Low-poly models for obstacles (trees, rocks, coral, buildings) and decoration (grass,
 * flowers, mushrooms...). Each model is one merged, vertex-coloured geometry, drawn with one
 * instanced mesh per model for the whole world. Built in the frame described by
 * MODEL_FRAMES in obstacleLooks.ts.
 */
import * as THREE from 'three';
import type { DecorKind } from './decor';
import { box, cone, cyl, gradientPart, ico, jitter, merge, part, sphere } from './geometry';
import type { ObstacleLookId } from './obstacleLooks';

type G = THREE.BufferGeometry;

export type ObstacleModel = {
  build(): G;
  /** Faceted (flat-shaded) look. */
  flat: boolean;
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

function buildCoral(): G {
  const branches: G[] = [];
  const pink = 0xff7a9c;
  const orange = 0xffa060;
  const arms: [number, number, number, number, number][] = [
    [0, 0, 0, 1.6, 0],
    [0.35, 0, 0.1, 1.2, -0.5],
    [-0.35, 0, -0.1, 1.3, 0.5],
    [0.1, 0, 0.4, 1.0, 0.4],
    [-0.15, 0, -0.45, 1.1, -0.4],
  ];
  arms.forEach(([x, , z, h, tilt], i) => {
    const color = i % 2 === 0 ? pink : orange;
    branches.push(part(cyl(0.1, 0.16, h, 7), color, { at: [x, h / 2, z], rot: [tilt * 0.5, 0, tilt] }));
    branches.push(
      part(sphere(0.18, 8, 6), color, {
        at: [x - Math.sin(tilt) * h * 0.5, h, z + Math.sin(tilt * 0.5) * h * 0.5],
      }),
    );
  });
  return merge([part(sphere(0.55, 10, 6), 0xd96a8a, { at: [0, 0.1, 0], scale: [1, 0.5, 1] }), ...branches]);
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

function buildBuilding(): G {
  const wall = 0xc4b49c;
  const dark = 0x3d4a57;
  const parts: G[] = [gradientPart(box(2, 1, 2), 0x9c8e7a, wall, 0, 1, { at: [0, 0.5, 0] })];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const y = 0.22 + row * 0.27;
      const t = -0.6 + col * 0.6;
      parts.push(part(box(0.3, 0.14, 0.04), dark, { at: [t, y, 1.01] }));
      parts.push(part(box(0.3, 0.14, 0.04), dark, { at: [t, y, -1.01] }));
      parts.push(part(box(0.04, 0.14, 0.3), dark, { at: [1.01, y, t] }));
      parts.push(part(box(0.04, 0.14, 0.3), dark, { at: [-1.01, y, t] }));
    }
  }
  parts.push(part(box(2.08, 0.04, 2.08), 0x8a7e6c, { at: [0, 1.0, 0] }));
  return merge(parts);
}

function buildRuin(): G {
  const wall = 0xb9a58c;
  return merge([
    gradientPart(box(2, 0.6, 2), 0x8f826f, wall, 0, 0.6, { at: [0, 0.3, 0] }),
    gradientPart(box(0.4, 0.5, 2), 0x8f826f, wall, 0.6, 1.1, { at: [-0.8, 0.85, 0] }),
    gradientPart(box(1.2, 0.4, 0.4), 0x8f826f, wall, 0.6, 1.0, { at: [0.2, 0.8, -0.8] }),
    rock(17, 0x7d7a73, 0xa8a49a, { at: [0.6, 0.65, 0.5], scale: [0.3, 0.2, 0.3] }),
  ]);
}

function buildPost(): G {
  return merge([
    part(cyl(0.22, 0.3, 0.25, 8), 0x55595f, { at: [0, 0.12, 0] }),
    part(cyl(0.09, 0.12, 2.8, 8), 0x6c7178, { at: [0, 1.5, 0] }),
    part(box(0.5, 0.08, 0.12), 0x6c7178, { at: [0.2, 2.9, 0] }),
    part(sphere(0.16, 8, 6), 0xfff1a8, { at: [0.42, 2.8, 0] }),
  ]);
}

/** Keyed by ObstacleLookId, so a new look fails typecheck until it has a model. */
export const OBSTACLE_MODELS: Record<ObstacleLookId, ObstacleModel> = {
  pine: { build: buildPine, flat: true },
  roundTree: { build: buildRoundTree, flat: true },
  fruitTree: { build: buildFruitTree, flat: true },
  bush: { build: buildBush, flat: true },
  boulder: { build: buildBoulder, flat: true },
  flatRock: { build: buildFlatRock, flat: true },
  seaRock: { build: buildSeaRock, flat: true },
  coral: { build: buildCoral, flat: false },
  kelp: { build: buildKelp, flat: true },
  building: { build: buildBuilding, flat: true },
  ruin: { build: buildRuin, flat: true },
  post: { build: buildPost, flat: false },
};

/**
 * A decoration model: one or two meshes. A mesh with a `palette` gets a colour per item
 * (multiplying its vertex colours, so build it white); otherwise items vary in brightness.
 */
export type DecorModel = { meshes: { build(): G; palette: readonly number[] | null }[] };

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

const FLOWER_COLORS = [0xffffff, 0xffe14a, 0xff7fb0, 0xb98cff, 0xff5a5a, 0x7fc8ff];
const SHELL_COLORS = [0xffc9d9, 0xfff0c9, 0xffb38a, 0xe0c9ff];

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
  seaweed: { meshes: [{ build: buildSeaweed, palette: null }] },
  shell: { meshes: [{ build: buildShell, palette: SHELL_COLORS }] },
  rubble: { meshes: [{ build: buildRubble, palette: null }] },
  weed: { meshes: [{ build: buildWeed, palette: null }] },
};
