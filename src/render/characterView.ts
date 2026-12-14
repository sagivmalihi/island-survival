import * as THREE from 'three';
import { outfitDef } from '../sim';
import type { Character, OutfitId } from '../sim';

/**
 * Placeholder look per outfit until real models exist. Keyed by OutfitId, so adding an
 * outfit to src/sim/data/outfits.ts fails typecheck here until it has a look.
 */
const OUTFIT_COLORS: Record<OutfitId, { body: number; accent: number }> = {
  dress: { body: 0xe85d9a, accent: 0xffd1e6 },
  pantsShirt: { body: 0x3d7bd9, accent: 0x2b3a4a },
  knight: { body: 0xa9b4c2, accent: 0x5b6b7a },
  wolf: { body: 0x7b8087, accent: 0xd9d9d9 },
  cat: { body: 0xf0a04b, accent: 0xfff0dc },
  dragon: { body: 0x3faa5a, accent: 0xf5d042 },
  unicorn: { body: 0xf7f2ff, accent: 0xc58cff },
};

const SKIN = 0xf2c9a0;
const PLAYER_RING = 0xffd400;
const NPC_RING = 0xff5a5a;

/** Seconds a sword swing takes on screen. */
const SWING_SECONDS = 0.25;

export type CharacterView = {
  root: THREE.Group;
  /** Starts the attack animation. */
  swing(): void;
  /** Advances animations by `dt` seconds. */
  animate(dt: number, walking: boolean): void;
};

export function createCharacterView(c: Character): CharacterView {
  const colors = OUTFIT_COLORS[c.outfitId];
  const isAnimal = outfitDef(c.outfitId).kind === 'animal';
  const root = new THREE.Group();
  root.name = `character:${c.id}`;

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  // A ring on the ground: yellow for real players, red for computer characters.
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.68, 28),
    new THREE.MeshBasicMaterial({ color: c.kind === 'player' ? PLAYER_RING : NPC_RING }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  root.add(ring);

  const figure = new THREE.Group();
  root.add(figure);

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.33, 0.6, 6, 14),
    new THREE.MeshLambertMaterial({ color: colors.body }),
  );
  body.position.y = 0.68;
  figure.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 18, 14),
    new THREE.MeshLambertMaterial({ color: isAnimal ? colors.body : SKIN }),
  );
  head.position.y = 1.42;
  figure.add(head);

  // Eyes on the front (+z), so you can tell which way a character faces.
  const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x1b1b1b });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeMaterial);
    eye.position.set(side * 0.11, 1.47, 0.26);
    figure.add(eye);
  }

  if (isAnimal) {
    const earMaterial = new THREE.MeshLambertMaterial({ color: colors.accent });
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 8), earMaterial);
      ear.position.set(side * 0.17, 1.72, 0);
      figure.add(ear);
    }
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: colors.accent }),
    );
    hair.position.y = 1.45;
    hair.rotation.x = -0.25;
    figure.add(hair);
  }

  // Sword in the right hand (the character's right is -x when it faces +z).
  const swordArm = new THREE.Group();
  swordArm.position.set(-0.42, 0.85, 0.05);
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.7, 0.03),
    new THREE.MeshLambertMaterial({ color: 0xe6edf3 }),
  );
  blade.position.y = 0.42;
  const hilt = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.06, 0.06),
    new THREE.MeshLambertMaterial({ color: 0x8a5a2b }),
  );
  hilt.position.y = 0.06;
  swordArm.add(blade, hilt);
  swordArm.rotation.x = 0.5;
  figure.add(swordArm);

  let swingLeft = 0;
  let walkPhase = 0;

  return {
    root,
    swing() {
      swingLeft = SWING_SECONDS;
    },
    animate(dt, walking) {
      if (swingLeft > 0) {
        swingLeft = Math.max(0, swingLeft - dt);
        const t = 1 - swingLeft / SWING_SECONDS;
        swordArm.rotation.x = 0.5 + Math.sin(t * Math.PI) * 1.6;
      } else {
        swordArm.rotation.x = 0.5;
      }
      walkPhase = walking ? walkPhase + dt * 12 : 0;
      figure.position.y = walking ? Math.abs(Math.sin(walkPhase)) * 0.08 : 0;
    },
  };
}
