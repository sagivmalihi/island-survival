// Run from the repository root with Node 22. No editor or external services required.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AnimationMixer, Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const dir = fileURLToPath(new URL('.', import.meta.url));
const models = join(dir, '../../native/IslandSurvival/Assets/Island/Resources/Models');
const temp = mkdtempSync(join(tmpdir(), 'island-rig-'));

async function read(name, options) {
  const file = name + '.glb';
  execFileSync(process.execPath, [join(dir, 'dragon.js'), ...options], { cwd: temp });
  const bytes = readFileSync(join(temp, file));
  assert(bytes.equals(readFileSync(join(models, file))), file + ' differs from the Unity asset');
  if (name === 'IslandDragon') assert(bytes.equals(readFileSync(join(dir, file))), 'archived dragon changed');
  const data = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const skin = data.scene.getObjectByName(name);
  assert(skin.isSkinnedMesh && !Array.isArray(skin.material) && skin.material.vertexColors);
  assert.equal(skin.skeleton.bones.length, 15);
  assert.deepEqual(
    data.animations.map((c) => c.name),
    ['Idle', 'Scamper'],
  );
  const { skinWeight, skinIndex } = skin.geometry.attributes;
  for (let vertex = 0; vertex < skinWeight.count; vertex++) {
    let sum = 0;
    for (let i = 0; i < 4; i++) {
      sum += skinWeight.getComponent(vertex, i);
      assert(skinIndex.getComponent(vertex, i) < 15);
    }
    assert(Math.abs(sum - 1) < 1e-5);
  }
  return { ...data, skin };
}

function sample({ scene, skin, animations }) {
  const mixer = new AnimationMixer(scene);
  const v = new Vector3(),
    bounds = new Box3();
  const count = skin.geometry.attributes.position.count;
  const triangles = skin.geometry.index.count / 3;
  for (const clip of animations) {
    mixer.clipAction(clip).play();
    let low = Infinity,
      high = -Infinity;
    for (let i = 0; i < 48; i++) {
      mixer.setTime((i * clip.duration) / 48);
      scene.updateMatrixWorld(true);
      skin.skeleton.update();
      bounds.makeEmpty();
      for (let n = 0; n < count; n++) bounds.expandByPoint(skin.getVertexPosition(n, v));
      const size = bounds.getSize(v);
      assert(size.x > 0.52 && size.x < 2.35 && size.z > 0.62 && size.z < 2.25);
      assert(bounds.max.y > 1.12 && bounds.max.y < 2.1);
      low = Math.min(low, bounds.min.y);
      high = Math.max(high, bounds.min.y);
    }
    process.stdout.write(
      `${skin.name} · ${triangles} triangles · ${clip.name} · 48 poses · sole ${low.toFixed(3)} to ${high.toFixed(3)} m\n`,
    );
    assert(low > -0.1 && high < 0.22);
    mixer.stopAllAction();
  }
}

try {
  const a = await read('IslandDragon', []);
  const b = await read('IslandFox', ['--fox']);
  function rig({ skin, animations }) {
    return {
      joints: skin.skeleton.bones.map((bone) => [
        bone.name,
        bone.parent.isBone ? bone.parent.name : '',
        bone.position.toArray(),
      ]),
      bind: skin.skeleton.boneInverses.map((m) => m.toArray()),
      clips: animations.map((c) => c.tracks.map((t) => [t.name, t.times, t.values])),
    };
  }
  assert.deepEqual(rig(a), rig(b), 'different skeletons or animations');
  sample(a);
  sample(b);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
