/**
 * Things lying in the world: spinning, bobbing gold coins (one instanced mesh for all of
 * them), weapon pickups that show the actual weapon turning in a golden glow, and the teleport:
 * a floating magic crystal with stars circling it over a turning rune ring. Synced with
 * GameState every frame, so pickups that appear or disappear mid-game just show up or go away.
 */
import * as THREE from 'three';
import type { EntityId, GameState, Pickup, WeaponId } from '../sim';
import { WEAPON_LOOKS, buildWeapon } from './characterModels';
import { glowTexture } from './effectsView';
import { cyl, merge, part } from './geometry';
import { hash01 } from './hash';

type ItemKind = Exclude<Pickup['kind'], 'coin'>;

/** Glow colour of each item kind. Keyed by kind, so a new pickup kind needs a look here. */
const ITEM_GLOW: Record<ItemKind, number> = {
  weapon: 0xffd84a,
  teleport: 0xb06bff,
};

const COIN_HEIGHT = 0.6;
const ITEM_HEIGHT = 0.95;
/** Longest side of a weapon lying as a pickup, metres: bigger than held, to see it from afar. */
const WEAPON_PICKUP_SIZE = 1.25;

export type PickupsView = {
  readonly group: THREE.Group;
  captureBeforeTick(state: GameState): void;
  update(state: GameState, alpha: number, time: number): void;
  dispose(): void;
};

function coinGeometry(): THREE.BufferGeometry {
  return merge([
    part(cyl(0.3, 0.3, 0.07, 24), 0xf0b417, { rot: [Math.PI / 2, 0, 0] }),
    part(cyl(0.22, 0.22, 0.09, 20), 0xffe066, { rot: [Math.PI / 2, 0, 0] }),
    part(cyl(0.12, 0.12, 0.1, 5), 0xf0b417, { rot: [Math.PI / 2, 0, 0] }),
  ]);
}

/** A little five-pointed star, flat, for the stars circling the teleport crystal. */
function smallStar(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? 0.09 : 0.04;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
  g.center();
  return g;
}

/** A flat ring with eight notches, like a ring of runes on the ground. */
function runeRing(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    part(new THREE.RingGeometry(0.62, 0.7, 40), 0xffffff, { rot: [-Math.PI / 2, 0, 0] }),
    part(new THREE.RingGeometry(0.44, 0.48, 32), 0xffffff, { rot: [-Math.PI / 2, 0, 0] }),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(
      part(new THREE.CircleGeometry(0.05, 4), 0xffffff, {
        at: [Math.sin(a) * 0.57, 0, Math.cos(a) * 0.57],
        rot: [-Math.PI / 2, 0, a],
      }),
    );
  }
  return merge(parts);
}

export function createPickupsView(): PickupsView {
  const group = new THREE.Group();
  group.name = 'pickups';
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // ---- coins ----
  const coinGeo = keep(coinGeometry());
  const coinMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x5a3c00 }));
  let coinCapacity = 0;
  let coins: THREE.InstancedMesh | null = null;
  const ensureCoins = (n: number): THREE.InstancedMesh => {
    if (coins !== null && n <= coinCapacity) return coins;
    if (coins !== null) {
      group.remove(coins);
      coins.dispose();
    }
    coinCapacity = Math.max(64, Math.ceil(n * 1.5));
    coins = new THREE.InstancedMesh(coinGeo, coinMat, coinCapacity);
    coins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    coins.frustumCulled = false;
    coins.castShadow = true;
    coins.count = 0;
    group.add(coins);
    return coins;
  };

  // ---- items (weapon, teleport) ----
  const glowTex = keep(glowTexture());
  const haloMaterials = new Map<ItemKind, THREE.SpriteMaterial>();
  const halo = (kind: ItemKind): THREE.SpriteMaterial => {
    let m = haloMaterials.get(kind);
    if (m === undefined) {
      m = keep(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: ITEM_GLOW[kind],
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      haloMaterials.set(kind, m);
    }
    return m;
  };
  const weaponMaterial = keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x4a3a14 }));
  const weaponRingMaterial = keep(
    new THREE.MeshBasicMaterial({ color: ITEM_GLOW.weapon, transparent: true, opacity: 0.85 }),
  );
  const weaponRingGeo = keep(new THREE.TorusGeometry(0.5, 0.03, 6, 36));
  const crystalGeo = keep(new THREE.OctahedronGeometry(0.22, 0));
  crystalGeo.scale(1, 1.7, 1);
  const crystalMaterial = keep(
    new THREE.MeshLambertMaterial({
      color: 0xd9b8ff,
      emissive: 0x7a3fd8,
      emissiveIntensity: 0.75,
      flatShading: true,
    }),
  );
  const crystalCoreMaterial = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const coreGeo = keep(new THREE.OctahedronGeometry(0.09, 0));
  coreGeo.scale(1, 1.7, 1);
  const starGeo = keep(smallStar());
  const starMaterial = keep(new THREE.MeshBasicMaterial({ color: 0xfff27a }));
  const runeGeo = keep(runeRing());
  const runeMaterial = keep(
    new THREE.MeshBasicMaterial({
      color: 0xc08cff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );

  /** A weapon's model, turned for show and centred on its middle, so it spins in place. */
  type WeaponModel = { geometry: THREE.BufferGeometry; offset: THREE.Vector3; scale: number };
  const weaponModels = new Map<WeaponId, WeaponModel>();
  const weaponModel = (id: WeaponId): WeaponModel => {
    let m = weaponModels.get(id);
    if (m === undefined) {
      const geometry = keep(buildWeapon(id));
      const [rx, ry, rz] = WEAPON_LOOKS[id].display;
      geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
      geometry.computeBoundingBox();
      const offset = new THREE.Vector3();
      const size = new THREE.Vector3();
      geometry.boundingBox?.getCenter(offset).negate();
      geometry.boundingBox?.getSize(size);
      const longest = Math.max(0.1, size.x, size.y, size.z);
      m = { geometry, offset, scale: WEAPON_PICKUP_SIZE / longest };
      weaponModels.set(id, m);
    }
    return m;
  };

  type ItemView = {
    root: THREE.Group;
    spinner: THREE.Object3D;
    ring: THREE.Object3D;
    extra: THREE.Object3D | null;
    phase: number;
  };
  const items = new Map<EntityId, ItemView>();

  const makeItem = (p: Exclude<Pickup, { kind: 'coin' }>): ItemView => {
    const root = new THREE.Group();
    root.name = `pickup:${p.kind}`;
    const glow = new THREE.Sprite(halo(p.kind));
    root.add(glow);
    const spinner = new THREE.Group();
    root.add(spinner);
    let ring: THREE.Object3D;
    let extra: THREE.Object3D | null = null;
    switch (p.kind) {
      case 'weapon': {
        glow.scale.setScalar(1.9);
        const model = weaponModel(p.weaponId);
        const mesh = new THREE.Mesh(model.geometry, weaponMaterial);
        mesh.position.copy(model.offset);
        mesh.castShadow = true;
        spinner.scale.setScalar(model.scale);
        spinner.add(mesh);
        ring = new THREE.Mesh(weaponRingGeo, weaponRingMaterial);
        root.add(ring);
        break;
      }
      case 'teleport': {
        glow.scale.setScalar(1.7);
        const crystal = new THREE.Mesh(crystalGeo, crystalMaterial);
        crystal.castShadow = true;
        spinner.add(crystal, new THREE.Mesh(coreGeo, crystalCoreMaterial));
        // Three stars circling the crystal.
        const stars = new THREE.Group();
        for (let i = 0; i < 3; i++) {
          const star = new THREE.Mesh(starGeo, starMaterial);
          const a = (i / 3) * Math.PI * 2;
          star.position.set(Math.sin(a) * 0.48, Math.sin(a * 2) * 0.12, Math.cos(a) * 0.48);
          stars.add(star);
        }
        root.add(stars);
        extra = stars;
        // The rune ring lies on the ground under it.
        ring = new THREE.Mesh(runeGeo, runeMaterial);
        ring.position.y = -ITEM_HEIGHT + 0.04;
        ring.renderOrder = 2;
        root.add(ring);
        break;
      }
    }
    group.add(root);
    return { root, spinner, ring, extra, phase: hash01(p.id, 7) * Math.PI * 2 };
  };

  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();

  return {
    group,
    captureBeforeTick() {
      // Pickups do not move between ticks.
    },
    update(state, _alpha, time) {
      // Coins.
      let coinCount = 0;
      for (const p of state.pickups) if (p.kind === 'coin') coinCount++;
      const coinMesh = ensureCoins(coinCount);
      let i = 0;
      const seen = new Set<EntityId>();
      for (const p of state.pickups) {
        if (!Number.isFinite(p.position.x) || !Number.isFinite(p.position.z)) continue;
        if (p.kind === 'coin') {
          const phase = hash01(p.id, 3) * Math.PI * 2;
          const big = 1 + Math.min(0.5, Math.max(0, p.amount - 1) * 0.08);
          euler.set(0, time * 2.6 + phase, 0);
          matrix.compose(
            pos.set(p.position.x, COIN_HEIGHT + Math.sin(time * 2.4 + phase) * 0.09, p.position.z),
            quat.setFromEuler(euler),
            scale.setScalar(big),
          );
          coinMesh.setMatrixAt(i++, matrix);
          continue;
        }
        seen.add(p.id);
        let view = items.get(p.id);
        if (view === undefined) {
          view = makeItem(p);
          items.set(p.id, view);
        }
        const bob = Math.sin(time * 2 + view.phase) * 0.1;
        view.root.position.set(p.position.x, ITEM_HEIGHT + bob, p.position.z);
        view.spinner.rotation.y = time * 1.8 + view.phase;
        switch (p.kind) {
          case 'weapon':
            view.ring.rotation.set(Math.PI / 2 + Math.sin(time * 1.3 + view.phase) * 0.35, 0, time * 0.7);
            break;
          case 'teleport':
            view.ring.position.y = -ITEM_HEIGHT - bob + 0.04;
            view.ring.rotation.y = -time * 0.9;
            view.ring.scale.setScalar(1 + Math.sin(time * 3 + view.phase) * 0.06);
            if (view.extra !== null) view.extra.rotation.y = time * 2.4 + view.phase;
            break;
        }
      }
      coinMesh.count = i;
      coinMesh.visible = i > 0;
      if (i > 0) coinMesh.instanceMatrix.needsUpdate = true;
      for (const [id, view] of items) {
        if (!seen.has(id)) {
          view.root.removeFromParent();
          items.delete(id);
        }
      }
    },
    dispose() {
      for (const view of items.values()) view.root.removeFromParent();
      items.clear();
      coins?.dispose();
      for (const d of disposables) d.dispose();
      group.removeFromParent();
    },
  };
}
