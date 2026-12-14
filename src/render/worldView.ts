import * as THREE from 'three';
import type { Obstacle, World, WorldId } from '../sim';

/** How each world looks. Keyed by WorldId, so a new world fails typecheck until it has a look. */
type WorldLook = {
  sky: number;
  fogNear: number;
  fogFar: number;
  ground: number;
  /** Colour of the endless plane outside the playable area (sea, deep sand, wasteland). */
  outside: number;
  hemisphereSky: number;
  hemisphereGround: number;
  sunIntensity: number;
  circle: { base: number; top: number | null };
  box: number;
};

const LOOKS: Record<WorldId, WorldLook> = {
  nature: {
    sky: 0x8fd3ff,
    fogNear: 35,
    fogFar: 110,
    ground: 0x6cbf4f,
    outside: 0x3fa7d6,
    hemisphereSky: 0xdff4ff,
    hemisphereGround: 0x4a7a32,
    sunIntensity: 2.2,
    circle: { base: 0x8a5a2b, top: 0x2f8f3a },
    box: 0x9a9a9a,
  },
  underwater: {
    sky: 0x1f7fa3,
    fogNear: 8,
    fogFar: 55,
    ground: 0xd8c38a,
    outside: 0xb49d63,
    hemisphereSky: 0x9fe8ff,
    hemisphereGround: 0x3b6b6b,
    sunIntensity: 1.4,
    circle: { base: 0xff7a8a, top: 0xffb36b },
    box: 0x5b6b73,
  },
  city: {
    sky: 0xb7c0c7,
    fogNear: 25,
    fogFar: 95,
    ground: 0x7d7d78,
    outside: 0x5d5a52,
    hemisphereSky: 0xf0f0ea,
    hemisphereGround: 0x55524a,
    sunIntensity: 1.8,
    circle: { base: 0x6e6e6e, top: null },
    box: 0xb9a58c,
  },
};

function obstacleMesh(o: Obstacle, look: WorldLook): THREE.Object3D {
  if (o.kind === 'box') {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(o.halfWidth * 2, o.height, o.halfDepth * 2),
      new THREE.MeshLambertMaterial({ color: look.box }),
    );
    mesh.position.set(o.x, o.height / 2, o.z);
    return mesh;
  }
  const group = new THREE.Group();
  group.position.set(o.x, 0, o.z);
  const trunkHeight = look.circle.top === null ? o.height : o.height * 0.45;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(o.radius * 0.55, o.radius * 0.7, trunkHeight, 10),
    new THREE.MeshLambertMaterial({ color: look.circle.base }),
  );
  trunk.position.y = trunkHeight / 2;
  group.add(trunk);
  if (look.circle.top !== null) {
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(o.radius * 1.9, 12, 10),
      new THREE.MeshLambertMaterial({ color: look.circle.top }),
    );
    crown.position.y = trunkHeight + o.radius * 1.4;
    crown.scale.y = 1.25;
    group.add(crown);
  }
  return group;
}

/** Builds the static part of the scene (sky, lights, ground, obstacles) for a world. */
export function buildWorld(scene: THREE.Scene, world: World): void {
  const look = LOOKS[world.id];
  scene.background = new THREE.Color(look.sky);
  scene.fog = new THREE.Fog(look.sky, look.fogNear, look.fogFar);

  scene.add(new THREE.HemisphereLight(look.hemisphereSky, look.hemisphereGround, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, look.sunIntensity);
  sun.position.set(30, 50, 20);
  scene.add(sun);

  const b = world.bounds;
  const width = b.maxX - b.minX;
  const depth = b.maxZ - b.minZ;

  const outside = new THREE.Mesh(
    new THREE.PlaneGeometry(1000, 1000),
    new THREE.MeshLambertMaterial({ color: look.outside }),
  );
  outside.rotation.x = -Math.PI / 2;
  outside.position.y = -0.05;
  scene.add(outside);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshLambertMaterial({ color: look.ground }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2);
  scene.add(ground);

  for (const o of world.obstacles) scene.add(obstacleMesh(o, look));
}
