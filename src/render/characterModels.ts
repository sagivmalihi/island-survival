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
import type { AttackStyle } from './animation';
import { box, capsule as baseCapsule, cone, cyl, merge, part, sphere as baseSphere, torus } from './geometry';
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

/**
 * Characters are small on screen and there can be a dozen of them: round parts use 80% of
 * the segments they were designed with (about a third fewer triangles, no visible facets).
 */
const DETAIL = 0.8;
const seg = (n: number, min: number): number => Math.max(min, Math.round(n * DETAIL));
const sphere = (r: number, w = 14, h = 10): G => baseSphere(r, seg(w, 6), seg(h, 4));
const capsule = (r: number, length: number, segments = 10): G => baseCapsule(r, length, seg(segments, 6));
/** Part of a sphere surface (hair, helmets), see THREE.SphereGeometry. */
const shell = (
  r: number,
  w: number,
  h: number,
  phiStart: number,
  phiLength: number,
  thetaStart: number,
  thetaLength: number,
): G => new THREE.SphereGeometry(r, seg(w, 6), seg(h, 3), phiStart, phiLength, thetaStart, thetaLength);

// ---------- faces ----------

function eyes(
  opts: {
    y?: number;
    spread?: number;
    size?: number;
    lashes?: boolean;
    whites?: boolean;
    push?: number;
  } = {},
): G[] {
  const y = H + (opts.y ?? 0.02);
  const spread = opts.spread ?? 0.14;
  const size = opts.size ?? 1;
  const out: G[] = [];
  for (const side of [-1, 1]) {
    const x = side * spread;
    const z = Math.sqrt(Math.max(0, R * R - x * x - (y - H) * (y - H))) - 0.02 + (opts.push ?? 0);
    if (opts.whites === true) {
      // A white rim, so the eye reads on dark fur or a dark mask.
      out.push(
        part(sphere(1, 12, 10), WHITE, { at: [x, y, z - 0.008], scale: [0.088 * size, 0.112 * size, 0.04] }),
      );
    }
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
    part(shell(R + 0.03, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.36), color, {
      at: [0, H + 0.01, -0.01],
    }),
    // Back shell, from ear to ear behind the head.
    part(shell(R + 0.035, 20, 12, Math.PI, Math.PI, 0, Math.PI * backDepth), color, {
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
    part(shell(R + 0.04, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.4), KNIGHT.steel, {
      at: [0, H + 0.005, 0],
    }),
    part(shell(R + 0.045, 20, 12, Math.PI, Math.PI, 0, Math.PI * 0.78), KNIGHT.steel, {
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

// ---------- shop outfits: people ----------

/**
 * Horizontal bands around an ellipsoid body (centre y `cy`, radii rx, ry, rz), like the
 * stripes of a shirt: one thin ring per y in `ys`, coloured `color`.
 */
function bands(color: number, ys: readonly number[], cy: number, rx: number, ry: number, rz: number): G[] {
  return ys.map((y) => {
    const k = Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2));
    const r = rx * k + 0.008;
    return part(cyl(r, r, 0.055, 18), color, { at: [0, y, 0], scale: [1, 1, (rz * k + 0.008) / r] });
  });
}

/** The same surface facing the other way (the inside of a cape). */
function flipFaces(g: G): G {
  const pos = g.getAttribute('position');
  const normal = g.getAttribute('normal');
  for (let i = 0; i + 2 < pos.count; i += 3) {
    for (const attr of [pos, normal]) {
      const x = attr.getX(i + 1);
      const y = attr.getY(i + 1);
      const z = attr.getZ(i + 1);
      attr.setXYZ(i + 1, attr.getX(i + 2), attr.getY(i + 2), attr.getZ(i + 2));
      attr.setXYZ(i + 2, x, y, z);
    }
  }
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  return g;
}

/** A five-pointed star in the xy-plane, `depth` thick, centred on the origin. */
function starShape(outer: number, inner: number, depth: number): G {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

const PRINCESS = {
  gown: 0xa970f0,
  light: 0xe0c4ff,
  trim: 0xffd23f,
  hair: 0xffd76a,
  hairDark: 0xf2b84a,
  crown: 0xffc928,
  ruby: 0xff3d6e,
  sapphire: 0x3dc2ff,
};

function buildPrincess(): CharacterParts {
  const torso = [
    part(sphere(1, 18, 14), PRINCESS.gown, { at: [0, 0.34, 0], scale: [0.27, 0.29, 0.23] }),
    // A ball gown down to the floor, with a ruffle, a gold hem and a light front panel.
    part(cyl(0.25, 0.6, 0.68, 22), PRINCESS.gown, { at: [0, -0.14, 0] }),
    part(new THREE.CylinderGeometry(0.262, 0.612, 0.66, 10, 1, false, -0.42, 0.84), PRINCESS.light, {
      at: [0, -0.14, 0],
    }),
    part(torus(0.44, 0.05, Math.PI * 2, 24), PRINCESS.light, { at: [0, -0.16, 0], rot: [Math.PI / 2, 0, 0] }),
    part(torus(0.6, 0.04, Math.PI * 2, 28), PRINCESS.trim, { at: [0, -0.47, 0], rot: [Math.PI / 2, 0, 0] }),
    part(torus(0.255, 0.035, Math.PI * 2, 20), PRINCESS.trim, { at: [0, 0.2, 0], rot: [Math.PI / 2, 0, 0] }),
    // Necklace with a ruby.
    part(torus(0.15, 0.022, Math.PI * 2, 16), PRINCESS.trim, {
      at: [0, 0.56, 0.03],
      rot: [Math.PI / 2 - 0.45, 0, 0],
    }),
    part(sphere(0.04, 10, 8), PRINCESS.ruby, { at: [0, 0.47, 0.19] }),
    // A big bow at the back of the waist.
    part(sphere(1, 10, 8), PRINCESS.light, {
      at: [0.1, 0.24, -0.25],
      scale: [0.11, 0.07, 0.05],
      rot: [0, 0, 0.3],
    }),
    part(sphere(1, 10, 8), PRINCESS.light, {
      at: [-0.1, 0.24, -0.25],
      scale: [0.11, 0.07, 0.05],
      rot: [0, 0, -0.3],
    }),
    part(sphere(0.05, 8, 6), PRINCESS.trim, { at: [0, 0.24, -0.26] }),
  ];
  // A crown: a gold band with five points, jewels in front.
  const crown: G[] = [
    part(cyl(0.2, 0.18, 0.1, 16), PRINCESS.crown, { at: [0, H + 0.36, 0], rot: [-0.15, 0, 0] }),
  ];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    crown.push(
      part(cone(0.05, 0.13, 6), PRINCESS.crown, {
        at: [Math.sin(a) * 0.18, H + 0.46 - Math.cos(a) * 0.03, Math.cos(a) * 0.18 - 0.01],
        rot: [-0.15, 0, 0],
      }),
    );
    crown.push(
      part(sphere(0.026, 8, 6), i % 2 === 0 ? PRINCESS.ruby : PRINCESS.sapphire, {
        at: [Math.sin(a) * 0.18, H + 0.53 - Math.cos(a) * 0.035, Math.cos(a) * 0.18 - 0.015],
      }),
    );
  }
  crown.push(part(sphere(0.045, 10, 8), PRINCESS.sapphire, { at: [0, H + 0.36, 0.2] }));
  // Long golden hair: down the back to the waist, and a lock over each shoulder.
  const hair: G[] = [...hairCap(PRINCESS.hair, 0.75)];
  for (let i = 0; i < 4; i++) {
    hair.push(
      part(sphere(1, 14, 10), i % 2 === 0 ? PRINCESS.hair : PRINCESS.hairDark, {
        at: [0, H - 0.2 - i * 0.2, -0.22 - i * 0.03],
        scale: [0.36 - i * 0.03, 0.2, 0.17],
      }),
    );
  }
  for (const side of [-1, 1]) {
    hair.push(
      part(sphere(1, 10, 8), PRINCESS.hair, { at: [side * 0.33, H - 0.25, 0.02], scale: [0.09, 0.24, 0.09] }),
    );
  }
  const head = [...humanHead(), ...hair, ...crown];
  const armGeo = arm(SKIN, SKIN, { puff: PRINCESS.light, handSize: 0.95 });
  const legGeo = leg(SKIN, PRINCESS.trim, { sock: WHITE });
  return parts(torso, head, pair(armGeo), pair(legGeo));
}

const PIRATE = {
  white: 0xfdfbf6,
  red: 0xe23a3a,
  pants: 0x6b4a2e,
  sash: 0xffb020,
  boot: 0x2b2024,
  hat: 0x2b2731,
  gold: 0xf2c230,
  patch: 0x1d1d22,
  hair: 0x5a3420,
  parrot: 0x3fbf4f,
  parrotHead: 0xff4a3d,
  beak: 0xffc21a,
};

function stripedArm(): G {
  return merge([
    part(capsule(0.085, 0.2), PIRATE.white, { at: [0, -0.16, 0] }),
    part(cyl(0.089, 0.089, 0.045, 10), PIRATE.red, { at: [0, -0.1, 0] }),
    part(cyl(0.089, 0.089, 0.045, 10), PIRATE.red, { at: [0, -0.2, 0] }),
    part(sphere(0.125, 12, 10), PIRATE.white, { at: [0, -0.04, 0] }),
    part(sphere(0.1, 12, 10), SKIN, { at: [0, -0.36, 0] }),
  ]);
}

function buildPirate(): CharacterParts {
  const torso = [
    bodyShape(PIRATE.white, [0.3, 0.32, 0.25]),
    ...bands(PIRATE.red, [0.2, 0.32, 0.44, 0.55], 0.3, 0.3, 0.32, 0.25),
    part(sphere(1, 16, 10), PIRATE.pants, { at: [0, 0.04, 0], scale: [0.285, 0.15, 0.235] }),
    // A yellow sash with its knot and tails on the left hip.
    part(torus(0.255, 0.045, Math.PI * 2, 20), PIRATE.sash, {
      at: [0, 0.12, 0],
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 0.85, 1],
    }),
    part(sphere(0.06, 8, 6), PIRATE.sash, { at: [0.22, 0.11, 0.1] }),
    part(box(0.06, 0.2, 0.03), PIRATE.sash, { at: [0.25, 0.0, 0.1], rot: [0, 0, 0.25] }),
    part(box(0.06, 0.16, 0.03), PIRATE.sash, { at: [0.2, -0.01, 0.13], rot: [0, 0, -0.15] }),
    // A parrot on the left shoulder.
    part(sphere(1, 10, 8), PIRATE.parrot, { at: [0.3, 0.72, -0.02], scale: [0.08, 0.11, 0.09] }),
    part(sphere(0.075, 10, 8), PIRATE.parrotHead, { at: [0.3, 0.86, 0.01] }),
    part(cone(0.03, 0.07, 6), PIRATE.beak, { at: [0.3, 0.85, 0.09], rot: [Math.PI / 2 + 0.4, 0, 0] }),
    part(sphere(0.016, 6, 4), EYE, { at: [0.355, 0.88, 0.04] }),
    part(sphere(0.016, 6, 4), EYE, { at: [0.245, 0.88, 0.04] }),
    part(box(0.06, 0.16, 0.02), 0x2f7bff, { at: [0.3, 0.63, -0.1], rot: [0.5, 0, 0] }),
    part(box(0.12, 0.05, 0.1), PIRATE.parrot, { at: [0.36, 0.74, -0.03], rot: [0, 0, -0.6] }),
  ];
  // A tricorn hat: a dark crown, the brim turned up on three sides, a gold edge, a skull.
  const hat: G[] = [
    part(shell(R + 0.06, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), PIRATE.hat, { at: [0, H + 0.02, 0] }),
    part(cyl(0.5, 0.5, 0.035, 20), PIRATE.hat, { at: [0, H + 0.2, 0] }),
  ];
  for (const a of [Math.PI / 3, -Math.PI / 3, Math.PI]) {
    hat.push(
      part(box(0.5, 0.2, 0.04), PIRATE.hat, {
        at: [Math.sin(a) * 0.42, H + 0.29, Math.cos(a) * 0.42],
        rot: [0, a, 0],
      }),
    );
    hat.push(
      part(box(0.52, 0.03, 0.05), PIRATE.gold, {
        at: [Math.sin(a) * 0.43, H + 0.395, Math.cos(a) * 0.43],
        rot: [0, a, 0],
      }),
    );
  }
  hat.push(
    part(sphere(0.07, 10, 8), WHITE, { at: [0, H + 0.33, 0.38], scale: [1, 0.95, 0.6] }),
    part(sphere(0.016, 6, 4), EYE, { at: [0.025, H + 0.335, 0.42] }),
    part(sphere(0.016, 6, 4), EYE, { at: [-0.025, H + 0.335, 0.42] }),
    part(box(0.17, 0.025, 0.02), WHITE, { at: [0, H + 0.25, 0.4], rot: [0, 0, 0.6] }),
    part(box(0.17, 0.025, 0.02), WHITE, { at: [0, H + 0.25, 0.4], rot: [0, 0, -0.6] }),
  );
  // An eye patch over the right eye, its strap round the head.
  const [rightEye, rightShine, leftEye, leftShine] = eyes();
  const face = [leftEye, leftShine].filter((g): g is G => g !== undefined);
  rightEye?.dispose();
  rightShine?.dispose();
  const head = [
    part(sphere(R, 20, 16), SKIN, { at: [0, H, 0] }),
    part(sphere(0.085, 10, 8), SKIN, { at: [-0.37, H - 0.02, 0], scale: [0.6, 1, 0.9] }),
    part(sphere(0.085, 10, 8), SKIN, { at: [0.37, H - 0.02, 0], scale: [0.6, 1, 0.9] }),
    part(sphere(0.045, 8, 6), SKIN_DARK, { at: [0, H - 0.05, 0.375] }),
    ...face,
    part(sphere(1, 12, 8), PIRATE.patch, { at: [-0.14, H + 0.03, 0.34], scale: [0.095, 0.095, 0.04] }),
    part(torus(R + 0.005, 0.014, Math.PI * 2, 28), PIRATE.patch, {
      at: [0, H + 0.06, 0],
      rot: [Math.PI / 2 + 0.25, -0.5, 0],
    }),
    ...cheeks(),
    smile(),
    // Hair at the back under the hat, and a gold earring.
    part(shell(R + 0.03, 18, 10, Math.PI, Math.PI, Math.PI * 0.3, Math.PI * 0.4), PIRATE.hair, {
      at: [0, H, 0],
    }),
    part(torus(0.035, 0.01, Math.PI * 2, 10), PIRATE.gold, {
      at: [0.38, H - 0.12, 0.02],
      rot: [0, Math.PI / 2, 0],
    }),
    ...hat,
  ];
  const legGeo = leg(PIRATE.pants, PIRATE.boot, { sock: PIRATE.boot });
  return parts(torso, head, pair(stripedArm()), pair(legGeo));
}

const NINJA = {
  suit: 0x2c3550,
  light: 0x3f4c6e,
  wrap: 0x8a95ab,
  band: 0xe8343f,
  sheath: 0x1c2030,
  gold: 0xf2c230,
};

function buildNinja(): CharacterParts {
  const torso = [
    bodyShape(NINJA.suit),
    // A crossed front, a red belt, and a sword on the back, its handle over the right shoulder.
    part(box(0.06, 0.4, 0.02), NINJA.light, { at: [0.04, 0.38, 0.245], rot: [-0.2, 0, -0.55] }),
    part(torus(0.262, 0.04, Math.PI * 2, 20), NINJA.band, {
      at: [0, 0.13, 0],
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 0.86, 1],
    }),
    part(box(0.09, 0.08, 0.05), NINJA.band, { at: [0, 0.13, 0.24] }),
    part(box(0.07, 0.86, 0.06), NINJA.sheath, { at: [-0.02, 0.4, -0.3], rot: [0, 0, 0.7] }),
    part(box(0.18, 0.03, 0.1), NINJA.gold, { at: [-0.29, 0.73, -0.3], rot: [0, 0, 0.7] }),
    part(cyl(0.035, 0.035, 0.26, 8), NINJA.band, { at: [-0.39, 0.84, -0.3], rot: [0, 0, 0.7] }),
    part(box(0.1, 0.1, 0.02), NINJA.light, { at: [0, 0.4, -0.255], rot: [0.15, 0, 0.7] }),
  ];
  // A hood over everything but a slit for the eyes; a red headband with tails behind.
  const slitTop = 1.2;
  const slitBottom = 1.8;
  const hood = (thetaStart: number, thetaLength: number): G =>
    part(shell(R + 0.02, 22, 8, 0, Math.PI * 2, thetaStart, thetaLength), NINJA.suit, { at: [0, H, 0] });
  const head = [
    part(sphere(R, 20, 16), SKIN, { at: [0, H, 0] }),
    ...eyes({ y: 0.03, size: 1.05, push: 0.01 }),
    hood(0, slitTop),
    hood(slitBottom, Math.PI - slitBottom),
    part(shell(R + 0.02, 18, 4, Math.PI * 0.8, Math.PI * 1.4, slitTop, slitBottom - slitTop), NINJA.suit, {
      at: [0, H, 0],
    }),
    part(torus(R + 0.0, 0.04, Math.PI * 2, 28), NINJA.band, {
      at: [0, H + 0.17, 0],
      rot: [Math.PI / 2, 0, 0],
      scale: [0.92, 0.92, 1],
    }),
    part(sphere(0.06, 8, 6), NINJA.band, { at: [0, H + 0.16, -0.36] }),
    part(box(0.07, 0.3, 0.025), NINJA.band, { at: [0.06, H + 0.02, -0.4], rot: [0.35, 0, 0.35] }),
    part(box(0.07, 0.26, 0.025), NINJA.band, { at: [-0.07, H + 0.04, -0.41], rot: [0.3, 0, -0.45] }),
  ];
  const armGeo = arm(NINJA.suit, NINJA.light, { cuff: NINJA.wrap });
  const legGeo = leg(NINJA.suit, NINJA.sheath, { sock: NINJA.wrap });
  return parts(torso, head, pair(armGeo), pair(legGeo));
}

const ASTRO = {
  suit: 0xf4f6fa,
  shade: 0xd5dbe5,
  orange: 0xff8a2a,
  blue: 0x2f7bff,
  visor: 0xffc94a,
  rim: 0x8fa0b5,
  glove: 0xc6cfdc,
  red: 0xff4a4a,
};

function buildAstronaut(): CharacterParts {
  const torso = [
    bodyShape(ASTRO.suit, [0.32, 0.34, 0.27]),
    part(torus(0.27, 0.04, Math.PI * 2, 20), ASTRO.rim, {
      at: [0, 0.13, 0],
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 0.86, 1],
    }),
    // A control box on the chest, a blue patch with a star.
    part(box(0.2, 0.13, 0.06), ASTRO.shade, { at: [0, 0.32, 0.25] }),
    part(sphere(0.025, 8, 6), ASTRO.red, { at: [-0.05, 0.34, 0.285] }),
    part(sphere(0.025, 8, 6), ASTRO.blue, { at: [0.0, 0.34, 0.285] }),
    part(sphere(0.025, 8, 6), 0xffd23f, { at: [0.05, 0.34, 0.285] }),
    part(cyl(0.065, 0.065, 0.02, 14), ASTRO.blue, {
      at: [0.15, 0.46, 0.2],
      rot: [Math.PI / 2 - 0.5, 0, 0.5],
    }),
    part(starShape(0.045, 0.02, 0.02), 0xffd23f, { at: [0.158, 0.465, 0.212], rot: [-0.5, 0.5, 0] }),
    // Orange stripes round the arms' tops and a big backpack with two air tanks.
    part(box(0.46, 0.5, 0.2), ASTRO.suit, { at: [0, 0.36, -0.32] }),
    part(box(0.36, 0.12, 0.03), ASTRO.blue, { at: [0, 0.48, -0.43] }),
    part(box(0.36, 0.05, 0.03), ASTRO.orange, { at: [0, 0.22, -0.43] }),
    part(cyl(0.07, 0.07, 0.52, 12), ASTRO.shade, { at: [0.17, 0.34, -0.45] }),
    part(cyl(0.07, 0.07, 0.52, 12), ASTRO.shade, { at: [-0.17, 0.34, -0.45] }),
    part(sphere(0.07, 10, 6), ASTRO.shade, { at: [0.17, 0.6, -0.45] }),
    part(sphere(0.07, 10, 6), ASTRO.shade, { at: [-0.17, 0.6, -0.45] }),
  ];
  // A round helmet: a shell with a round window for the face, a thick rim, a gold visor
  // pushed up, and an antenna.
  const helmetR = R + 0.1;
  const cut = Math.acos(0.3 / helmetR);
  const head = [
    ...humanHead(),
    ...hairCap(0x6b3d22, 0.55),
    part(shell(helmetR, 24, 14, 0, Math.PI * 2, cut, Math.PI - cut), ASTRO.suit, {
      at: [0, H, 0],
      rot: [Math.PI / 2, 0, 0],
    }),
    part(torus(Math.sqrt(helmetR * helmetR - 0.09), 0.05, Math.PI * 2, 28), ASTRO.rim, { at: [0, H, 0.3] }),
    part(shell(helmetR + 0.02, 20, 5, Math.PI + 0.35, Math.PI - 0.7, 0.62, 0.42), ASTRO.visor, {
      at: [0, H, 0],
      rot: [Math.PI / 2, 0, 0],
    }),
    part(cyl(0.015, 0.015, 0.22, 6), ASTRO.rim, { at: [0.36, H + 0.38, -0.05], rot: [0, 0, -0.35] }),
    part(sphere(0.04, 8, 6), ASTRO.red, { at: [0.4, H + 0.49, -0.05] }),
    part(cyl(0.1, 0.12, 0.1, 14), ASTRO.rim, { at: [0, -0.04, 0] }),
  ];
  const armGeo = arm(ASTRO.suit, ASTRO.glove, { puff: ASTRO.suit, cuff: ASTRO.orange, handSize: 1.1 });
  const legGeo = leg(ASTRO.suit, ASTRO.rim, {
    sock: ASTRO.orange,
    sole: ASTRO.shade,
    footScale: [0.13, 0.095, 0.18],
  });
  return parts(torso, head, pair(armGeo), pair(legGeo));
}

const HERO = { suit: 0x2f7bff, cape: 0xe8343f, capeInner: 0xb8222e, gold: 0xffd23f, hair: 0x2b2024 };

function boltShape(): G {
  const pts: [number, number][] = [
    [0.02, 0.09],
    [-0.05, -0.01],
    [0.0, -0.01],
    [-0.03, -0.09],
    [0.05, 0.02],
    [0.0, 0.02],
    [0.04, 0.09],
  ];
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
}

function buildSuperhero(): CharacterParts {
  // A cape from the shoulders to the knees, flaring out behind; red outside, darker inside.
  const capeOuter = new THREE.CylinderGeometry(0.29, 0.52, 0.9, 16, 2, true, Math.PI - 1.35, 2.7);
  const capeInner = flipFaces(
    normaliseForFlip(new THREE.CylinderGeometry(0.28, 0.51, 0.9, 16, 2, true, Math.PI - 1.35, 2.7)),
  );
  const torso = [
    bodyShape(HERO.suit),
    part(torus(0.262, 0.04, Math.PI * 2, 20), HERO.gold, {
      at: [0, 0.13, 0],
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 0.86, 1],
    }),
    part(box(0.08, 0.07, 0.04), HERO.gold, { at: [0, 0.13, 0.24] }),
    // A yellow badge with a red lightning bolt.
    part(cyl(0.11, 0.11, 0.03, 18), HERO.gold, { at: [0, 0.38, 0.235], rot: [Math.PI / 2 - 0.25, 0, 0] }),
    part(boltShape(), HERO.cape, { at: [0, 0.385, 0.245], rot: [-0.25, 0, 0], scale: [1.2, 1.2, 1] }),
    part(capeOuter, HERO.cape, { at: [0, 0.17, -0.02], scale: [1, 1, 1.25] }),
    part(capeInner, HERO.capeInner, { at: [0, 0.17, -0.02], scale: [1, 1, 1.25] }),
    part(sphere(0.05, 8, 6), HERO.gold, { at: [0.24, 0.6, 0.06] }),
    part(sphere(0.05, 8, 6), HERO.gold, { at: [-0.24, 0.6, 0.06] }),
  ];
  // A red mask over the eyes, and a hair quiff.
  const quiff: G[] = [];
  for (let i = 0; i < 3; i++) {
    quiff.push(
      part(sphere(1, 10, 8), HERO.hair, {
        at: [0.04 - i * 0.04, H + 0.34 + i * 0.02, 0.2 - i * 0.06],
        scale: [0.11, 0.07, 0.1],
        rot: [0.5, 0, 0.3],
      }),
    );
  }
  const head = [
    ...humanHead(),
    ...hairCap(HERO.hair, 0.6),
    ...quiff,
    part(shell(R + 0.012, 22, 4, Math.PI / 2 - 1.0, 2.0, 1.28, 0.42), HERO.cape, { at: [0, H, 0] }),
    part(cone(0.04, 0.1, 4), HERO.cape, { at: [0.33, H + 0.06, 0.2], rot: [0, 0, -1.9] }),
    part(cone(0.04, 0.1, 4), HERO.cape, { at: [-0.33, H + 0.06, 0.2], rot: [0, 0, 1.9] }),
  ];
  const armGeo = arm(HERO.suit, HERO.cape, { cuff: HERO.cape });
  const legGeo = leg(HERO.suit, HERO.cape, { sock: HERO.cape });
  return parts(torso, head, pair(armGeo), pair(legGeo));
}

/** Non-indexed copy, so flipFaces can swap triangle corners. */
function normaliseForFlip(g: G): G {
  const out = g.index === null ? g : g.toNonIndexed();
  if (out !== g) g.dispose();
  return out;
}

// ---------- shop outfits: animals ----------

const BUNNY = { fur: 0xffd3e4, belly: 0xffffff, inner: 0xff8fb8, nose: 0xff5f97, teeth: 0xffffff };

function buildBunny(): CharacterParts {
  const torso = [bodyShape(BUNNY.fur), belly(BUNNY.belly)];
  const head = [
    part(sphere(R, 20, 16), BUNNY.fur, { at: [0, H, 0], scale: [1.02, 0.97, 1] }),
    // Long ears standing up, pink inside, one bent at the tip.
    part(sphere(1, 12, 10), BUNNY.fur, {
      at: [0.13, H + 0.6, -0.05],
      scale: [0.1, 0.32, 0.07],
      rot: [-0.1, 0, -0.18],
    }),
    part(sphere(1, 10, 8), BUNNY.inner, {
      at: [0.135, H + 0.58, 0.0],
      scale: [0.06, 0.25, 0.03],
      rot: [-0.1, 0, -0.18],
    }),
    part(sphere(1, 12, 10), BUNNY.fur, {
      at: [-0.14, H + 0.56, -0.05],
      scale: [0.1, 0.28, 0.07],
      rot: [-0.1, 0, 0.22],
    }),
    part(sphere(1, 10, 8), BUNNY.inner, {
      at: [-0.145, H + 0.54, 0.0],
      scale: [0.06, 0.22, 0.03],
      rot: [-0.1, 0, 0.22],
    }),
    part(sphere(1, 10, 8), BUNNY.fur, {
      at: [-0.26, H + 0.83, -0.02],
      scale: [0.09, 0.13, 0.065],
      rot: [0, 0, 1.2],
    }),
    // A white muzzle, a pink nose and two big front teeth.
    part(sphere(0.09, 12, 10), BUNNY.belly, { at: [0.07, H - 0.11, 0.31] }),
    part(sphere(0.09, 12, 10), BUNNY.belly, { at: [-0.07, H - 0.11, 0.31] }),
    part(sphere(1, 10, 8), BUNNY.nose, { at: [0, H - 0.05, 0.38], scale: [0.045, 0.035, 0.03] }),
    part(box(0.045, 0.07, 0.02), BUNNY.teeth, { at: [0.025, H - 0.2, 0.355] }),
    part(box(0.045, 0.07, 0.02), BUNNY.teeth, { at: [-0.025, H - 0.2, 0.355] }),
    ...cheeks(-0.06, 0.24),
    ...eyes({ y: 0.08, spread: 0.15, size: 1.12 }),
  ];
  // A round fluffy cotton tail.
  const tail = [
    part(sphere(0.13, 12, 10), BUNNY.belly, { at: [0, 0.02, -0.08] }),
    part(sphere(0.07, 8, 6), BUNNY.belly, { at: [0.07, 0.08, -0.12] }),
    part(sphere(0.07, 8, 6), BUNNY.belly, { at: [-0.07, 0.07, -0.12] }),
  ];
  const legGeo = leg(BUNNY.fur, BUNNY.belly, { footScale: [0.13, 0.08, 0.24] });
  return parts(torso, head, pair(animalArm(BUNNY.fur, BUNNY.belly)), pair(legGeo), { tail });
}

const PANDA = { white: 0xfafafa, black: 0x2b2b33, nose: 0x1d1d22 };

function buildPanda(): CharacterParts {
  const torso = [
    bodyShape(PANDA.white),
    // Black shoulders and back band.
    part(sphere(1, 16, 10), PANDA.black, { at: [0, 0.5, -0.02], scale: [0.31, 0.13, 0.26] }),
    part(sphere(1, 14, 10), PANDA.white, { at: [0, 0.3, 0.1], scale: [0.21, 0.24, 0.17] }),
  ];
  const patches: G[] = [];
  for (const side of [-1, 1]) {
    patches.push(
      part(sphere(1, 12, 10), PANDA.black, {
        at: [side * 0.14, H + 0.01, 0.32],
        scale: [0.105, 0.135, 0.06],
        rot: [0, 0, side * 0.55],
      }),
    );
  }
  const head = [
    part(sphere(R, 20, 16), PANDA.white, { at: [0, H, 0] }),
    part(sphere(0.12, 12, 10), PANDA.black, { at: [0.25, H + 0.28, -0.03] }),
    part(sphere(0.12, 12, 10), PANDA.black, { at: [-0.25, H + 0.28, -0.03] }),
    ...patches,
    ...eyes({ y: 0.02, spread: 0.15, size: 0.9, whites: true, push: 0.025 }),
    part(sphere(1, 12, 10), PANDA.white, { at: [0, H - 0.12, 0.29], scale: [0.15, 0.1, 0.11] }),
    part(sphere(1, 10, 8), PANDA.nose, { at: [0, H - 0.07, 0.39], scale: [0.05, 0.035, 0.03] }),
    smile(-0.16),
  ];
  const tail = [part(sphere(0.08, 10, 8), PANDA.white, { at: [0, 0, -0.06] })];
  return parts(
    torso,
    head,
    pair(animalArm(PANDA.black, PANDA.black)),
    pair(animalLeg(PANDA.black, PANDA.black)),
    {
      tail,
    },
  );
}

const FOX = { fur: 0xff8a2b, white: 0xfffaf2, dark: 0x3a2a2a, inner: 0xffd9c2 };

function buildFox(): CharacterParts {
  const torso = [bodyShape(FOX.fur), belly(FOX.white)];
  const head = [
    part(sphere(R, 20, 16), FOX.fur, { at: [0, H, 0] }),
    // White cheek tufts and a long pointed snout, white below, with a black nose.
    part(cone(0.11, 0.24, 6), FOX.white, { at: [0.32, H - 0.12, 0.1], rot: [0, 0, -Math.PI / 2 - 0.45] }),
    part(cone(0.11, 0.24, 6), FOX.white, { at: [-0.32, H - 0.12, 0.1], rot: [0, 0, Math.PI / 2 + 0.45] }),
    part(sphere(1, 12, 10), FOX.white, { at: [0, H - 0.14, 0.22], scale: [0.24, 0.13, 0.16] }),
    part(sphere(1, 14, 10), FOX.white, { at: [0, H - 0.12, 0.36], scale: [0.12, 0.08, 0.24] }),
    part(sphere(1, 14, 10), FOX.fur, { at: [0, H - 0.06, 0.34], scale: [0.115, 0.08, 0.23] }),
    part(sphere(1, 10, 8), EYE, { at: [0, H - 0.05, 0.58], scale: [0.055, 0.045, 0.04] }),
    // Big pointed ears with black tips.
    ...ears(FOX.fur, FOX.inner, { x: 0.2, y: 0.36, z: -0.02, r: 0.13, h: 0.36, tilt: 0.25 }),
    part(cone(0.06, 0.13, 8), FOX.dark, { at: [0.25, H + 0.5, -0.02], rot: [-0.1, 0, -0.25] }),
    part(cone(0.06, 0.13, 8), FOX.dark, { at: [-0.25, H + 0.5, -0.02], rot: [-0.1, 0, 0.25] }),
    ...eyes({ y: 0.08, spread: 0.15 }),
  ];
  // A big bushy tail, white at the tip.
  const tail = tube(
    [
      [0, 0, -0.06],
      [-0.05, 0.0, -0.28],
      [-0.18, 0.12, -0.44],
      [-0.3, 0.32, -0.46],
      [-0.33, 0.52, -0.38],
    ],
    14,
    (t) => 0.085 + 0.11 * Math.sin(Math.PI * Math.min(1, t * 1.1)),
    (i) => (i >= 10 ? FOX.white : FOX.fur),
  );
  const legGeo = leg(FOX.fur, FOX.dark, { sock: FOX.dark, footScale: [0.13, 0.09, 0.16] });
  return parts(torso, head, pair(arm(FOX.fur, FOX.dark, { handSize: 1.05, cuff: FOX.dark })), pair(legGeo), {
    tail,
  });
}

const PENGUIN = {
  black: 0x26304a,
  white: 0xffffff,
  orange: 0xffa21f,
  scarf: 0x3dc2ff,
  scarfStripe: 0xffffff,
};

function flipper(): G {
  return merge([
    part(sphere(1, 12, 10), PENGUIN.black, { at: [0, -0.2, 0], scale: [0.06, 0.24, 0.13], rot: [0, 0, 0] }),
    part(sphere(0.08, 10, 8), PENGUIN.black, { at: [0, -0.36, 0.02] }),
  ]);
}

function buildPenguin(): CharacterParts {
  const torso = [
    bodyShape(PENGUIN.black, [0.32, 0.37, 0.28]),
    part(sphere(1, 16, 12), PENGUIN.white, { at: [0, 0.27, 0.09], scale: [0.25, 0.32, 0.22] }),
    // A blue scarf with white stripes; its end hangs down the back.
    part(torus(0.2, 0.06, Math.PI * 2, 18), PENGUIN.scarf, { at: [0, 0.6, 0], rot: [Math.PI / 2, 0, 0] }),
    part(box(0.12, 0.3, 0.05), PENGUIN.scarf, { at: [0.08, 0.44, -0.27], rot: [0.12, 0, 0.12] }),
    part(box(0.125, 0.035, 0.055), PENGUIN.scarfStripe, { at: [0.08, 0.4, -0.27], rot: [0.12, 0, 0.12] }),
    part(box(0.125, 0.035, 0.055), PENGUIN.scarfStripe, { at: [0.07, 0.5, -0.28], rot: [0.12, 0, 0.12] }),
  ];
  const head = [
    part(sphere(R, 20, 16), PENGUIN.black, { at: [0, H, 0] }),
    // A white heart-shaped face.
    part(sphere(1, 16, 12), PENGUIN.white, { at: [0.08, H - 0.03, 0.06], scale: [0.25, 0.29, 0.335] }),
    part(sphere(1, 16, 12), PENGUIN.white, { at: [-0.08, H - 0.03, 0.06], scale: [0.25, 0.29, 0.335] }),
    part(cone(0.075, 0.17, 8), PENGUIN.orange, {
      at: [0, H - 0.07, 0.45],
      rot: [Math.PI / 2, 0, 0],
      scale: [1, 1, 0.7],
    }),
    ...eyes({ y: 0.05, spread: 0.13 }),
    ...cheeks(-0.06, 0.22),
  ];
  const tail = [
    part(cone(0.1, 0.16, 6), PENGUIN.black, { at: [0, -0.06, -0.08], rot: [-2.2, 0, 0], scale: [1, 1, 0.5] }),
  ];
  const legGeo = leg(PENGUIN.black, PENGUIN.orange, { footScale: [0.15, 0.05, 0.21] });
  return parts(torso, head, pair(flipper()), pair(legGeo), { tail });
}

const LION = {
  fur: 0xf6c24a,
  mane: 0xc8661e,
  maneLight: 0xe8882e,
  muzzle: 0xfff0cf,
  nose: 0x6b3a2a,
  tuft: 0x8a4316,
};

function buildLion(): CharacterParts {
  const torso = [bodyShape(LION.fur), belly(LION.muzzle)];
  // A big fluffy mane all round the face and behind the head.
  const mane: G[] = [
    part(sphere(1, 16, 12), LION.mane, { at: [0, H - 0.02, -0.12], scale: [0.5, 0.5, 0.38] }),
  ];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    mane.push(
      part(sphere(0.17, 10, 8), i % 2 === 0 ? LION.mane : LION.maneLight, {
        at: [Math.sin(a) * 0.42, H + Math.cos(a) * 0.42, -0.02],
      }),
    );
  }
  const head = [
    part(sphere(R, 20, 16), LION.fur, { at: [0, H, 0.02] }),
    ...mane,
    part(sphere(0.09, 10, 8), LION.fur, { at: [0.25, H + 0.3, 0.06] }),
    part(sphere(0.09, 10, 8), LION.fur, { at: [-0.25, H + 0.3, 0.06] }),
    part(sphere(0.095, 12, 10), LION.muzzle, { at: [0.075, H - 0.11, 0.33] }),
    part(sphere(0.095, 12, 10), LION.muzzle, { at: [-0.075, H - 0.11, 0.33] }),
    part(cone(0.055, 0.06, 3), LION.nose, { at: [0, H - 0.05, 0.41], rot: [Math.PI / 2 + 0.3, 0, Math.PI] }),
    ...eyes({ y: 0.08, spread: 0.15, push: 0.02 }),
  ];
  const tail = [
    ...tube(
      [
        [0, 0, -0.06],
        [0.05, -0.05, -0.3],
        [0.15, 0.05, -0.5],
        [0.2, 0.3, -0.56],
      ],
      10,
      () => 0.038,
      () => LION.fur,
    ),
    part(sphere(0.085, 10, 8), LION.tuft, { at: [0.21, 0.36, -0.56], scale: [1, 1.3, 1] }),
  ];
  return parts(torso, head, pair(animalArm(LION.fur, LION.muzzle)), pair(animalLeg(LION.fur, LION.muzzle)), {
    tail,
  });
}

export const OUTFIT_LOOKS: Record<OutfitId, OutfitLook> = {
  dress: { build: buildDress },
  pantsShirt: { build: buildPantsShirt },
  knight: { build: buildKnight },
  wolf: { build: buildWolf },
  cat: { build: buildCat },
  dragon: { build: buildDragon },
  unicorn: { build: buildUnicorn },
  princess: { build: buildPrincess },
  pirate: { build: buildPirate },
  ninja: { build: buildNinja },
  astronaut: { build: buildAstronaut },
  superhero: { build: buildSuperhero },
  bunny: { build: buildBunny },
  panda: { build: buildPanda },
  fox: { build: buildFox },
  penguin: { build: buildPenguin },
  lion: { build: buildLion },
};

// ---------- weapons ----------

/**
 * A held weapon. `frame` says how its model is built:
 * - 'arm': along +z in the frame of the arm (a blade sticks out of the fist, perpendicular
 *   to the arm), like the sword;
 * - 'body': as it is held at rest, in the character's own frame (+z forward, +y up), with
 *   the grip at the origin, like a blaster pointing ahead. The view turns it into the arm's
 *   frame from the style's rest pose (HOLD_POSES).
 */
export type WeaponLook = {
  style: AttackStyle;
  frame: 'arm' | 'body';
  build(): G;
  /** Where shots leave (or the striking end), in the model's frame. */
  tip: V3;
  /** Turn for showing it lying on the ground as a pickup (Euler x, y, z). */
  display: V3;
};

const WOOD = 0x9a5b2c;
const WOOD_LIGHT = 0xc8894a;
const STEEL = 0xb8c4d2;
const STEEL_DARK = 0x7d8a9b;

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

/** A big cartoon hammer: a wooden handle with a red grip, a chunky steel head. */
function buildHammer(): G {
  return merge([
    part(cyl(0.045, 0.05, 0.9, 8), WOOD_LIGHT, { at: [0, 0, 0.32], rot: [Math.PI / 2, 0, 0] }),
    part(cyl(0.058, 0.058, 0.22, 8), 0xe23a3a, { at: [0, 0, -0.04], rot: [Math.PI / 2, 0, 0] }),
    part(sphere(0.062, 8, 6), 0xe23a3a, { at: [0, 0, -0.16] }),
    // The head runs along y (across the handle), a flat face one end and a claw the other.
    part(box(0.22, 0.44, 0.22), STEEL, { at: [0, 0.03, 0.8] }),
    part(cyl(0.14, 0.14, 0.12, 12), STEEL_DARK, { at: [0, 0.3, 0.8] }),
    part(cyl(0.15, 0.15, 0.04, 12), STEEL, { at: [0, 0.37, 0.8] }),
    part(box(0.07, 0.24, 0.14), STEEL_DARK, { at: [0.05, -0.29, 0.78], rot: [0.35, 0, 0] }),
    part(box(0.07, 0.24, 0.14), STEEL_DARK, { at: [-0.05, -0.29, 0.78], rot: [0.35, 0, 0] }),
    part(box(0.23, 0.06, 0.23), 0xf2c230, { at: [0, 0.03, 0.8] }),
  ]);
}

/** A wooden bow with an arrow ready on the string, held upright in front of the character. */
function buildBow(): G {
  const curve = new THREE.CatmullRomCurve3(
    [
      [0, 0.58, -0.2],
      [0, 0.4, -0.04],
      [0, 0.15, 0.03],
      [0, 0, 0.04],
      [0, -0.15, 0.03],
      [0, -0.4, -0.04],
      [0, -0.58, -0.2],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  const limbs = new THREE.TubeGeometry(curve, 20, 0.032, 6, false);
  return merge([
    part(limbs, WOOD, {}),
    part(cyl(0.045, 0.045, 0.18, 8), 0xe23a3a, { at: [0, 0, 0.04] }),
    part(sphere(0.045, 8, 6), 0xf2c230, { at: [0, 0.58, -0.2] }),
    part(sphere(0.045, 8, 6), 0xf2c230, { at: [0, -0.58, -0.2] }),
    // The string, pulled back a little to the arrow's notch.
    part(cyl(0.008, 0.008, 0.63, 4), WHITE, { at: [0, 0.29, -0.25], rot: [-0.16, 0, 0] }),
    part(cyl(0.008, 0.008, 0.63, 4), WHITE, { at: [0, -0.29, -0.25], rot: [0.16, 0, 0] }),
    // The arrow: shaft, steel head, red and white feathers.
    part(cyl(0.016, 0.016, 0.78, 6), WOOD_LIGHT, { at: [0.035, 0.01, 0.06], rot: [Math.PI / 2, 0, 0] }),
    part(cone(0.04, 0.1, 6), STEEL, { at: [0.035, 0.01, 0.5], rot: [Math.PI / 2, 0, 0] }),
    part(box(0.006, 0.07, 0.12), 0xe23a3a, { at: [0.035, 0.045, -0.26] }),
    part(box(0.006, 0.07, 0.12), WHITE, { at: [0.035, -0.025, -0.26] }),
  ]);
}

/** A magic wand: a dark stick with gold rings and a big yellow star at the tip. */
function buildWand(): G {
  return merge([
    part(cyl(0.026, 0.034, 0.62, 8), 0x5a3a8a, { at: [0, 0, 0.22], rot: [Math.PI / 2, 0, 0] }),
    part(cyl(0.04, 0.04, 0.05, 8), 0xf2c230, { at: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] }),
    part(cyl(0.036, 0.036, 0.04, 8), 0xf2c230, { at: [0, 0, 0.46], rot: [Math.PI / 2, 0, 0] }),
    part(sphere(0.04, 8, 6), 0xf2c230, { at: [0, 0, -0.1] }),
    // The star stands across the stick, so it shows its points from the front and behind.
    part(starShape(0.22, 0.095, 0.07), 0xffd23f, { at: [0, 0.04, 0.66], rot: [Math.PI / 2, 0, 0] }),
    part(starShape(0.1, 0.045, 0.09), 0xff7fd0, { at: [0, 0.04, 0.66], rot: [Math.PI / 2, 0, 0] }),
  ]);
}

/** A toy blaster: orange body, blue barrel, a green water tank on top, a yellow muzzle ring. */
function buildBlaster(): G {
  return merge([
    part(box(0.07, 0.17, 0.1), 0x2f5bd1, { at: [0, -0.02, 0], rot: [0.25, 0, 0] }),
    part(capsule(0.09, 0.34, 10), 0xff8a2a, {
      at: [0, 0.1, 0.1],
      rot: [Math.PI / 2, 0, 0],
      scale: [0.85, 1, 1],
    }),
    part(cyl(0.05, 0.05, 0.3, 10), 0x2f9bff, { at: [0, 0.1, 0.42], rot: [Math.PI / 2, 0, 0] }),
    part(torus(0.055, 0.022, Math.PI * 2, 12), 0xffd23f, { at: [0, 0.1, 0.57] }),
    part(sphere(0.085, 10, 8), 0x7ad84a, { at: [0, 0.22, 0.06], scale: [1, 0.8, 1.2] }),
    part(cyl(0.025, 0.025, 0.06, 6), 0xffd23f, { at: [0, 0.29, 0.06] }),
    part(box(0.09, 0.12, 0.16), 0xff8a2a, { at: [0, 0.06, -0.2], rot: [-0.25, 0, 0] }),
    part(sphere(0.03, 6, 4), 0xffd23f, { at: [0.075, 0.12, 0.12] }),
    part(sphere(0.03, 6, 4), 0xff4a8a, { at: [0.075, 0.12, 0.02] }),
    part(sphere(0.03, 6, 4), 0xffd23f, { at: [-0.075, 0.12, 0.12] }),
    part(sphere(0.03, 6, 4), 0xff4a8a, { at: [-0.075, 0.12, 0.02] }),
  ]);
}

/** A chunky cartoon bazooka on the shoulder: a green tube with yellow bands and a red mouth. */
function buildBazooka(): G {
  const y = 0.21;
  const x = -0.04;
  return merge([
    part(cyl(0.12, 0.12, 1.1, 16), 0x4cc35a, { at: [x, y, -0.1], rot: [Math.PI / 2, 0, 0] }),
    part(cyl(0.15, 0.12, 0.12, 16), 0xe23a3a, { at: [x, y, 0.5], rot: [Math.PI / 2, 0, 0] }),
    part(cyl(0.1, 0.1, 0.02, 14), 0x1d1d22, { at: [x, y, 0.565], rot: [Math.PI / 2, 0, 0] }),
    part(cyl(0.12, 0.16, 0.16, 16), 0x2f8a3e, { at: [x, y, -0.71], rot: [Math.PI / 2, 0, 0] }),
    part(torus(0.125, 0.025, Math.PI * 2, 16), 0xffd23f, { at: [x, y, 0.2] }),
    part(torus(0.125, 0.025, Math.PI * 2, 16), 0xffd23f, { at: [x, y, -0.35] }),
    part(starShape(0.07, 0.03, 0.02), 0xffd23f, { at: [x - 0.12, y, 0.0], rot: [0, -Math.PI / 2, 0] }),
    part(starShape(0.07, 0.03, 0.02), 0xffd23f, { at: [x + 0.12, y, 0.0], rot: [0, Math.PI / 2, 0] }),
    part(box(0.05, 0.1, 0.06), 0x1d1d22, { at: [x, y + 0.15, 0.1] }),
    // Two handles: the one in the hand and one further back.
    part(box(0.06, 0.16, 0.08), 0x2f5bd1, { at: [x * 0.5, y * 0.4, 0.02] }),
    part(box(0.06, 0.14, 0.07), 0x2f5bd1, { at: [x, y - 0.17, -0.3] }),
  ]);
}

/** Keyed by WeaponId: typecheck fails until a new weapon has a model and a way to be used. */
export const WEAPON_LOOKS: Record<WeaponId, WeaponLook> = {
  sword: {
    style: 'slash',
    frame: 'arm',
    build: buildSword,
    tip: [0, 0, 0.9],
    display: [-Math.PI / 2 + 0.4, 0, 0],
  },
  hammer: {
    style: 'smash',
    frame: 'arm',
    build: buildHammer,
    tip: [0, 0, 0.64],
    display: [-Math.PI / 2 + 0.3, 0, 0],
  },
  wand: {
    style: 'zap',
    frame: 'arm',
    build: buildWand,
    tip: [0, 0, 0.5],
    display: [-Math.PI / 2 + 0.3, 0, 0],
  },
  bow: { style: 'draw', frame: 'body', build: buildBow, tip: [0.035, 0.01, 0.55], display: [0, 0, 0] },
  rifle: { style: 'shoot', frame: 'body', build: buildBlaster, tip: [0, 0.1, 0.6], display: [0, 0, 0] },
  bazooka: {
    style: 'blast',
    frame: 'body',
    build: buildBazooka,
    tip: [-0.04, 0.21, 0.58],
    display: [0, 0, 0],
  },
};

/** The held model of a weapon (one merged, vertex-coloured geometry). */
export function buildWeapon(weaponId: WeaponId): THREE.BufferGeometry {
  return WEAPON_LOOKS[weaponId].build();
}
