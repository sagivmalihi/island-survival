// Run from the repository root with Node 22. No editor or external services required.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AnimationMixer, Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { finish } from './skin.js';

const dir = fileURLToPath(new URL('.', import.meta.url));
const models = join(dir, '../../native/IslandSurvival/Assets/Island/Resources/Models');
const temp = mkdtempSync(join(tmpdir(), 'island-rig-'));

const expected = [
  'Dragon',
  'Fox',
  'Cat',
  'Unicorn',
  'Wolf',
  'Axolotl',
  'Robot',
  'Bunny',
  'Panda',
  'Explorer',
  'Capybara',
  'Penguin',
];

async function parse(name, bytes) {
  const data = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const skin = data.scene.getObjectByName(name);
  assert(skin.isSkinnedMesh && !Array.isArray(skin.material) && skin.material.vertexColors);
  assert.equal(skin.skeleton.bones.length, 15);
  return { ...data, skin };
}

async function read(name) {
  const file = name + '.glb';
  const bytes = readFileSync(join(temp, file));
  assert(bytes.equals(readFileSync(join(models, file))), file + ' differs from the Unity asset');
  const data = await parse(name, bytes);
  const { skin } = data;
  assert.equal(data.scene.getObjectsByProperty('isMesh', true).length, 1, name + ' needs one mesh');
  assert.deepEqual(
    data.animations.map((c) => c.name),
    ['Idle', 'Scamper'],
  );
  const { skinWeight, skinIndex, normal, uv, color } = skin.geometry.attributes;
  assert.deepEqual(skin.morphTargetDictionary, { Blink: 0 });
  const [blink] = skin.geometry.morphAttributes.position;
  const n = new Vector3();
  const finishes = new Set(Object.values(finish));
  const regions = new Set();
  const headRegions = new Set();
  const eyes = new Box3();
  const tile = (v) => Math.floor(uv.getX(v));
  const { index } = skin.geometry;
  for (let i = 0; i < index.count; i += 3) {
    const id = tile(index.getX(i));
    assert(finishes.has(id % 8));
    regions.add(Math.floor(id / 8));
    assert.equal(tile(index.getX(i + 1)), id, 'mixed finishes across a triangle');
    assert.equal(tile(index.getX(i + 2)), id, 'mixed finishes across a triangle');
  }
  assert.deepEqual(
    regions,
    new Set([0, 1, 2, 3, 4]),
    name + ' needs fixed colors, coat, secondary, trim and iris',
  );
  for (let vertex = 0; vertex < skinWeight.count; vertex++) {
    let sum = 0;
    for (let i = 0; i < 4; i++) {
      sum += skinWeight.getComponent(vertex, i);
      assert(skinIndex.getComponent(vertex, i) < 15);
    }
    assert(Math.abs(sum - 1) < 1e-5);
    assert(Math.abs(n.fromBufferAttribute(normal, vertex).lengthSq() - 1) < 1e-5);
    const u = uv.getX(vertex) - tile(vertex);
    assert(u >= 0.124 && u <= 0.876, 'palette precision margin');
    assert(uv.getY(vertex) >= 0 && uv.getY(vertex) <= 1);
    const joint = skin.skeleton.bones[skinIndex.getX(vertex)].name;
    const region = Math.floor(tile(vertex) / 8);
    if (joint === 'Hood') headRegions.add(region);
    const moves = n.fromBufferAttribute(blink, vertex).lengthSq() !== 0;
    if (region === 4) assert(moves, name + ' iris must follow the blink');
    if (moves) {
      assert.equal(joint, 'Hood');
      eyes.expandByPoint(n);
    }
  }
  // A coat prompt recolors the face frame on the robot and fur on animals.
  // The explorer wears a dyed jacket and keeps a fixed complexion.
  assert.equal(headRegions.has(1), name !== 'IslandExplorer', name + ' head dye');
  assert(headRegions.has(2), name + ' missing secondary head color');
  assert(eyes.min.y < -0.08 && eyes.max.y > 0.08, 'lids should meet from both sides');
  assert(
    color.array.every((c) => c >= 0 && c <= 1),
    'color out of range',
  );
  return data;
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
      skin.morphTargetInfluences[0] = (i % 3) / 2;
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
  // The supplied study is the reference for the joint hierarchy, bind poses,
  // and motion. Only the playable costumes are regenerated by dragon.js.
  const archive = readFileSync(join(dir, 'IslandDragon.glb'));
  assert.equal(
    createHash('sha256').update(archive).digest('hex'),
    'b705734891123ee63b50f70ddff750131e12b11b89c5982878c511fb7a035b79',
    'archived dragon changed',
  );
  const original = await parse('IslandDragon', archive);
  execFileSync(process.execPath, [join(dir, 'dragon.js'), '--all'], { cwd: temp });
  const files = expected.map((species) => 'Island' + species);
  assert.deepEqual(
    readdirSync(temp).sort(),
    files.map((name) => name + '.glb').sort(),
    'unexpected costume set',
  );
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
  const reference = rig(original);
  for (const name of files) {
    const model = await read(name);
    assert.deepEqual(rig(model), reference, name + ' changed the original rig or animation');
    sample(model);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
