/**
 * One character on screen: its outfit model holding its weapon, walk/idle animation, an
 * attack per kind of weapon, hit flash, knock-out vanish, respawn pop-in, a sparkle flash for
 * purchases, and the badge above its head. Reads a Character every frame; never changes it.
 *
 * The whole figure (every body part and the weapon) is ONE skinned mesh with a bone per
 * moving part, so a character costs one draw call (and one in the shadow pass) instead of
 * one per part. Each vertex belongs to exactly one bone, so the parts still move rigidly.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MOVE_SPEED } from '../sim';
import type { Character, CharacterId, OutfitId, WeaponId } from '../sim';
import {
  ATTACK_SECONDS,
  HOLD_POSES,
  POP_SECONDS,
  VANISH_SECONDS,
  WALK_ARM_SWING,
  attackPose,
  breath,
  hitPose,
  popInScale,
  smoothing,
  stunWobble,
  tailWag,
  vanishScale,
  walkPhaseStep,
  walkPose,
} from './animation';
import type { AttackStyle } from './animation';
import {
  BADGE_CANVAS,
  BADGE_WORLD_WIDTH,
  badgeDistanceScale,
  badgeNearFade,
  badgeOpacity,
  hpFraction,
} from './badgeLayout';
import { createBadgeView } from './badgeView';
import type { BadgeKind, BadgeView } from './badgeView';
import { OUTFIT_LOOKS, RIG, WEAPON_LOOKS, buildWeapon } from './characterModels';
import type { CharacterParts, WeaponLook } from './characterModels';
import { applyCutout } from './cutout';
import type { CutoutUniforms } from './cutout';

/** The bones of every character, in skeleton order. */
export const BONE_NAMES = [
  'body',
  'legL',
  'legR',
  'torso',
  'head',
  'armL',
  'armR',
  'weapon',
  'tail',
  'wingL',
  'wingR',
] as const;
export type BoneName = (typeof BONE_NAMES)[number];
type Bones = Record<BoneName, THREE.Bone>;

/** Shared, cached resources for all character views of one renderer. */
export type CharacterKit = {
  parts(outfitId: OutfitId): CharacterParts;
  weapon(weaponId: WeaponId): THREE.BufferGeometry;
  /** The whole figure wearing `outfitId` and holding `weaponId`, skinned to BONE_NAMES. */
  figure(outfitId: OutfitId, weaponId: WeaponId): THREE.BufferGeometry;
  readonly blobGeometry: THREE.BufferGeometry;
  readonly blobMaterial: THREE.Material;
  readonly swooshGeometry: THREE.BufferGeometry;
  /** The spawn-protection bubble around a character (unit sphere). */
  readonly bubbleGeometry: THREE.BufferGeometry;
  /** Light ramp for toon shading: the shaded side stays bright, like a cartoon. */
  readonly toonRamp: THREE.Texture;
  /** The local player's selfie once it has loaded, else null. */
  selfie(): CanvasImageSource | null;
  maxHp: number;
  dispose(): void;
};

/** Strongest opacity of the white swoosh behind a sword swing. */
const SWOOSH_GAIN = 0.95;
/** The local player's own badge is a little smaller: it floats in the middle of the view. */
const SELF_BADGE_SCALE = 0.85;
/** Seconds of the coloured glow after a purchase or a weapon switch. */
const GLOW_SECONDS = 0.6;

/**
 * Rotation of the weapon bone inside the hand: none for weapons built in the arm's frame;
 * for weapons built as held, the inverse of the arm's rest pose, so at rest the model sits
 * exactly as it was built.
 */
export function weaponMount(look: WeaponLook): THREE.Quaternion {
  if (look.frame === 'arm') return new THREE.Quaternion();
  const hold = HOLD_POSES[look.style];
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(hold.armX, 0, hold.armZ)).invert();
}

/** A fresh skeleton in its rest pose (every pivot where RIG puts it). */
function makeBones(mount: THREE.Quaternion): Bones {
  const bone = (parent: THREE.Object3D | null, x: number, y: number, z: number): THREE.Bone => {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    parent?.add(b);
    return b;
  };
  const body = bone(null, 0, 0, 0);
  const torso = bone(body, 0, RIG.hipY, 0);
  const [sx, sy] = RIG.shoulder;
  const armR = bone(torso, -sx, sy, 0);
  const weapon = bone(armR, ...RIG.hand);
  weapon.quaternion.copy(mount);
  const [wx, wy, wz] = RIG.wing;
  return {
    body,
    legL: bone(body, RIG.hipX, RIG.hipY, 0),
    legR: bone(body, -RIG.hipX, RIG.hipY, 0),
    torso,
    head: bone(torso, 0, RIG.neckY, 0),
    armL: bone(torso, sx, sy, 0),
    armR,
    weapon,
    tail: bone(torso, ...RIG.tail),
    wingL: bone(torso, wx, wy, wz),
    wingR: bone(torso, -wx, wy, wz),
  };
}

/**
 * Merges an outfit's parts and a weapon into one geometry in the rest pose, each vertex
 * bound fully to the bone of its part. Pure geometry work (unit-tested in Node).
 */
export function buildFigure(
  parts: CharacterParts,
  weapon: THREE.BufferGeometry,
  mount: THREE.Quaternion,
): THREE.BufferGeometry {
  const bones = makeBones(mount);
  bones.body.updateMatrixWorld(true);
  const pieces: [BoneName, THREE.BufferGeometry | null][] = [
    ['legL', parts.legL],
    ['legR', parts.legR],
    ['torso', parts.torso],
    ['head', parts.head],
    ['armL', parts.armL],
    ['armR', parts.armR],
    ['weapon', weapon],
    ['tail', parts.tail],
    ['wingL', parts.wingL],
    ['wingR', parts.wingR],
  ];
  const placed: THREE.BufferGeometry[] = [];
  for (const [name, source] of pieces) {
    if (source?.hasAttribute('position') !== true) continue;
    const g = source.clone();
    g.applyMatrix4(bones[name].matrixWorld);
    const n = g.getAttribute('position').count;
    const index = new Uint16Array(n * 4);
    const weight = new Float32Array(n * 4);
    const b = BONE_NAMES.indexOf(name);
    for (let i = 0; i < n; i++) {
      index[i * 4] = b;
      weight[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
    placed.push(g);
  }
  const merged = mergeGeometries(placed, false) as THREE.BufferGeometry | null;
  for (const g of placed) g.dispose();
  return merged ?? new THREE.BufferGeometry();
}

export function createCharacterKit(maxHp: number, selfie: () => CanvasImageSource | null): CharacterKit {
  const partsCache = new Map<OutfitId, CharacterParts>();
  const weaponCache = new Map<WeaponId, THREE.BufferGeometry>();
  const figureCache = new Map<string, THREE.BufferGeometry>();

  const blobCanvas = document.createElement('canvas');
  blobCanvas.width = 64;
  blobCanvas.height = 64;
  const bctx = blobCanvas.getContext('2d');
  if (bctx !== null) {
    const g = bctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, 'rgba(0,0,0,0.42)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.2)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    bctx.fillStyle = g;
    bctx.fillRect(0, 0, 64, 64);
  }
  const blobTexture = new THREE.CanvasTexture(blobCanvas);
  const blobMaterial = new THREE.MeshBasicMaterial({
    map: blobTexture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const blobGeometry = new THREE.PlaneGeometry(1.3, 1.3);
  blobGeometry.rotateX(-Math.PI / 2);
  const toonRamp = new THREE.DataTexture(new Uint8Array([150, 205, 255]), 3, 1, THREE.RedFormat);
  toonRamp.minFilter = THREE.NearestFilter;
  toonRamp.magFilter = THREE.NearestFilter;
  toonRamp.generateMipmaps = false;
  toonRamp.needsUpdate = true;

  const parts = (outfitId: OutfitId): CharacterParts => {
    let p = partsCache.get(outfitId);
    if (p === undefined) {
      p = OUTFIT_LOOKS[outfitId].build();
      partsCache.set(outfitId, p);
    }
    return p;
  };
  const weapon = (weaponId: WeaponId): THREE.BufferGeometry => {
    let g = weaponCache.get(weaponId);
    if (g === undefined) {
      g = buildWeapon(weaponId);
      weaponCache.set(weaponId, g);
    }
    return g;
  };

  return {
    parts,
    weapon,
    figure(outfitId, weaponId) {
      const key = `${outfitId}|${weaponId}`;
      let g = figureCache.get(key);
      if (g === undefined) {
        g = buildFigure(parts(outfitId), weapon(weaponId), weaponMount(WEAPON_LOOKS[weaponId]));
        figureCache.set(key, g);
      }
      return g;
    },
    blobGeometry,
    blobMaterial,
    swooshGeometry: buildSwoosh(),
    bubbleGeometry: new THREE.SphereGeometry(1, 24, 16),
    toonRamp,
    selfie,
    maxHp,
    dispose() {
      const seen = new Set<THREE.BufferGeometry>();
      for (const p of partsCache.values()) {
        for (const g of [p.torso, p.head, p.armL, p.armR, p.legL, p.legR, p.tail, p.wingL, p.wingR]) {
          if (g !== null) seen.add(g);
        }
      }
      for (const g of weaponCache.values()) seen.add(g);
      for (const g of figureCache.values()) seen.add(g);
      for (const g of seen) g.dispose();
      partsCache.clear();
      weaponCache.clear();
      figureCache.clear();
      blobGeometry.dispose();
      blobMaterial.dispose();
      blobTexture.dispose();
      toonRamp.dispose();
      this.swooshGeometry.dispose();
      this.bubbleGeometry.dispose();
    },
  };
}

/**
 * The white arc a sword swing leaves behind: the path of the blade from over the shoulder to
 * the front, fading toward its tail. Built in the torso's frame around the right shoulder.
 */
function buildSwoosh(): THREE.BufferGeometry {
  const steps = 18;
  const from = -3.4;
  const to = -0.2;
  const positions: number[] = [];
  const colors: number[] = [];
  const [sx, sy] = RIG.shoulder;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = from + (to - from) * t;
    // Hand direction (0, -cos a, -sin a); blade direction (0, -sin a, cos a).
    const hy = -Math.cos(a);
    const hz = -Math.sin(a);
    const by = -Math.sin(a);
    const bz = Math.cos(a);
    for (const reach of [0.3, 1.15]) {
      positions.push(-sx - 0.05, sy + hy * 0.36 + by * reach, hz * 0.36 + bz * reach);
      colors.push(1, 1, 1, t * t);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < steps; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  g.setIndex(index);
  return g;
}

/**
 * A soap-bubble shield: clear in the middle, glowing at the rim, with light bands drifting
 * up over it. Shown while a character has spawn protection, so a child sees why hits on it
 * do not land.
 */
type BubbleUniforms = { uOpacity: { value: number }; uTime: { value: number } };

function bubbleMaterial(uniforms: BubbleUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vY;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = -mv.xyz;
        vY = position.y;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vY;
      void main() {
        float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
        float bands = 0.5 + 0.5 * sin(vY * 9.0 - uTime * 3.5);
        vec3 tint = mix(vec3(0.55, 0.9, 1.0), vec3(1.0, 0.8, 1.0), bands);
        float a = (0.08 + 0.75 * rim * rim + 0.08 * bands) * uOpacity;
        gl_FragColor = vec4(tint, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Ticks over which the bubble fades out as protection runs out. */
const BUBBLE_FADE_TICKS = 9;

export type Pose = { x: number; z: number; facing: number };

export type CharacterView = {
  readonly id: CharacterId;
  readonly root: THREE.Group;
  /** Where the character's chest is in the world, for effects. */
  chest(out: THREE.Vector3): THREE.Vector3;
  /** Where its weapon's tip (muzzle) is in the world right now, for flashes. */
  muzzle(out: THREE.Vector3): THREE.Vector3;
  /** Height of the top of the head, metres. */
  readonly top: number;
  /** Facing yaw as last drawn. */
  readonly facing: number;
  attack(weaponId: WeaponId): void;
  hit(): void;
  /** A coloured glow over the whole figure for a moment (a purchase, a new weapon). */
  glow(color: number): void;
  /** Starts the knock-out vanish. Returns false if it was already vanishing. */
  knockout(): boolean;
  /** Starts the respawn pop-in. Returns false if it was already popping in. */
  respawn(): boolean;
  /**
   * Updates the view for this frame. Returns 'knockout' or 'respawn' when the character's
   * alive flag changed without the matching event (so the caller can still show the poof).
   */
  update(
    c: Character,
    pose: Pose,
    kind: BadgeKind,
    dt: number,
    time: number,
    camera: THREE.Camera,
  ): 'knockout' | 'respawn' | null;
  dispose(): void;
};

type Rigged = Bones & {
  mesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  swoosh: THREE.Mesh;
  look: WeaponLook;
  style: AttackStyle;
};

function buildRig(
  root: THREE.Group,
  kit: CharacterKit,
  outfitId: OutfitId,
  weaponId: WeaponId,
  material: THREE.Material,
  swooshMaterial: THREE.Material,
): Rigged {
  const look = WEAPON_LOOKS[weaponId];
  const bones = makeBones(weaponMount(look));
  const mesh = new THREE.SkinnedMesh(kit.figure(outfitId, weaponId), material);
  mesh.name = 'figure';
  mesh.castShadow = true;
  // Generous fixed bounds (a raised hammer, a bazooka behind the shoulder), so frustum
  // culling never needs the animated pose.
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2);
  mesh.add(bones.body);
  root.add(mesh);
  const skeleton = new THREE.Skeleton(BONE_NAMES.map((name) => bones[name]));
  mesh.bind(skeleton);
  const swoosh = new THREE.Mesh(kit.swooshGeometry, swooshMaterial);
  swoosh.visible = false;
  swoosh.renderOrder = 5;
  bones.torso.add(swoosh);
  return { ...bones, mesh, skeleton, swoosh, look, style: look.style };
}

function dropRig(rig: Rigged): void {
  rig.mesh.removeFromParent();
  rig.skeleton.dispose();
}

/**
 * `cutout`: for everyone but the followed player, so a character standing between the camera
 * and the player turns see-through around the player, like trees do. null: always solid.
 */
export function createCharacterView(
  c: Character,
  kit: CharacterKit,
  cutout: CutoutUniforms | null = null,
): CharacterView {
  const root = new THREE.Group();
  root.name = `character:${c.id}`;

  const material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: kit.toonRamp });
  if (cutout !== null) applyCutout(material, cutout);
  const swooshMaterial = new THREE.MeshBasicMaterial({
    color: 0xf2ffff,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const blob = new THREE.Mesh(kit.blobGeometry, kit.blobMaterial);
  blob.position.y = 0.015;
  blob.renderOrder = 1;
  root.add(blob);

  const badge: BadgeView = createBadgeView();
  root.add(badge.sprite);

  const shieldUniforms: BubbleUniforms = { uOpacity: { value: 0 }, uTime: { value: 0 } };
  const shield = bubbleMaterial(shieldUniforms);
  const bubble = new THREE.Mesh(kit.bubbleGeometry, shield);
  bubble.position.y = 1.0;
  bubble.scale.set(0.9, 1.2, 0.9);
  bubble.renderOrder = 6;
  bubble.visible = false;
  root.add(bubble);

  let outfitId = c.outfitId;
  let weaponId = c.weaponId;
  let rig = buildRig(root, kit, outfitId, weaponId, material, swooshMaterial);
  let top = kit.parts(outfitId).top;

  let walkPhase = 0;
  let walkAmount = 0;
  let lastX = c.position.x;
  let lastZ = c.position.z;
  let facing = c.facing;
  let attackAge = Infinity;
  let hitAge = Infinity;
  let glowAge = Infinity;
  const glowColor = new THREE.Color();
  let weaponPopAge = Infinity;
  let koAge: number | null = c.alive ? null : VANISH_SECONDS;
  let popAge: number | null = null;
  let wasAlive = c.alive;

  const tmp = new THREE.Vector3();

  return {
    id: c.id,
    root,
    get top() {
      return top;
    },
    get facing() {
      return facing;
    },
    chest(out) {
      return out.set(root.position.x, 0.9, root.position.z);
    },
    muzzle(out) {
      root.updateWorldMatrix(true, false);
      rig.weapon.updateWorldMatrix(true, false);
      return out.set(...rig.look.tip).applyMatrix4(rig.weapon.matrixWorld);
    },
    attack() {
      attackAge = 0;
    },
    hit() {
      hitAge = 0;
    },
    glow(color) {
      glowAge = 0;
      glowColor.setHex(color);
    },
    knockout() {
      if (koAge !== null) return false;
      koAge = 0;
      popAge = null;
      return true;
    },
    respawn() {
      if (popAge !== null && popAge < POP_SECONDS) return false;
      popAge = 0;
      koAge = null;
      return true;
    },
    update(ch, pose, kind, dt, time, camera) {
      let changed: 'knockout' | 'respawn' | null = null;
      if (ch.outfitId !== outfitId || ch.weaponId !== weaponId) {
        // A new outfit (bought) pops in; a new weapon pops into the hand.
        if (ch.outfitId !== outfitId && ch.alive && koAge === null) popAge = 0;
        if (ch.weaponId !== weaponId) weaponPopAge = 0;
        outfitId = ch.outfitId;
        weaponId = ch.weaponId;
        dropRig(rig);
        rig = buildRig(root, kit, outfitId, weaponId, material, swooshMaterial);
        top = kit.parts(outfitId).top;
      }
      if (wasAlive && !ch.alive && koAge === null) {
        koAge = 0;
        changed = 'knockout';
      }
      if (!wasAlive && ch.alive && popAge === null) {
        popAge = 0;
        koAge = null;
        changed = 'respawn';
      }
      if (ch.alive) koAge = null;
      wasAlive = ch.alive;

      attackAge += dt;
      hitAge += dt;
      glowAge += dt;
      weaponPopAge += dt;
      if (koAge !== null) koAge += dt;
      if (popAge !== null) popAge += dt;

      root.position.set(pose.x, 0, pose.z);
      root.rotation.y = pose.facing;
      facing = pose.facing;
      const vanishing = koAge !== null && koAge < VANISH_SECONDS;
      root.visible = ch.alive || vanishing;
      badge.sprite.visible = ch.alive;
      if (!ch.alive) bubble.visible = false;
      if (!root.visible) {
        lastX = pose.x;
        lastZ = pose.z;
        return changed;
      }

      // Walk cycle from the distance actually covered since the last frame.
      const moved = Math.hypot(pose.x - lastX, pose.z - lastZ);
      lastX = pose.x;
      lastZ = pose.z;
      const step = moved < 2 ? moved : 0;
      const speed = dt > 0 ? step / dt : 0;
      walkAmount += (Math.min(1, speed / MOVE_SPEED) - walkAmount) * smoothing(10, dt);
      if (walkAmount < 0.01) walkAmount = 0;
      walkPhase = (walkPhase + walkPhaseStep(step)) % (Math.PI * 2);
      const walk = walkPose(walkPhase, walkAmount);
      const idle = breath(time) * (1 - walkAmount);

      rig.legL.rotation.x = walk.legL;
      rig.legR.rotation.x = walk.legR;
      rig.armL.rotation.set(walk.armL + idle * 0.03, 0, 0.14);

      const style = rig.style;
      const arm = attackPose(style, attackAge);
      rig.armR.rotation.set(arm.armX + walk.armR * WALK_ARM_SWING[style], 0, arm.armZ);
      rig.armR.position.z = arm.push;
      const swinging = (style === 'slash' || style === 'smash') && attackAge < ATTACK_SECONDS[style];
      rig.swoosh.visible = swinging && arm.trail > 0.01;
      swooshMaterial.opacity = arm.trail * SWOOSH_GAIN;
      rig.weapon.scale.setScalar(weaponPopAge < POP_SECONDS ? Math.max(0.01, popInScale(weaponPopAge)) : 1);

      const hp = hitPose(hitAge);
      const wobble = stunWobble(ch.stunTicks, time);
      rig.torso.rotation.set(walk.lean + hp.lean + arm.lean, arm.twist, walk.roll + wobble);
      rig.torso.scale.set(1, 1 + idle * 0.015, 1);
      rig.head.rotation.set(-walk.lean * 0.5 + idle * 0.02, -arm.twist * 0.5, -walk.roll - wobble * 1.5);
      rig.tail.rotation.set(0, tailWag(time, walkAmount), 0);
      const flap = Math.sin(time * (2.2 + walkAmount * 6)) * (0.12 + walkAmount * 0.18);
      rig.wingL.rotation.set(0, flap, 0);
      rig.wingR.rotation.set(0, -flap, 0);

      let sx = hp.sx;
      let sy = hp.sy;
      if (koAge !== null) {
        const v = vanishScale(koAge);
        sx *= v.sxz;
        sy *= v.sy;
      } else if (popAge !== null) {
        const s = popInScale(popAge);
        sx *= s;
        sy *= s;
        if (popAge >= POP_SECONDS) popAge = null;
      }
      rig.body.scale.set(sx, sy, sx);
      rig.body.position.y = walk.bob;

      const shielded = ch.alive && ch.protectedTicks > 0;
      bubble.visible = shielded;
      if (shielded) {
        shieldUniforms.uOpacity.value = Math.min(1, ch.protectedTicks / BUBBLE_FADE_TICKS) * Math.min(1, sx);
        shieldUniforms.uTime.value = time;
        bubble.scale.set(0.9 * sx, 1.2 * sy, 0.9 * sx);
        bubble.position.y = 1.0 * sy;
      }
      const flash = hp.flash * 0.9;
      const g = glowAge < GLOW_SECONDS ? Math.sin((glowAge / GLOW_SECONDS) * Math.PI) * 0.4 : 0;
      material.emissive.setRGB(flash + glowColor.r * g, flash + glowColor.g * g, flash + glowColor.b * g);

      // Badge: above the head, facing the camera, readable at any distance it is shown at.
      const distance = camera.position.distanceTo(tmp.set(pose.x, top, pose.z));
      const scale =
        BADGE_WORLD_WIDTH * badgeDistanceScale(distance) * (kind === 'self' ? SELF_BADGE_SCALE : 1);
      // Someone right in front of the camera would hide the player behind a huge badge.
      const opacity = badgeOpacity(distance) * (kind === 'self' ? 1 : badgeNearFade(distance));
      badge.sprite.scale.set(scale, (scale * BADGE_CANVAS.height) / BADGE_CANVAS.width, 1);
      badge.sprite.position.set(0, top * sy + 0.12, 0);
      badge.sprite.material.opacity = opacity;
      badge.sprite.visible = ch.alive && opacity > 0.01;
      if (badge.sprite.visible) {
        badge.update(
          { name: ch.name, kind, hp: ch.hp, selfie: kind === 'self' ? kit.selfie() : null },
          hpFraction(ch.hp, kit.maxHp),
        );
      }
      return changed;
    },
    dispose() {
      dropRig(rig);
      root.removeFromParent();
      material.dispose();
      swooshMaterial.dispose();
      shield.dispose();
      badge.dispose();
    },
  };
}
