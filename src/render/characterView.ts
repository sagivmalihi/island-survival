/**
 * One character on screen: its outfit model, walk/idle animation, sword swing, hit flash,
 * knock-out vanish, respawn pop-in and the badge above its head. Reads a Character every
 * frame; never changes it.
 */
import * as THREE from 'three';
import { MOVE_SPEED, weaponDef } from '../sim';
import type { Character, CharacterId, OutfitId, WeaponId } from '../sim';
import {
  POP_SECONDS,
  SWING_SECONDS,
  VANISH_SECONDS,
  breath,
  hitPose,
  popInScale,
  recoilPose,
  smoothing,
  stunWobble,
  swingPose,
  tailWag,
  vanishScale,
  walkPhaseStep,
  walkPose,
} from './animation';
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
import { OUTFIT_LOOKS, RIG, buildWeapon } from './characterModels';
import type { CharacterParts } from './characterModels';
import { applyCutout } from './cutout';
import type { CutoutUniforms } from './cutout';

/** Shared, cached resources for all character views of one renderer. */
export type CharacterKit = {
  parts(outfitId: OutfitId): CharacterParts;
  weapon(weaponId: WeaponId): THREE.BufferGeometry;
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

export function createCharacterKit(maxHp: number, selfie: () => CanvasImageSource | null): CharacterKit {
  const partsCache = new Map<OutfitId, CharacterParts>();
  const weaponCache = new Map<WeaponId, THREE.BufferGeometry>();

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

  return {
    parts(outfitId) {
      let p = partsCache.get(outfitId);
      if (p === undefined) {
        p = OUTFIT_LOOKS[outfitId].build();
        partsCache.set(outfitId, p);
      }
      return p;
    },
    weapon(weaponId) {
      let g = weaponCache.get(weaponId);
      if (g === undefined) {
        g = buildWeapon(weaponId);
        weaponCache.set(weaponId, g);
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
      for (const g of seen) g.dispose();
      partsCache.clear();
      weaponCache.clear();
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
  /** Height of the top of the head, metres. */
  readonly top: number;
  attack(weaponId: WeaponId): void;
  hit(): void;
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

type Rigged = {
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  tail: THREE.Group | null;
  wingL: THREE.Group | null;
  wingR: THREE.Group | null;
  weapon: THREE.Mesh;
  swoosh: THREE.Mesh;
};

function pivot(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  geometry: THREE.BufferGeometry | null,
  material: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (geometry !== null) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    g.add(mesh);
  }
  parent.add(g);
  return g;
}

function buildRig(
  root: THREE.Group,
  parts: CharacterParts,
  weapon: THREE.BufferGeometry,
  kit: CharacterKit,
  material: THREE.Material,
  swooshMaterial: THREE.Material,
): Rigged {
  const body = new THREE.Group();
  root.add(body);
  const legL = pivot(body, RIG.hipX, RIG.hipY, 0, parts.legL, material);
  const legR = pivot(body, -RIG.hipX, RIG.hipY, 0, parts.legR, material);
  const torso = pivot(body, 0, RIG.hipY, 0, parts.torso, material);
  const head = pivot(torso, 0, RIG.neckY, 0, parts.head, material);
  const [sx, sy] = RIG.shoulder;
  const armL = pivot(torso, sx, sy, 0, parts.armL, material);
  const armR = pivot(torso, -sx, sy, 0, parts.armR, material);
  const weaponMesh = new THREE.Mesh(weapon, material);
  weaponMesh.castShadow = true;
  weaponMesh.position.set(...RIG.hand);
  armR.add(weaponMesh);
  const tail = parts.tail === null ? null : pivot(torso, ...RIG.tail, parts.tail, material);
  const [wx, wy, wz] = RIG.wing;
  const wingL = parts.wingL === null ? null : pivot(torso, wx, wy, wz, parts.wingL, material);
  const wingR = parts.wingR === null ? null : pivot(torso, -wx, wy, wz, parts.wingR, material);
  const swoosh = new THREE.Mesh(kit.swooshGeometry, swooshMaterial);
  swoosh.visible = false;
  swoosh.renderOrder = 5;
  torso.add(swoosh);
  return { body, torso, head, armL, armR, legL, legR, tail, wingL, wingR, weapon: weaponMesh, swoosh };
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
  // As a plain string, so the comparison below still reads naturally while only one weapon exists.
  let weaponKey: string = weaponId;
  let rig = buildRig(root, kit.parts(outfitId), kit.weapon(weaponId), kit, material, swooshMaterial);
  let top = kit.parts(outfitId).top;

  let walkPhase = 0;
  let walkAmount = 0;
  let lastX = c.position.x;
  let lastZ = c.position.z;
  let attackAge = Infinity;
  let attackKind: 'melee' | 'projectile' = 'melee';
  let hitAge = Infinity;
  let koAge: number | null = c.alive ? null : VANISH_SECONDS;
  let popAge: number | null = null;
  let wasAlive = c.alive;

  const rebuild = (): void => {
    root.remove(rig.body);
    rig = buildRig(root, kit.parts(outfitId), kit.weapon(weaponId), kit, material, swooshMaterial);
    top = kit.parts(outfitId).top;
  };

  const tmp = new THREE.Vector3();

  return {
    id: c.id,
    root,
    get top() {
      return top;
    },
    chest(out) {
      return out.set(root.position.x, 0.9, root.position.z);
    },
    attack(w) {
      attackAge = 0;
      attackKind = weaponDef(w).attack.kind;
    },
    hit() {
      hitAge = 0;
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
      if (ch.outfitId !== outfitId || ch.weaponId !== weaponKey) {
        outfitId = ch.outfitId;
        weaponId = ch.weaponId;
        weaponKey = weaponId;
        rebuild();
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
      if (koAge !== null) koAge += dt;
      if (popAge !== null) popAge += dt;

      root.position.set(pose.x, 0, pose.z);
      root.rotation.y = pose.facing;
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

      const swing = attackKind === 'melee' ? swingPose(attackAge) : swingPose(Infinity);
      if (attackKind === 'projectile') {
        const recoil = recoilPose(attackAge);
        rig.armR.rotation.set(recoil.armX, 0, -0.1);
        rig.armR.position.z = recoil.push;
      } else {
        rig.armR.rotation.set(swing.armX + walk.armR, 0, swing.armZ);
        rig.armR.position.z = 0;
      }
      const swinging = attackKind === 'melee' && attackAge < SWING_SECONDS;
      rig.swoosh.visible = swinging && swing.trail > 0.01;
      swooshMaterial.opacity = swing.trail * SWOOSH_GAIN;

      const hp = hitPose(hitAge);
      const wobble = stunWobble(ch.stunTicks, time);
      rig.torso.rotation.set(walk.lean + hp.lean, swing.twist, walk.roll + wobble);
      rig.torso.scale.set(1, 1 + idle * 0.015, 1);
      rig.head.rotation.set(-walk.lean * 0.5 + idle * 0.02, -swing.twist * 0.5, -walk.roll - wobble * 1.5);
      if (rig.tail !== null) rig.tail.rotation.set(0, tailWag(time, walkAmount), 0);
      const flap = Math.sin(time * (2.2 + walkAmount * 6)) * (0.12 + walkAmount * 0.18);
      if (rig.wingL !== null) rig.wingL.rotation.set(0, flap, 0);
      if (rig.wingR !== null) rig.wingR.rotation.set(0, -flap, 0);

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
      material.emissive.setRGB(flash, flash, flash);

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
      root.removeFromParent();
      material.dispose();
      swooshMaterial.dispose();
      shield.dispose();
      badge.dispose();
    },
  };
}
