// Run from the repository root with Node 22. No editor or external services required.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AnimationMixer, Box3, Matrix4, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { finish } from './skin.js';
import { files } from './animals.js';

const dir = fileURLToPath(new URL('.', import.meta.url));
const models = join(dir, '../../native/IslandSurvival/Assets/Island/Resources/Models');
const temp = mkdtempSync(join(tmpdir(), 'island-rig-'));
const temp4 = mkdtempSync(join(tmpdir(), 'island-four-'));
const study = mkdtempSync(join(tmpdir(), 'island-study-'));

// The upright costumes from dragon.js --all: one shared 15-joint rig, checked strictly
// below. The animals are four-legged (`converted`); dragon.js with no argument still
// writes the upright dragon study, which is checked against the archived rig only.
const expected = ['Robot', 'Explorer', 'Penguin'];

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

// ---------------------------------------------------------------- four-legged family
// The animals built by animals.js on quadruped.js, checked against ANIMALS-CONTRACT.md and the
// runtime's requirements (see ANIMALS.md).

const parents = {
  Root: '',
  Chest: 'Root',
  Neck: 'Chest',
  Hood: 'Neck',
  Tail: 'Root',
  Tip: 'Tail',
  ThighL: 'Root',
  ShinL: 'ThighL',
  FootL: 'ShinL',
  ThighR: 'Root',
  ShinR: 'ThighR',
  FootR: 'ShinR',
  ArmL: 'Chest',
  ForeL: 'ArmL',
  PawL: 'ForeL',
  ArmR: 'Chest',
  ForeR: 'ArmR',
  PawR: 'ForeR',
  Saddle: 'Chest',
  WingL: 'Saddle',
  WingR: 'Saddle',
  Crown: 'Hood',
  Rump: 'Root',
};
const sockets = ['Crown', 'Saddle', 'WingL', 'WingR', 'Rump'];
// Species with real wings (skeleton.wings): WingL/R, and joints under them, carry weights
// and are keyed in every clip; their rest stays the socket's. The size band is measured
// on the body without the wings; the folded wings may stand above the head, up to 1.4 m,
// and be up to 1.1 m across.
const winged = ['Dragon'];
// Species in species/ whose GLB has landed in Unity. A species file not listed here is
// still being built and is not checked; the lead adds it when its GLB replaces the old one.
const converted = ['Wolf', 'Fox', 'Cat', 'Unicorn', 'Panda', 'Capybara', 'Bunny', 'Axolotl', 'Dragon'];
// Size at rest, from ANIMALS-ART.md: top of the head by build, at least 0.48 m across (0.6 m for
// the axolotl), nose to rump 0.9 to 1.45 m.
// `tall` is for a horn or long ears on top of a head that is itself in the band.
const builds = { big: [0.95, 1.4], tall: [0.95, 1.6], small: [0.8, 1.1], low: [0.55, 0.7] };
const build = {
  Wolf: 'big',
  Unicorn: 'tall',
  Panda: 'big',
  Dragon: 'big',
  Fox: 'small',
  Cat: 'small',
  Capybara: 'small',
  Bunny: 'tall',
  Axolotl: 'low',
};
const feet = { FootL: 'LH', FootR: 'RH', PawL: 'LF', PawR: 'RF' };
const loops = ['Idle', 'Scamper', 'Gallop', 'Swim'];
const near = (a, b, e = 1e-5) => Math.abs(a - b) <= e;

// The GLB's own JSON chunk, to see node and mesh names before the loader renames them.
function json(bytes) {
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8'));
}

// The pad under each foot joint: the vertices within 1 cm of its lowest point, and the
// one nearest their centre, followed through the clips.
function pads(skin) {
  const { position, skinIndex, skinWeight } = skin.geometry.attributes;
  const bones = skin.skeleton.bones;
  const out = {};
  for (const name of Object.keys(feet)) {
    const j = bones.findIndex((b) => b.name === name);
    const mine = [];
    for (let i = 0; i < position.count; i++) {
      const main = skinWeight.getX(i) >= skinWeight.getY(i) ? skinIndex.getX(i) : skinIndex.getY(i);
      if (main === j) mine.push(i);
    }
    assert(mine.length, name + ' has no paw');
    const low = Math.min(...mine.map((i) => position.getY(i)));
    const base = mine.filter((i) => position.getY(i) < low + 0.01);
    const centre = new Vector3();
    for (const i of base) centre.add(new Vector3().fromBufferAttribute(position, i));
    centre.divideScalar(base.length);
    const at = (i) =>
      new Vector3().fromBufferAttribute(position, i).setY(low).distanceTo(centre.clone().setY(low));
    const vertex = base.reduce((a, i) => (at(i) < at(a) ? i : a));
    out[name] = { joint: bones[j], centre, vertex, rest: position.getY(vertex) };
  }
  return out;
}

function pose(mixer, scene, skin, clip, t) {
  mixer.stopAllAction();
  mixer.clipAction(clip).play();
  mixer.setTime(t);
  scene.updateMatrixWorld(true);
  skin.skeleton.update();
}

async function fourLegged(name, bytes) {
  const file = name + '.glb';
  const gltf = json(bytes);
  const data = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  const { scene, animations } = data;
  const meshes = scene.getObjectsByProperty('isMesh', true);
  assert.equal(meshes.length, 1, file + ' needs one mesh');
  const [skin] = meshes;
  assert(
    skin.isSkinnedMesh && !Array.isArray(skin.material) && skin.material.vertexColors,
    file + ' skinned, one material',
  );
  assert.equal(skin.name, name, file + ' mesh name');
  const bones = skin.skeleton.bones;
  const byName = Object.fromEntries(bones.map((b) => [b.name, b]));
  const id = Object.fromEntries(bones.map((b, i) => [b.name, i]));
  const species = name.replace(/^Island/, '');
  const real = winged.includes(species);
  // Joints at and under a joint: the tail's (a species may add tail joints) and the wings'.
  const under = (...roots) => {
    const set = new Set();
    for (const root of roots) byName[root]?.traverse((b) => b.isBone && set.add(id[b.name]));
    return set;
  };

  // (a) The scene root sits at the origin unrotated and unscaled; rest is the bind pose.
  for (const top of scene.children) {
    assert(top.position.lengthSq() === 0, file + ' scene root moved');
    assert(near(Math.abs(top.quaternion.w), 1, 1e-9), file + ' scene root rotated');
    assert(top.scale.equals(new Vector3(1, 1, 1)), file + ' scene root scaled');
  }
  scene.updateMatrixWorld(true);
  const m = new Matrix4();
  bones.forEach((b, i) => {
    m.multiplyMatrices(b.matrixWorld, skin.skeleton.boneInverses[i]);
    assert(
      m.elements.every((e, k) => near(e, k % 5 === 0 ? 1 : 0, 1e-4)),
      `${file}: ${b.name} rests away from its bind pose`,
    );
  });

  // (b) Joint names are unique in the whole file; no mesh or other node borrows one.
  const nodeNames = gltf.nodes.map((n) => n.name);
  assert.equal(new Set(nodeNames).size, nodeNames.length, file + ' node names repeat');
  for (const mesh of gltf.meshes) assert(!(mesh.name in byName), file + ' mesh named like a joint');

  // The skeleton: contract joints and parents, at most 40, rest rotations.
  assert(bones.length <= 40, file + ' has more than 40 joints');
  for (const [joint, parent] of Object.entries(parents)) {
    const b = byName[joint];
    assert(b, `${file} lacks ${joint}`);
    assert.equal(b.parent.isBone ? b.parent.name : '', parent, `${file}: ${joint} parent`);
  }
  for (const b of bones) {
    if (b.name === 'Saddle') {
      const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
      assert(Math.abs(b.quaternion.dot(q)) > 1 - 1e-6, file + ' Saddle must rest at +90 degrees about X');
    } else assert(Math.abs(b.quaternion.w) > 1 - 1e-9, `${file}: ${b.name} rests rotated`);
    if (!['Crown', 'Saddle', 'Rump'].includes(b.name))
      assert(b.scale.equals(new Vector3(1, 1, 1)), `${file}: ${b.name} rests scaled`);
  }
  for (const [wing, x] of [
    ['WingL', 0.15],
    ['WingR', -0.15],
  ])
    assert(
      byName[wing].position.distanceTo(new Vector3(x, 0.129, -0.165)) < 1e-6,
      `${file}: ${wing} position`,
    );

  // Skin: two influences, sockets unweighted, the tail only on Tail and Tip, the five
  // colour regions, the head on regions 1 and 2, Blink only on Hood and moving the iris.
  const { skinWeight, skinIndex, normal, uv, color } = skin.geometry.attributes;
  assert.deepEqual(skin.morphTargetDictionary, { Blink: 0 }, file + ' needs exactly one morph, Blink');
  assert.equal(skin.geometry.morphAttributes.position.length, 1, file + ' needs exactly one morph target');
  const [blink] = skin.geometry.morphAttributes.position;
  const n = new Vector3();
  const finishes = new Set(Object.values(finish));
  const regions = new Set(),
    headRegions = new Set(),
    lids = new Box3();
  const tile = (v) => Math.floor(uv.getX(v));
  const { index } = skin.geometry;
  const triangles = index.count / 3;
  assert(triangles <= 20000, `${file}: ${triangles} triangles, over 20000`);
  for (let i = 0; i < index.count; i += 3) {
    const t = tile(index.getX(i));
    assert(finishes.has(t % 8));
    regions.add(Math.floor(t / 8));
    assert(
      tile(index.getX(i + 1)) === t && tile(index.getX(i + 2)) === t,
      'mixed finishes across a triangle',
    );
  }
  assert.deepEqual(
    regions,
    new Set([0, 1, 2, 3, 4]),
    file + ' needs fixed colours, coat, accent, trim and iris',
  );
  const unweighted = new Set(sockets.filter((s) => !(real && s.startsWith('Wing'))).map((s) => id[s]));
  const tail = under('Tail');
  for (let v = 0; v < skinWeight.count; v++) {
    let sum = 0,
      used = 0,
      onTail = 0;
    for (let i = 0; i < 4; i++) {
      const w = skinWeight.getComponent(v, i),
        j = skinIndex.getComponent(v, i);
      sum += w;
      if (w === 0) continue;
      used++;
      assert(j < bones.length);
      assert(!unweighted.has(j), `${file}: a vertex is weighted to the socket ${bones[j].name}`);
      if (tail.has(j)) onTail++;
    }
    assert(used <= 2, file + ' has more than two influences on a vertex');
    assert(onTail === 0 || onTail === used, file + ' tail vertex shares weight outside Tail and Tip');
    assert(Math.abs(sum - 1) < 1e-5);
    assert(Math.abs(n.fromBufferAttribute(normal, v).lengthSq() - 1) < 1e-5);
    const u = uv.getX(v) - tile(v);
    assert(u >= 0.124 && u <= 0.876, 'palette precision margin');
    assert(uv.getY(v) >= 0 && uv.getY(v) <= 1);
    const main = skinWeight.getX(v) >= skinWeight.getY(v) ? skinIndex.getX(v) : skinIndex.getY(v);
    const region = Math.floor(tile(v) / 8);
    if (main === id.Hood) headRegions.add(region);
    const moves = n.fromBufferAttribute(blink, v).lengthSq() !== 0;
    if (region === 4) assert(moves, file + ' iris must follow the blink');
    if (moves) {
      assert(
        skinIndex.getX(v) === id.Hood && skinWeight.getX(v) === 1,
        file + ' Blink moves a vertex off Hood',
      );
      lids.expandByPoint(n);
    }
  }
  assert(headRegions.has(1) && headRegions.has(2), file + ' head needs regions 1 and 2');
  assert(lids.min.y < -0.004 && lids.max.y > 0.004, file + ' lids should meet from both sides');
  assert(
    color.array.every((c) => c >= 0 && c <= 1),
    'colour out of range',
  );

  // Clips: names and order, tracks, keys, loops.
  const names = animations.map((c) => c.name);
  assert.deepEqual(names.slice(0, 2), ['Idle', 'Scamper'], file + ' clips start Idle, Scamper');
  for (const c of ['Leap', 'Swim']) assert(names.includes(c), `${file} lacks ${c}`);
  assert(
    names.every((c) => ['Idle', 'Scamper', 'Gallop', 'Leap', 'Swim'].includes(c)) &&
      new Set(names).size === names.length,
    file + ' unexpected clips ' + names,
  );
  for (const clip of animations) {
    const keyed = new Set();
    for (const track of clip.tracks) {
      const [joint, property] = track.name.split('.');
      assert(joint in byName, `${file} ${clip.name}: track on ${joint}`);
      assert(
        !sockets.includes(joint) || (real && joint.startsWith('Wing')),
        `${file} ${clip.name}: socket ${joint} is keyed`,
      );
      assert(
        property === 'quaternion' || (property === 'position' && joint === 'Root'),
        `${file} ${clip.name}: ${track.name} (only rotations and Root.position)`,
      );
      if (property === 'quaternion') keyed.add(joint);
      const keys = track.times.length;
      assert(keys >= 25 && keys <= 33, `${file} ${clip.name}: ${track.name} has ${keys} keys`);
      assert(
        track.times[0] === 0 && near(track.times[keys - 1], clip.duration, 1e-4),
        `${file} ${clip.name}: key span`,
      );
      if (!loops.includes(clip.name)) continue;
      const size = track.getValueSize(),
        last = (keys - 1) * size;
      const a = track.values.slice(0, size),
        b = track.values.slice(last, last + size);
      const closes =
        property === 'quaternion'
          ? Math.abs(a.reduce((s, x, i) => s + x * b[i], 0)) > 1 - 1e-6
          : a.every((x, i) => near(x, b[i], 1e-6));
      assert(closes, `${file} ${clip.name}: ${track.name} does not close the loop`);
    }
    for (const joint of ['Neck', 'Hood', 'Tail', 'Tip', ...(real ? ['WingL', 'WingR'] : [])])
      assert(keyed.has(joint), `${file} ${clip.name}: ${joint} not keyed`);
    assert(
      clip.tracks.some((t) => t.name === 'Root.position'),
      `${file} ${clip.name}: Root.position not keyed`,
    );
  }
  const clip = (c) => animations.find((a) => a.name === c);
  assert(clip('Idle').duration >= 2.5 && clip('Idle').duration <= 4, file + ' Idle lasts 2.5 to 4 s');
  assert(near(clip('Leap').duration, 1, 1e-6), file + ' Leap lasts exactly 1 s');
  const rootRest = byName.Root.position.clone();
  const leapRoot = clip('Leap').tracks.find((t) => t.name === 'Root.position').values;
  for (let i = 0; i < leapRoot.length; i += 3)
    assert(
      new Vector3().fromArray(leapRoot, i).distanceTo(rootRest) < 0.15,
      file + ' Leap moves Root.position far from rest',
    );

  // Size band at rest (ANIMALS-ART.md): nose to rump, top of head, widest, back above the feet.
  const rest = new Box3(),
    folded = new Box3();
  const wings = real ? under('WingL', 'WingR') : new Set();
  for (let v = 0; v < skinWeight.count; v++) {
    const main = skinWeight.getX(v) >= skinWeight.getY(v) ? skinIndex.getX(v) : skinIndex.getY(v);
    (wings.has(main) ? folded : rest).expandByPoint(
      new Vector3().fromBufferAttribute(skin.geometry.attributes.position, v),
    );
  }
  if (real) {
    assert(!folded.isEmpty(), `${file}: real wings without wing geometry`);
    assert(folded.max.y <= 1.4, `${file}: folded wings top ${folded.max.y.toFixed(3)} m (at most 1.4)`);
    assert(
      folded.max.x - folded.min.x <= 1.1,
      `${file}: folded wings ${(folded.max.x - folded.min.x).toFixed(3)} m across (at most 1.1)`,
    );
  }
  const rump = byName.Rump.getWorldPosition(new Vector3());
  const withers = new Vector3(0, 0.208, -0.253).applyMatrix4(byName.Saddle.matrixWorld);
  const length = rest.max.z - rump.z;
  const [lowest, highest] = builds[build[species] ?? 'big'];
  const wide = rest.max.x - rest.min.x;
  assert(length >= 0.9 && length <= 1.45, `${file}: nose to rump ${length.toFixed(3)} m (0.9 to 1.45)`);
  assert(withers.y >= 0.3 && withers.y <= 0.95, `${file}: back height ${withers.y.toFixed(3)} m`);
  assert(
    rest.max.y >= lowest && rest.max.y <= highest,
    `${file}: top of head ${rest.max.y.toFixed(3)} m (${lowest} to ${highest})`,
  );
  assert(wide >= (species === 'Axolotl' ? 0.6 : 0.48), `${file}: ${wide.toFixed(3)} m across at the widest`);

  // (f) The origin is midway between the front and hind feet; each pad lies between
  // straight below its joint and 0.4 of the joint's height ahead of it.
  const pad = pads(skin);
  for (const [foot, p] of Object.entries(pad)) {
    const j = p.joint.getWorldPosition(new Vector3());
    assert(
      p.centre.z >= j.z - 0.01 && p.centre.z <= j.z + 0.4 * j.y + 0.01 && Math.abs(p.centre.x - j.x) < 0.03,
      `${file}: ${foot} pad at z ${p.centre.z.toFixed(3)}, joint at (${j.y.toFixed(3)}, ${j.z.toFixed(3)})`,
    );
  }
  const middle = (pad.PawL.centre.z + pad.PawR.centre.z + pad.FootL.centre.z + pad.FootR.centre.z) / 4;
  assert(Math.abs(middle) < 0.03, `${file}: origin ${middle.toFixed(3)} m from midway between the feet`);

  // Every clip, 48 poses with the blink cycling: inside the band, above the ground.
  const mixer = new AnimationMixer(scene);
  const v = new Vector3(),
    box = new Box3();
  const count = skin.geometry.attributes.position.count;
  const report = [];
  for (const c of animations) {
    let low = Infinity;
    for (let i = 0; i < 48; i++) {
      pose(mixer, scene, skin, c, (i * c.duration) / (c.name === 'Leap' ? 47 : 48));
      skin.morphTargetInfluences[0] = (i % 3) / 2;
      box.makeEmpty();
      for (let k = 0; k < count; k++) box.expandByPoint(skin.getVertexPosition(k, v));
      const size = box.getSize(v);
      assert(box.max.y > 0.5 && box.max.y < 1.6, `${file} ${c.name}: top at ${box.max.y.toFixed(3)} m`);
      assert(
        size.z > 0.6 && size.z < 2.2 && size.x < 2.2,
        `${file} ${c.name}: size ${size.toArray().map((x) => x.toFixed(2))}`,
      );
      low = Math.min(low, box.min.y);
    }
    assert(low > -0.02, `${file} ${c.name}: sinks ${(-low).toFixed(3)} m into the ground`);
    report.push(`${c.name} low ${low.toFixed(3)}`);
  }
  skin.morphTargetInfluences[0] = 0;

  // Feet: planted in Idle; in the gaits each pad touches down, and while down it moves
  // with the ground (Scamper 4.5 m/s, Gallop 7.2 m/s).
  const N = 240;
  const track = (c) => {
    const paths = Object.fromEntries(Object.keys(pad).map((f) => [f, []]));
    for (let i = 0; i < N; i++) {
      pose(mixer, scene, skin, c, (i * c.duration) / N);
      for (const f of Object.keys(pad)) paths[f].push(skin.getVertexPosition(pad[f].vertex, new Vector3()));
    }
    return paths;
  };
  const idle = track(clip('Idle'));
  for (const [f, path] of Object.entries(idle))
    assert(
      path.every((p) => Math.abs(p.y - pad[f].rest) < 0.01 && p.distanceTo(path[0]) < 0.02),
      `${file} Idle: ${f} leaves the ground`,
    );
  const touchdown = {};
  for (const [c, speed] of [
    ['Scamper', 4.5],
    ['Gallop', 7.2],
  ]) {
    if (!clip(c)) continue;
    const paths = track(clip(c));
    const dt = clip(c).duration / N;
    let sum = 0,
      samples = 0;
    touchdown[c] = {};
    for (const [f, path] of Object.entries(paths)) {
      const down = (p) => p.y <= pad[f].rest + 0.005;
      assert(path.some(down), `${file} ${c}: ${f} never touches the ground`);
      for (let i = 0; i < N; i++) {
        const a = path[(i + N - 1) % N],
          b = path[(i + 1) % N];
        if (down(path[i]) && !down(a)) touchdown[c][feet[f]] ??= i / N;
        if (!down(path[i]) || !down(a) || !down(b)) continue;
        sum += Math.hypot((b.x - a.x) / (2 * dt), (b.z - a.z) / (2 * dt) + speed);
        samples++;
      }
    }
    const slide = sum / samples;
    report.push(`${c} slide ${slide.toFixed(3)} m/s`);
    if (c === 'Scamper')
      assert(slide < 0.1, `${file} Scamper: feet slide ${slide.toFixed(3)} m/s at 4.5 m/s`);
  }
  // (h) Scamper and Gallop cross-fade at the same phase: trot LF and RH land at 0, the
  // gallop's feet at about LH 0.81, RH 0.90, RF 0.19, LF 0.28.
  if (touchdown.Gallop) {
    const off = (a, b) => Math.abs(((a - b + 1.5) % 1) - 0.5);
    for (const [leg, at] of Object.entries({ LF: 0, RH: 0 }))
      assert(
        off(touchdown.Scamper[leg], at) < 0.05,
        `${file} Scamper: ${leg} lands at ${touchdown.Scamper[leg]}`,
      );
    for (const [leg, at] of Object.entries({ LH: 0.81, RH: 0.9, RF: 0.19, LF: 0.28 }))
      assert(
        off(touchdown.Gallop[leg], at) < 0.06,
        `${file} Gallop: ${leg} lands at ${touchdown.Gallop[leg]}`,
      );
    report.push(
      'Gallop lands ' +
        ['LH', 'RH', 'RF', 'LF'].map((l) => `${l} ${touchdown.Gallop[l].toFixed(2)}`).join(' '),
    );
  }
  process.stdout.write(
    `${name} · ${triangles} triangles · ${bones.length} joints · top ${rest.max.y.toFixed(2)} m, ${wide.toFixed(2)} m across, nose to rump ${length.toFixed(2)} m${real ? ` · wings folded ${(folded.max.x - folded.min.x).toFixed(2)} m across, top ${folded.max.y.toFixed(2)} m` : ''} · ${names.join(', ')} · ${report.join(' · ')}\n`,
  );
}

// `--only fox` checks one species file while it is being built: it needs no Unity asset
// and no entry in `converted`.
const only = process.argv.indexOf('--only');
if (only > 0) {
  const species = process.argv[only + 1];
  try {
    execFileSync(process.execPath, [join(dir, 'animals.js'), '--' + species], { cwd: temp4 });
    const name = 'Island' + species[0].toUpperCase() + species.slice(1);
    await fourLegged(name, readFileSync(join(temp4, name + '.glb')));
  } finally {
    rmSync(temp, { recursive: true, force: true });
    rmSync(temp4, { recursive: true, force: true });
    rmSync(study, { recursive: true, force: true });
  }
  process.exit(0);
}

try {
  // The converted four-legged species, regenerated and compared with the Unity assets.
  for (const name of converted)
    assert(files.includes(name.toLowerCase()), `converted species ${name} has no species/ file`);
  execFileSync(process.execPath, [join(dir, 'animals.js'), ...converted.map((n) => '--' + n.toLowerCase())], {
    cwd: temp4,
  });
  const four = converted.map((species) => 'Island' + species);
  assert.deepEqual(
    readdirSync(temp4).sort(),
    four.map((name) => name + '.glb').sort(),
    'unexpected four-legged set',
  );
  for (const name of four) {
    const bytes = readFileSync(join(temp4, name + '.glb'));
    assert(
      bytes.equals(readFileSync(join(models, name + '.glb'))),
      name + '.glb differs from the Unity asset',
    );
    await fourLegged(name, bytes);
  }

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
  const costumes = expected.map((species) => 'Island' + species);
  assert.deepEqual(
    readdirSync(temp).sort(),
    costumes.map((name) => name + '.glb').sort(),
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
  for (const name of costumes) {
    const model = await read(name);
    assert.deepEqual(rig(model), reference, name + ' changed the original rig or animation');
    sample(model);
  }
  // The upright dragon study (dragon.js with no argument) still builds on the same rig.
  execFileSync(process.execPath, [join(dir, 'dragon.js')], { cwd: study });
  assert.deepEqual(readdirSync(study), ['IslandDragon.glb'], 'the study writes one file');
  const upright = await parse('IslandDragon', readFileSync(join(study, 'IslandDragon.glb')));
  assert.deepEqual(rig(upright), reference, 'the upright dragon study changed the original rig');
} finally {
  rmSync(temp, { recursive: true, force: true });
  rmSync(temp4, { recursive: true, force: true });
  rmSync(study, { recursive: true, force: true });
}
