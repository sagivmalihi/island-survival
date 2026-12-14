/**
 * Things lying in the world and shots in flight: spinning, bobbing gold coins (one instanced
 * mesh for all of them), glowing items for weapon and teleport pickups, and a generic glowing
 * bolt for every projectile. Synced with GameState every frame, so pickups and projectiles
 * that appear or disappear mid-game just show up or go away.
 */
import * as THREE from 'three';
import type { EntityId, GameState, Pickup, WeaponId } from '../sim';
import { buildWeapon } from './characterModels';
import { cyl, merge, part } from './geometry';
import { hash01 } from './hash';

type ItemKind = Exclude<Pickup['kind'], 'coin'>;

/** Glow colour of each item kind. Keyed by kind, so a new pickup kind needs a look here. */
const ITEM_GLOW: Record<ItemKind, { glow: number; orb: number }> = {
  weapon: { glow: 0xffd84a, orb: 0xffe680 },
  teleport: { glow: 0xb06bff, orb: 0xd6a8ff },
};

const COIN_HEIGHT = 0.6;
const ITEM_HEIGHT = 0.9;
const PROJECTILE_HEIGHT = 1.0;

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

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx !== null) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
  const orbGeo = keep(new THREE.IcosahedronGeometry(0.22, 1));
  const ringGeo = keep(new THREE.TorusGeometry(0.42, 0.03, 6, 32));
  const itemMaterials = new Map<string, THREE.Material>();
  const haloMaterials = new Map<ItemKind, THREE.SpriteMaterial>();
  const material = (key: string, make: () => THREE.Material): THREE.Material => {
    let m = itemMaterials.get(key);
    if (m === undefined) {
      m = keep(make());
      itemMaterials.set(key, m);
    }
    return m;
  };
  const weaponGeos = new Map<WeaponId, THREE.BufferGeometry>();
  const weaponGeo = (id: WeaponId): THREE.BufferGeometry => {
    let g = weaponGeos.get(id);
    if (g === undefined) {
      g = keep(buildWeapon(id));
      weaponGeos.set(id, g);
    }
    return g;
  };

  type ItemView = { root: THREE.Group; spinner: THREE.Object3D; ring: THREE.Object3D; phase: number };
  const items = new Map<EntityId, ItemView>();

  const makeItem = (p: Exclude<Pickup, { kind: 'coin' }>): ItemView => {
    const look = ITEM_GLOW[p.kind];
    const root = new THREE.Group();
    let haloMaterial = haloMaterials.get(p.kind);
    if (haloMaterial === undefined) {
      haloMaterial = keep(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: look.glow,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      haloMaterials.set(p.kind, haloMaterial);
    }
    const halo = new THREE.Sprite(haloMaterial);
    halo.scale.setScalar(1.5);
    root.add(halo);
    let spinner: THREE.Object3D;
    if (p.kind === 'weapon') {
      const mesh = new THREE.Mesh(
        weaponGeo(p.weaponId),
        material('weapon', () => new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x403010 })),
      );
      mesh.rotation.set(-Math.PI / 2 + 0.4, 0, 0);
      mesh.position.y = -0.3;
      mesh.castShadow = true;
      spinner = new THREE.Group();
      spinner.add(mesh);
    } else {
      spinner = new THREE.Mesh(
        orbGeo,
        material(
          `orb:${p.kind}`,
          () =>
            new THREE.MeshLambertMaterial({
              color: look.orb,
              emissive: look.glow,
              emissiveIntensity: 0.6,
              flatShading: true,
            }),
        ),
      );
    }
    root.add(spinner);
    const ring = new THREE.Mesh(
      ringGeo,
      material(
        `ring:${p.kind}`,
        () => new THREE.MeshBasicMaterial({ color: look.glow, transparent: true, opacity: 0.8 }),
      ),
    );
    root.add(ring);
    group.add(root);
    return { root, spinner, ring, phase: hash01(p.id, 7) * Math.PI * 2 };
  };

  // ---- projectiles ----
  const boltGeo = keep(new THREE.CapsuleGeometry(0.07, 0.5, 3, 8));
  boltGeo.rotateX(Math.PI / 2);
  const boltMat = keep(new THREE.MeshBasicMaterial({ color: 0xfff3a6 }));
  const boltGlowMat = keep(
    new THREE.MeshBasicMaterial({
      color: 0xffb02e,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  let boltCapacity = 0;
  let bolts: THREE.InstancedMesh | null = null;
  let boltGlow: THREE.InstancedMesh | null = null;
  const ensureBolts = (n: number): [THREE.InstancedMesh, THREE.InstancedMesh] => {
    if (bolts !== null && boltGlow !== null && n <= boltCapacity) return [bolts, boltGlow];
    for (const m of [bolts, boltGlow]) {
      if (m !== null) {
        group.remove(m);
        m.dispose();
      }
    }
    boltCapacity = Math.max(32, Math.ceil(n * 1.5));
    bolts = new THREE.InstancedMesh(boltGeo, boltMat, boltCapacity);
    boltGlow = new THREE.InstancedMesh(boltGeo, boltGlowMat, boltCapacity);
    for (const m of [bolts, boltGlow]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      group.add(m);
    }
    return [bolts, boltGlow];
  };
  const previous = new Map<EntityId, { x: number; z: number }>();

  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();

  return {
    group,
    captureBeforeTick(state) {
      previous.clear();
      for (const p of state.projectiles) previous.set(p.id, { x: p.position.x, z: p.position.z });
    },
    update(state, alpha, time) {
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
        view.root.position.set(
          p.position.x,
          ITEM_HEIGHT + Math.sin(time * 2 + view.phase) * 0.1,
          p.position.z,
        );
        view.spinner.rotation.y = time * 1.8 + view.phase;
        view.ring.rotation.set(Math.PI / 2 + Math.sin(time * 1.3 + view.phase) * 0.35, 0, time * 0.7);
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

      // Projectiles, drawn between their last two tick positions.
      const [boltMesh, glowMesh] = ensureBolts(state.projectiles.length);
      let b = 0;
      for (const p of state.projectiles) {
        if (!Number.isFinite(p.position.x) || !Number.isFinite(p.position.z)) continue;
        const prev = previous.get(p.id);
        const x = prev === undefined ? p.position.x : prev.x + (p.position.x - prev.x) * alpha;
        const z = prev === undefined ? p.position.z : prev.z + (p.position.z - prev.z) * alpha;
        const yaw = Math.atan2(p.velocity.x, p.velocity.z);
        quat.setFromEuler(euler.set(0, Number.isFinite(yaw) ? yaw : 0, 0));
        matrix.compose(pos.set(x, PROJECTILE_HEIGHT, z), quat, scale.setScalar(1));
        boltMesh.setMatrixAt(b, matrix);
        matrix.compose(pos, quat, scale.set(2.2, 2.2, 1.3));
        glowMesh.setMatrixAt(b, matrix);
        b++;
      }
      for (const m of [boltMesh, glowMesh]) {
        m.count = b;
        m.visible = b > 0;
        if (b > 0) m.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      for (const view of items.values()) view.root.removeFromParent();
      items.clear();
      for (const m of [coins, bolts, boltGlow]) m?.dispose();
      for (const d of disposables) d.dispose();
      group.removeFromParent();
    },
  };
}
