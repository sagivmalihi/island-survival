/**
 * Character models: chunky cartoon figures built from primitives, one look per outfit.
 * People share a body and change clothes and hair; animals are upright cartoon animals with
 * ears, tails, horns, manes and wings (cosmetic only: nothing here changes a rule).
 *
 * Each look is a set of merged, vertex-coloured parts that move separately (torso, head, arms,
 * legs, tail, wings). OUTFIT_LOOKS is keyed by OutfitId, so a new outfit fails typecheck
 * until it has a look here.
 *
 * Frame: the character faces +z, so its right hand is at -x. Every part is built around its
 * own pivot (see RIG); characterView.ts puts the pivots in place and animates them.
 */
import * as THREE from 'three';
import type { OutfitId, WeaponId } from '../sim';
import { weaponDef } from '../sim';
import { box, capsule, cone, cyl, merge, part, sphere, torus } from './geometry';
import type { V3 } from './geometry';

/** Pivot positions shared by every outfit. */
export const RIG = {
  /** Height of the hip joints (torso and leg pivots) above the ground. */
  hipY: 0.5,
  /** Leg pivots, sideways from the centre. */
  hipX: 0.13,
  /** Shoulder pivots, in the torso's frame. */
  shoulder: [0.31, 0.47] as const,
  /** Neck (head pivot), in the torso's frame. */
  neckY: 0.6,
  /** Where the hand is, in the arm's frame. */
  hand: [0, -0.36, 0.02] as V3,
  /** Tail root, in the torso's frame. */
  tail: [0, 0.08, -0.22] as V3,
  /** Wing roots (left; the right one is mirrored), in the torso's frame. */
  wing: [0.1, 0.45, -0.2] as V3,
} as const;

export type CharacterParts = {
  /** Height of the highest point (ears, horn, plume) above the ground, metres. */
  top: number;
  torso: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  armL: THREE.BufferGeometry;
  armR: THREE.BufferGeometry;
  legL: THREE.BufferGeometry;
  legR: THREE.BufferGeometry;
  tail: THREE.BufferGeometry | null;
  wingL: THREE.BufferGeometry | null;
  wingR: THREE.BufferGeometry | null;
};

export type OutfitLook = { build(): CharacterParts };

/** Head centre above the neck, and head radius: a big head is what makes it cute. */
const H = 0.36;
const R = 0.38;

const SKIN = 0xf6cba3;
const SKIN_DARK = 0xe9a982;
const EYE = 0x2b2024;
const WHITE = 0xffffff;
const CHEEK = 0xff97a6;
const MOUTH = 0x9b3a3a;

type G = THREE.BufferGeometry;

// ---------- faces ----------

function eyes(opts: { y?: number; spread?: number; size?: number; lashes?: boolean } = {}): G[] {
  const y = H + (opts.y ?? 0.02);
  const spread = opts.spread ?? 0.14;
  const size = opts.size ?? 1;
  const out: G[] = [];
  for (const side of [-1, 1]) {
    const x = side * spread;
    const z = Math.sqrt(Math.max(0, R * R - x * x - (y - H) * (y - H))) - 0.02;
    out.push(part(sphere(1, 12, 10), EYE, { at: [x, y, z], scale: [0.064 * size, 0.088 * size, 0.04] }));
    out.push(
      part(sphere(0.024 * size, 8, 6), WHITE, { at: [x + side * 0.018, y + 0.035 * size, z + 0.035] }),
    );
    if (opts.lashes === true) {
      for (const k of [-1, 0, 1]) {
        out.push(
          part(box(0.012, 0.06, 0.012), EYE, {
            at: [x + side * (0.04 + k * 0.022) * size, y + 0.085 * size, z + 0.01],
            rot: [0, 0, side * (0.5 + k * 0.35)],
          }),
        );
      }
    }
  }
  return out;
}

function cheeks(y = -0.1, spread = 0.22): G[] {
  return [-1, 1].map((side) => {
    const x = side * spread;
    const z = Math.sqrt(Math.max(0, R * R - x * x - y * y)) - 0.025;
    return part(sphere(1, 10, 8), CHEEK, { at: [x, H + y, z], scale: [0.065, 0.04, 0.03] });
  });
}

function smile(y = -0.13): G {
  return part(torus(0.065, 0.015, Math.PI, 10), MOUTH, { at: [0, H + y, 0.345], rot: [-0.35, 0, Math.PI] });
}

function humanHead(skin = SKIN): G[] {
  return [
    part(sphere(R, 20, 16), skin, { at: [0, H, 0] }),
    part(sphere(0.085, 10, 8), skin, { at: [-0.37, H - 0.02, 0], scale: [0.6, 1, 0.9] }),
    part(sphere(0.085, 10, 8), skin, { at: [0.37, H - 0.02, 0], scale: [0.6, 1, 0.9] }),
    part(sphere(0.045, 8, 6), SKIN_DARK, { at: [0, H - 0.05, 0.375] }),
    ...eyes(),
    ...cheeks(),
    smile(),
  ];
}

/** Hair covering the top and the back of the head, leaving the face free. */
function hairCap(color: number, backDepth: number): G[] {
  return [
    // Top cap with a fringe line at the forehead.
    part(new THREE.SphereGeometry(R + 0.03, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.36), color, {
      at: [0, H + 0.01, -0.01],
    }),
    // Back shell, from ear to ear behind the head.
    part(new THREE.SphereGeometry(R + 0.035, 20, 12, Math.PI, Math.PI, 0, Math.PI * backDepth), color, {
      at: [0, H, -0.005],
    }),
  ];
}

// ---------- bodies ----------

function bodyShape(color: number, scale: V3 = [0.3, 0.34, 0.25]): G {
  return part(sphere(1, 18, 14), color, { at: [0, 0.3, 0], scale });
}

function belly(color: number): G {
  return part(sphere(1, 14, 10), color, { at: [0, 0.27, 0.1], scale: [0.21, 0.26, 0.17] });
}

function arm(
  sleeve: number,
  hand: number,
  opts: { puff?: number; cuff?: number; handSize?: number } = {},
): G {
  const parts = [
    part(capsule(0.085, 0.2), sleeve, { at: [0, -0.16, 0] }),
    part(sphere(0.1 * (opts.handSize ?? 1), 12, 10), hand, { at: [0, -0.36, 0] }),
  ];
  if (opts.puff !== undefined) parts.push(part(sphere(0.125, 12, 10), opts.puff, { at: [0, -0.04, 0] }));
  if (opts.cuff !== undefined) parts.push(part(cyl(0.1, 0.1, 0.07, 12), opts.cuff, { at: [0, -0.27, 0] }));
  return merge(parts);
}

function leg(color: number, foot: number, opts: { sock?: number; sole?: number; footScale?: V3 } = {}): G {
  const parts = [
    part(capsule(0.1, 0.26), color, { at: [0, -0.2, 0] }),
    part(sphere(1, 12, 10), foot, { at: [0, -0.43, 0.045], scale: opts.footScale ?? [0.12, 0.085, 0.17] }),
  ];
  if (opts.sock !== undefined)
    parts.push(part(cyl(0.105, 0.105, 0.08, 12), opts.sock, { at: [0, -0.35, 0] }));
  if (opts.sole !== undefined) {
    parts.push(part(cyl(1, 1, 1, 12), opts.sole, { at: [0, -0.49, 0.045], scale: [0.115, 0.03, 0.165] }));
  }
  return merge(parts);
}

/** Spheres along a smooth curve: tails. `color(i)` picks each bead's colour. */
function tube(
  points: readonly V3[],
  beads: number,
  radius: (t: number) => number,
  color: (i: number) => number,
): G[] {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const out: G[] = [];
  for (let i = 0; i < beads; i++) {
    const t = i / (beads - 1);
    const p = curve.getPoint(t);
    out.push(part(sphere(radius(t), 8, 6), color(i), { at: [p.x, p.y, p.z] }));
  }
  return out;
}

/** Same geometry for both sides (it is symmetric); disposal de-duplicates. */
function pair(g: G): { l: G; r: G } {
  return { l: g, r: g };
}

function parts(
  torso: G[],
  head: G[],
  arms: { l: G; r: G },
  legs: { l: G; r: G },
  extra: { tail?: G[]; wing?: (side: 1 | -1) => G } = {},
): CharacterParts {
  const headGeometry = merge(head);
  const torsoGeometry = merge(torso);
  const headTop = headGeometry.boundingBox?.max.y ?? H + R;
  const torsoTop = torsoGeometry.boundingBox?.max.y ?? 0;
  return {
    top: RIG.hipY + Math.max(RIG.neckY + headTop, torsoTop),
    torso: torsoGeometry,
    head: headGeometry,
    armL: arms.l,
    armR: arms.r,
    legL: legs.l,
    legR: legs.r,
    tail: extra.tail === undefined ? null : merge(extra.tail),
    wingL: extra.wing === undefined ? null : extra.wing(1),
    wingR: extra.wing === undefined ? null : extra.wing(-1),
  };
}

// ---------- people ----------

const DRESS = {
  dress: 0xff6fae,
  light: 0xffd3e7,
  ribbon: 0xffffff,
  hair: 0x8a4a28,
  bow: 0xff3d8b,
  shoe: 0xd8336e,
};

function buildDress(): CharacterParts {
  const torso = [
    part(sphere(1, 18, 14), DRESS.dress, { at: [0, 0.33, 0], scale: [0.28, 0.3, 0.235] }),
    // Flared skirt over the upper legs, with a light hem.
    part(cyl(0.27, 0.5, 0.42, 18), DRESS.dress, { at: [0, 0.02, 0] }),
    part(torus(0.49, 0.04, Math.PI * 2, 24), DRESS.light, { at: [0, -0.18, 0], rot: [Math.PI / 2, 0, 0] }),
    part(torus(0.27, 0.04, Math.PI * 2, 20), DRESS.ribbon, { at: [0, 0.22, 0], rot: [Math.PI / 2, 0, 0] }),
    // Ribbon bow at the back of the waist.
    part(sphere(1, 10, 8), DRESS.ribbon, { at: [0.08, 0.24, -0.27], scale: [0.09, 0.06, 0.04] }),
    part(sphere(1, 10, 8), DRESS.ribbon, { at: [-0.08, 0.24, -0.27], scale: [0.09, 0.06, 0.04] }),
    part(torus(0.12, 0.03, Math.PI * 2, 14), DRESS.ribbon, { at: [0, 0.6, 0], rot: [Math.PI / 2, 0, 0] }),
  ];
  const head = [
    ...humanHead(),
    ...hairCap(DRESS.hair, 0.72),
    // Long hair down the back.
    part(sphere(1, 16, 12), DRESS.hair, { at: [0, H - 0.3, -0.2], scale: [0.34, 0.42, 0.19] }),
    part(sphere(1, 12, 10), DRESS.hair, { at: [0, H - 0.6, -0.22], scale: [0.25, 0.18, 0.14] }),
    // Big bow on top.
    part(sphere(1, 12, 10), DRESS.bow, {
      at: [0.13, H + 0.36, -0.12],
      scale: [0.14, 0.1, 0.06],
      rot: [0.5, 0, -0.3],
    }),
    part(sphere(1, 12, 10), DRESS.bow, {
      at: [-0.13, H + 0.36, -0.12],
      scale: [0.14, 0.1, 0.06],
      rot: [0.5, 0, 0.3],
    }),
    part(sphere(0.06, 10, 8), DRESS.bow, { at: [0, H + 0.36, -0.13] }),
  ];
  const armGeo = arm(SKIN, SKIN, { puff: DRESS.dress, handSize: 0.95 });
  const legGeo = leg(SKIN, DRESS.shoe, { sock: WHITE });
  return parts(torso, head, pair(armGeo), pair(legGeo));
}

const CASUAL = {
  shirt: 0x2f9bff,
  stripe: 0xffd23f,
  jeans: 0x3a59b0,
  belt: 0x6b4226,
  hair: 0x4a2c1d,
  shoe: 0xffffff,
};
const BACKPACK = { bag: 0xff8a2a, flap: 0xffb35c };

function buildPantsShirt(): CharacterParts {
  const torso = [
    bodyShape(CASUAL.shirt, [0.3, 0.3, 0.25]),
    part(cyl(0.3, 0.3, 0.08, 18), CASUAL.stripe, { at: [0, 0.36, 0], scale: [1, 1, 0.83] }),
    part(sphere(1, 16, 10), CASUAL.jeans, { at: [0, 0.04, 0], scale: [0.285, 0.15, 0.235] }),
    part(torus(0.25, 0.03, Math.PI * 2, 20), CASUAL.belt, {
      at: [0, 0.13, 0],
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 0.85, 1],
    }),
    // Backpack, so the outfit reads from behind too.
    part(box(0.34, 0.36, 0.14), BACKPACK.bag, { at: [0, 0.33, -0.27] }),
    part(sphere(1, 12, 8), BACKPACK.flap, { at: [0, 0.47, -0.29], scale: [0.17, 0.07, 0.09] }),
    part(box(0.2, 0.1, 0.03), BACKPACK.flap, { at: [0, 0.24, -0.345] }),
  ];
  const tufts: G[] = [];
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45;
    tufts.push(
      part(cone(0.08, 0.2, 6), CASUAL.hair, {
        at: [Math.sin(a) * 0.2, H + 0.36, -0.05 + Math.cos(a) * 0.08],
        rot: [-0.6, 0, -a * 0.6],
      }),
    );
  }
  const head = [...humanHead(), ...hairCap(CASUAL.hair, 0.6), ...tufts];
  const armGeo = arm(SKIN, SKIN, { puff: CASUAL.shirt });
  const legGeo = leg(CASUAL.jeans, CASUAL.shoe, { sole: 0xff4a4a });
  return parts(torso, head, pair(armGeo), pair(legGeo));
}

const KNIGHT = { steel: 0xc9d2de, dark: 0x8793a3, tabard: 0x2a6bd1, gold: 0xf2c230, plume: 0xe8343f };

function buildKnight(): CharacterParts {
  const torso = [
    bodyShape(KNIGHT.steel, [0.31, 0.33, 0.26]),
    // Blue tabard front and back with a gold cross.
    part(box(0.36, 0.5, 0.04), KNIGHT.tabard, { at: [0, 0.2, 0.235], rot: [-0.12, 0, 0] }),
    part(box(0.36, 0.5, 0.04), KNIGHT.tabard, { at: [0, 0.2, -0.235], rot: [0.12, 0, 0] }),
    part(box(0.07, 0.3, 0.02), KNIGHT.gold, { at: [0, 0.26, 0.262], rot: [-0.12, 0, 0] }),
    part(box(0.22, 0.07, 0.02), KNIGHT.gold, { at: [0, 0.31, 0.258], rot: [-0.12, 0, 0] }),
    part(torus(0.262, 0.035, Math.PI * 2, 20), KNIGHT.gold, {
      at: [0, 0.12, 0],
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 0.86, 1],
    }),
    // Round shield on the back.
    part(cyl(0.3, 0.3, 0.06, 20), KNIGHT.tabard, { at: [0, 0.32, -0.33], rot: [Math.PI / 2, 0, 0] }),
    part(torus(0.3, 0.035, Math.PI * 2, 24), KNIGHT.gold, { at: [0, 0.32, -0.36] }),
    part(sphere(0.07, 10, 8), KNIGHT.gold, { at: [0, 0.32, -0.37] }),
    part(box(0.05, 0.4, 0.02), KNIGHT.gold, { at: [0, 0.32, -0.365] }),
    part(box(0.4, 0.05, 0.02), KNIGHT.gold, { at: [0, 0.32, -0.365] }),
  ];
  const plume: G[] = [];
  for (let i = 0; i < 4; i++) {
    plume.push(
      part(sphere(1, 10, 8), KNIGHT.plume, {
        at: [0, H + 0.44 - i * 0.07, -0.02 - i * 0.12],
        scale: [0.06, 0.1 - i * 0.012, 0.1],
      }),
    );
  }
  const head = [
    ...humanHead(),
    // Helmet with an open face, a rim and a nose guard.
    part(new THREE.SphereGeometry(R + 0.04, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.4), KNIGHT.steel, {
      at: [0, H + 0.005, 0],
    }),
    part(new THREE.SphereGeometry(R + 0.045, 20, 12, Math.PI, Math.PI, 0, Math.PI * 0.78), KNIGHT.steel, {
      at: [0, H, 0],
    }),
    part(torus(R + 0.03, 0.03, Math.PI * 2, 28), KNIGHT.dark, {
      at: [0, H + 0.11, 0],
      rot: [Math.PI / 2 - 0.12, 0, 0],
    }),
    part(cyl(0.05, 0.07, 0.08, 10), KNIGHT.gold, { at: [0, H + 0.42, 0] }),
    ...plume,
  ];
  const armGeo = arm(KNIGHT.steel, KNIGHT.dark, { puff: KNIGHT.dark });
  const legGeo = leg(KNIGHT.steel, KNIGHT.dark, { sock: KNIGHT.dark });
  return parts(torso, head, pair(armGeo), pair(legGeo));
}

// ---------- animals ----------

function animalArm(fur: number, paw: number): G {
  return arm(fur, paw, { handSize: 1.05 });
}

function animalLeg(fur: number, paw: number): G {
  return leg(fur, paw, { footScale: [0.13, 0.09, 0.16] });
}

function ears(
  color: number,
  inner: number,
  o: { x: number; y: number; z: number; r: number; h: number; tilt: number },
): G[] {
  const out: G[] = [];
  for (const side of [-1, 1]) {
    out.push(
      part(cone(o.r, o.h, 8), color, { at: [side * o.x, H + o.y, o.z], rot: [-0.1, 0, -side * o.tilt] }),
    );
    out.push(
      part(cone(o.r * 0.6, o.h * 0.7, 8), inner, {
        at: [side * o.x * 0.98, H + o.y - o.h * 0.08, o.z + o.r * 0.45],
        rot: [-0.1, 0, -side * o.tilt],
      }),
    );
  }
  return out;
}

const WOLF = { fur: 0x8e97a3, light: 0xeef1f4, dark: 0x5c6470, nose: 0x22252b, inner: 0xe2b9c2 };

function buildWolf(): CharacterParts {
  const torso = [
    bodyShape(WOLF.fur),
    belly(WOLF.light),
    part(sphere(1, 14, 10), WOLF.dark, { at: [0, 0.4, -0.11], scale: [0.2, 0.22, 0.15] }),
    // Fluffy chest ruff.
    part(sphere(1, 12, 10), WOLF.light, { at: [0, 0.55, 0.1], scale: [0.2, 0.1, 0.12] }),
  ];
  const head = [
    part(sphere(R, 20, 16), WOLF.fur, { at: [0, H, 0] }),
    // Fluffy cheeks sticking out sideways.
    part(cone(0.1, 0.22, 6), WOLF.light, { at: [0.33, H - 0.12, 0.08], rot: [0, 0, -Math.PI / 2 - 0.35] }),
    part(cone(0.1, 0.22, 6), WOLF.light, { at: [-0.33, H - 0.12, 0.08], rot: [0, 0, Math.PI / 2 + 0.35] }),
    part(sphere(1, 12, 10), WOLF.light, { at: [0.17, H - 0.12, 0.2], scale: [0.13, 0.11, 0.13] }),
    part(sphere(1, 12, 10), WOLF.light, { at: [-0.17, H - 0.12, 0.2], scale: [0.13, 0.11, 0.13] }),
    // A long snout with a black nose.
    part(sphere(1, 14, 10), WOLF.light, { at: [0, H - 0.1, 0.36], scale: [0.14, 0.11, 0.25] }),
    part(sphere(1, 10, 8), WOLF.nose, { at: [0, H - 0.04, 0.6], scale: [0.065, 0.05, 0.045] }),
    ...ears(WOLF.fur, WOLF.inner, { x: 0.2, y: 0.34, z: -0.02, r: 0.12, h: 0.34, tilt: 0.22 }),
    ...eyes({ y: 0.09, spread: 0.15 }),
  ];
  // A big bushy tail sweeping out to the side and up, white at the tip: reads from behind.
  const tail = tube(
    [
      [0, 0, -0.06],
      [0.06, 0.02, -0.26],
      [0.17, 0.14, -0.4],
      [0.27, 0.33, -0.42],
      [0.3, 0.5, -0.36],
    ],
    14,
    (t) => 0.075 + 0.085 * Math.sin(Math.PI * Math.min(1, t * 1.15)),
    (i) => (i >= 11 ? WOLF.light : i >= 4 && i <= 7 ? WOLF.dark : WOLF.fur),
  );
  return parts(torso, head, pair(animalArm(WOLF.fur, WOLF.light)), pair(animalLeg(WOLF.fur, WOLF.dark)), {
    tail,
  });
}

const CAT = { fur: 0xf5a142, stripe: 0xd2701c, light: 0xfff4e2, pink: 0xff8fb1, whisker: 0x5a3a2a };

function buildCat(): CharacterParts {
  // Tabby stripes across the back.
  const backStripes = [0.46, 0.33, 0.2].map((y, i) =>
    part(sphere(1, 12, 6), CAT.stripe, {
      at: [0, y, -0.205 - (i === 1 ? 0.035 : 0.01)],
      scale: [0.2, 0.035, 0.07],
    }),
  );
  const torso = [bodyShape(CAT.fur), belly(CAT.light), ...backStripes];
  const whiskers: G[] = [];
  for (const side of [-1, 1]) {
    for (const k of [-1, 1]) {
      whiskers.push(
        part(box(0.2, 0.012, 0.012), CAT.whisker, {
          at: [side * 0.2, H - 0.09 + k * 0.025, 0.33],
          rot: [0, side * 0.25, side * k * 0.12],
        }),
      );
    }
  }
  const headStripes = [
    [0.17, -0.31, 0.5],
    [0.03, -0.37, 0.12],
    [-0.11, -0.36, -0.25],
  ].map(([y, z, tilt]) =>
    part(sphere(1, 12, 6), CAT.stripe, {
      at: [0, H + (y ?? 0), z ?? 0],
      scale: [0.2, 0.03, 0.07],
      rot: [tilt ?? 0, 0, 0],
    }),
  );
  const head = [
    part(sphere(R, 20, 16), CAT.fur, { at: [0, H, 0], scale: [1.08, 0.96, 1] }),
    part(sphere(1, 10, 8), CAT.stripe, {
      at: [0, H + 0.33, 0.08],
      scale: [0.04, 0.05, 0.12],
      rot: [0.6, 0, 0],
    }),
    part(sphere(1, 10, 8), CAT.stripe, {
      at: [0.1, H + 0.31, 0.08],
      scale: [0.03, 0.05, 0.1],
      rot: [0.6, 0, -0.3],
    }),
    part(sphere(1, 10, 8), CAT.stripe, {
      at: [-0.1, H + 0.31, 0.08],
      scale: [0.03, 0.05, 0.1],
      rot: [0.6, 0, 0.3],
    }),
    ...headStripes,
    part(sphere(0.085, 12, 10), CAT.light, { at: [0.065, H - 0.1, 0.33] }),
    part(sphere(0.085, 12, 10), CAT.light, { at: [-0.065, H - 0.1, 0.33] }),
    part(cone(0.04, 0.05, 3), CAT.pink, { at: [0, H - 0.04, 0.385], rot: [Math.PI / 2 + 0.3, 0, Math.PI] }),
    ...whiskers,
    ...ears(CAT.fur, CAT.pink, { x: 0.22, y: 0.29, z: 0, r: 0.13, h: 0.22, tilt: 0.3 }),
    ...eyes({ y: 0.05, spread: 0.15, size: 1.08 }),
  ];
  // A long tail curling up behind, striped, with a dark tip.
  const tail = tube(
    [
      [0, 0, -0.06],
      [-0.05, 0.0, -0.3],
      [-0.16, 0.12, -0.46],
      [-0.28, 0.34, -0.5],
      [-0.33, 0.56, -0.42],
      [-0.26, 0.68, -0.32],
    ],
    16,
    (t) => 0.072 - t * 0.012,
    (i) => (i >= 14 ? CAT.stripe : Math.floor(i / 3) % 2 === 1 ? CAT.stripe : CAT.fur),
  );
  return parts(torso, head, pair(animalArm(CAT.fur, CAT.light)), pair(animalLeg(CAT.fur, CAT.light)), {
    tail,
  });
}

const DRAGON = {
  green: 0x4cc35a,
  dark: 0x2f9446,
  snout: 0x7ad885,
  belly: 0xf6dd6b,
  spike: 0xff8a3d,
  horn: 0xfff1cc,
  wing: 0xa47bf0,
};

function dragonWing(side: 1 | -1): G {
  const pts: [number, number][] = [
    [0, 0],
    [0.12, 0.22],
    [0.34, 0.4],
    [0.6, 0.44],
    [0.52, 0.2],
    [0.42, 0.26],
    [0.34, 0.04],
    [0.24, 0.12],
    [0.12, -0.1],
  ];
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * side, y)));
  const membrane = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
  return merge([
    part(membrane, DRAGON.wing, { at: [0, 0, -0.015], rot: [0, 0.55 * side, 0] }),
    part(capsule(0.03, 0.5, 6), DRAGON.dark, {
      at: [side * 0.25, 0.25, -0.14],
      rot: [0, 0.55 * side, -side * 0.95],
    }),
  ]);
}

function buildDragon(): CharacterParts {
  const spikes: G[] = [];
  for (let i = 0; i < 3; i++) {
    spikes.push(
      part(cone(0.07, 0.16, 6), DRAGON.spike, {
        at: [0, 0.5 - i * 0.17, -0.22 - (i === 1 ? 0.03 : 0)],
        rot: [-1.1, 0, 0],
      }),
    );
  }
  const torso = [
    bodyShape(DRAGON.green),
    // Segmented belly plates.
    ...[0.1, 0.24, 0.38].map((y, i) =>
      part(sphere(1, 14, 8), i === 1 ? DRAGON.belly : 0xf0d058, {
        at: [0, y, 0.16 + (i === 1 ? 0.03 : 0.015)],
        scale: [0.19 - Math.abs(i - 1) * 0.02, 0.085, 0.11],
      }),
    ),
    ...spikes,
  ];
  const head = [
    part(sphere(R, 20, 16), DRAGON.green, { at: [0, H, 0] }),
    part(sphere(1, 14, 10), DRAGON.snout, { at: [0, H - 0.09, 0.29], scale: [0.23, 0.15, 0.17] }),
    part(sphere(0.025, 8, 6), DRAGON.dark, { at: [0.07, H - 0.03, 0.45] }),
    part(sphere(0.025, 8, 6), DRAGON.dark, { at: [-0.07, H - 0.03, 0.45] }),
    part(cone(0.06, 0.24, 8), DRAGON.horn, { at: [0.16, H + 0.34, -0.1], rot: [-0.55, 0, -0.3] }),
    part(cone(0.06, 0.24, 8), DRAGON.horn, { at: [-0.16, H + 0.34, -0.1], rot: [-0.55, 0, 0.3] }),
    part(cone(0.07, 0.15, 6), DRAGON.spike, { at: [0, H + 0.38, -0.08], rot: [-0.5, 0, 0] }),
    part(cone(0.07, 0.15, 6), DRAGON.spike, { at: [0, H + 0.26, -0.3], rot: [-1.1, 0, 0] }),
    part(cone(0.06, 0.13, 6), DRAGON.spike, { at: [0, H + 0.06, -0.39], rot: [-1.5, 0, 0] }),
    ...eyes({ y: 0.09, spread: 0.15 }),
    ...cheeks(-0.05, 0.25),
  ];
  // A thick tapering tail sweeping back and down, spikes on top, a spade at the tip.
  const tailDir = -(Math.PI / 2 + 0.45);
  const tail = [
    part(sphere(0.17, 12, 10), DRAGON.green, { at: [0, -0.02, -0.08] }),
    part(cone(0.17, 0.78, 12), DRAGON.green, { at: [0, -0.17, -0.4], rot: [tailDir, 0, 0] }),
    part(cone(0.065, 0.15, 6), DRAGON.spike, { at: [0, 0.02, -0.3], rot: [-1.0, 0, 0] }),
    part(cone(0.05, 0.12, 6), DRAGON.spike, { at: [0, -0.1, -0.5], rot: [-1.0, 0, 0] }),
    part(cone(0.13, 0.22, 4), DRAGON.spike, {
      at: [0, -0.37, -0.8],
      rot: [tailDir, Math.PI / 4, 0],
      scale: [1, 1, 0.35],
    }),
  ];
  return parts(
    torso,
    head,
    pair(animalArm(DRAGON.green, DRAGON.snout)),
    pair(animalLeg(DRAGON.green, DRAGON.dark)),
    {
      tail,
      wing: dragonWing,
    },
  );
}

const UNICORN = {
  white: 0xfdfbff,
  shade: 0xefe6fb,
  muzzle: 0xffd9ea,
  nostril: 0xf0a3c4,
  hoof: 0xc6a8ff,
  horn: 0xffd24a,
  hornStripe: 0xfff6c9,
  inner: 0xffb7d5,
};
const RAINBOW = [0xff5a5f, 0xffa53a, 0xffe14a, 0x5fd16b, 0x4fb3ff, 0xa66bff];

function buildUnicorn(): CharacterParts {
  const torso = [bodyShape(UNICORN.white), belly(UNICORN.shade)];
  // Rainbow mane: six coloured strands side by side, flowing down the back of the head,
  // so from behind it reads as a rainbow. A colourful forelock on top.
  const mane: G[] = [];
  const flow = new THREE.CatmullRomCurve3(
    [
      [H + 0.36, -0.06],
      [H + 0.3, -0.24],
      [H + 0.12, -0.37],
      [H - 0.1, -0.39],
      [H - 0.32, -0.3],
    ].map(([y, z]) => new THREE.Vector3(0, y, z)),
  );
  const beads = 9;
  RAINBOW.forEach((color, s) => {
    const x = (s - (RAINBOW.length - 1) / 2) * 0.052;
    for (let k = 0; k < beads; k++) {
      const p = flow.getPoint(k / (beads - 1));
      const tangent = flow.getTangent(k / (beads - 1));
      const tilt = Math.atan2(-tangent.z, tangent.y);
      mane.push(
        part(sphere(1, 6, 5), color, {
          at: [x * (1 + k * 0.04), p.y, p.z],
          scale: [0.038, 0.09, 0.065],
          rot: [tilt, 0, 0],
        }),
      );
    }
  });
  mane.push(
    part(sphere(1, 10, 8), RAINBOW[0] ?? 0xff5a5f, {
      at: [0.05, H + 0.36, 0.1],
      scale: [0.08, 0.06, 0.1],
      rot: [0.4, 0, -0.3],
    }),
  );
  mane.push(
    part(sphere(1, 10, 8), RAINBOW[4] ?? 0x4fb3ff, {
      at: [-0.06, H + 0.37, 0.06],
      scale: [0.08, 0.06, 0.1],
      rot: [0.4, 0, 0.3],
    }),
  );
  const hornRings: G[] = [];
  for (let i = 0; i < 3; i++) {
    hornRings.push(
      part(torus(0.055 - i * 0.014, 0.013, Math.PI * 2, 10), UNICORN.hornStripe, {
        at: [0, H + 0.43 + i * 0.09, 0.15 + i * 0.03],
        rot: [Math.PI / 2 - 0.3, 0, 0],
      }),
    );
  }
  const head = [
    part(sphere(R, 20, 16), UNICORN.white, { at: [0, H, 0] }),
    part(sphere(1, 14, 10), UNICORN.muzzle, { at: [0, H - 0.12, 0.3], scale: [0.2, 0.15, 0.17] }),
    part(sphere(0.026, 8, 6), UNICORN.nostril, { at: [0.07, H - 0.1, 0.46] }),
    part(sphere(0.026, 8, 6), UNICORN.nostril, { at: [-0.07, H - 0.1, 0.46] }),
    part(cone(0.075, 0.42, 12), UNICORN.horn, { at: [0, H + 0.52, 0.17], rot: [0.3, 0, 0] }),
    ...hornRings,
    ...ears(UNICORN.white, UNICORN.inner, { x: 0.2, y: 0.3, z: -0.06, r: 0.08, h: 0.2, tilt: 0.35 }),
    ...mane,
    ...eyes({ y: 0.08, spread: 0.15, size: 1.1, lashes: true }),
    ...cheeks(-0.04, 0.25),
  ];
  // Rainbow tail: strands fanning out and flowing down.
  const tail: G[] = [];
  const tailFlow = new THREE.CatmullRomCurve3(
    [
      [0.02, -0.12],
      [0.06, -0.3],
      [-0.08, -0.4],
      [-0.3, -0.4],
    ].map(([y, z]) => new THREE.Vector3(0, y, z)),
  );
  RAINBOW.forEach((color, i) => {
    const x = (i - (RAINBOW.length - 1) / 2) * 0.042;
    for (let k = 0; k < 6; k++) {
      const p = tailFlow.getPoint(k / 5);
      tail.push(
        part(sphere(1, 6, 5), color, { at: [x * (1 + k * 0.25), p.y, p.z], scale: [0.04, 0.08, 0.08] }),
      );
    }
  });
  return parts(
    torso,
    head,
    pair(animalArm(UNICORN.white, UNICORN.hoof)),
    pair(leg(UNICORN.white, UNICORN.hoof)),
    {
      tail,
    },
  );
}

// PHASE2-PLACEHOLDER: a shop outfit drawn as a free outfit's model with its vertex colours
// multiplied by `tint`, until it gets a model of its own. Delete once nothing uses it.
function tinted(build: () => CharacterParts, tint: number): OutfitLook {
  return {
    build() {
      const p = build();
      const t = new THREE.Color(tint);
      // A pair of arms or legs may share one geometry: tint each geometry once.
      const geometries = new Set([p.torso, p.head, p.armL, p.armR, p.legL, p.legR, p.tail, p.wingL, p.wingR]);
      for (const g of geometries) {
        if (!g?.hasAttribute('color')) continue;
        const c = g.getAttribute('color');
        for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * t.r, c.getY(i) * t.g, c.getZ(i) * t.b);
      }
      return p;
    },
  };
}

export const OUTFIT_LOOKS: Record<OutfitId, OutfitLook> = {
  dress: { build: buildDress },
  pantsShirt: { build: buildPantsShirt },
  knight: { build: buildKnight },
  wolf: { build: buildWolf },
  cat: { build: buildCat },
  dragon: { build: buildDragon },
  unicorn: { build: buildUnicorn },
  princess: tinted(buildDress, 0xffd0ff), // PHASE2-PLACEHOLDER
  pirate: tinted(buildPantsShirt, 0xc08060), // PHASE2-PLACEHOLDER
  ninja: tinted(buildPantsShirt, 0x505060), // PHASE2-PLACEHOLDER
  astronaut: tinted(buildKnight, 0xf0f0ff), // PHASE2-PLACEHOLDER
  superhero: tinted(buildPantsShirt, 0xff6060), // PHASE2-PLACEHOLDER
  bunny: tinted(buildCat, 0xfff0f0), // PHASE2-PLACEHOLDER
  panda: tinted(buildCat, 0xb0b0b0), // PHASE2-PLACEHOLDER
  fox: tinted(buildWolf, 0xffa060), // PHASE2-PLACEHOLDER
  penguin: tinted(buildCat, 0x6070a0), // PHASE2-PLACEHOLDER
  lion: tinted(buildWolf, 0xffd070), // PHASE2-PLACEHOLDER
};

// ---------- weapons ----------

/**
 * Held weapon models by attack kind, so a weapon the sim adds is never invisible: a melee
 * weapon gets the sword, a shooting weapon a chunky generic launcher. Give a weapon its own
 * model by switching on its WeaponId here.
 */
// PHASE2-PLACEHOLDER: hammer, bow, wand, rifle and bazooka need their own models (a
// Record<WeaponId, ...> here would make typecheck catch the next weapon).
export function buildWeapon(weaponId: WeaponId): THREE.BufferGeometry {
  const kind = weaponDef(weaponId).attack.kind;
  switch (kind) {
    case 'melee':
      return buildSword();
    case 'projectile':
      return buildLauncher();
  }
}

function buildSword(): G {
  const blade = 0xe9f0f7;
  return merge([
    part(sphere(0.045, 10, 8), 0xf2c230, { at: [0, 0, -0.13] }),
    part(cyl(0.032, 0.032, 0.2, 8), 0x7a4a24, { at: [0, 0, -0.02], rot: [Math.PI / 2, 0, 0] }),
    part(box(0.28, 0.055, 0.06), 0xf2c230, { at: [0, 0, 0.09] }),
    part(box(0.095, 0.022, 0.64), blade, { at: [0, 0, 0.44] }),
    part(box(0.03, 0.026, 0.56), 0xb8c7d8, { at: [0, 0, 0.42] }),
    part(cone(0.068, 0.16, 4), blade, {
      at: [0, 0, 0.84],
      rot: [Math.PI / 2, Math.PI / 4, 0],
      scale: [1, 1, 0.33],
    }),
  ]);
}

function buildLauncher(): G {
  return merge([
    part(box(0.12, 0.14, 0.5), 0x5d6b7a, { at: [0, 0.02, 0.18] }),
    part(cyl(0.05, 0.05, 0.3, 10), 0x3c4652, { at: [0, 0.04, 0.5], rot: [Math.PI / 2, 0, 0] }),
    part(box(0.06, 0.16, 0.08), 0x8a5a2b, { at: [0, -0.08, 0.02] }),
    part(sphere(0.04, 8, 6), 0xffd23f, { at: [0, 0.12, 0.2] }),
  ]);
}
