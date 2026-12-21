// Render a character GLB offline for review, with the web tests' headless Chromium.
//   node docs/native/preview.js <Model.glb | --wolf> <outDir> [sheet,Idle,Scamper,...,sockets,closeup]
// `--<species>` builds species/<species>.js into outDir first (see animals.js).
// Writes sheet.png (eight views: six, plus two beside a dragon-sized block), one strip per
// clip (8 frames from the side and from the gameplay camera, the ground moving at the
// authored speed), sockets.png (accessory proxies in each socket's space) and closeup.png.
// Prints the size, joints, clips and a foot-slide metric.
import http from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const [model, outDir = '.', only] = process.argv.slice(2);
if (!model)
  throw new Error(
    'Usage: node docs/native/preview.js <Model.glb | --species> <outDir> [sheet,Idle,...,sockets,closeup]',
  );
const three = fileURLToPath(new URL('../../node_modules/three/', import.meta.url));
mkdirSync(outDir, { recursive: true });
let path = model;
if (model.startsWith('--')) {
  const built = await (await import('./animals.js')).write(model.slice(2), outDir);
  process.stdout.write(built.text);
  path = built.path;
}
const glb = readFileSync(resolve(path));

// The ground moves under a looping gait at the speed the runtime plays it.
const speeds = { Scamper: 4.5, Gallop: 7.2 };

function page() {
  return `<!doctype html><html><body style="margin:0">
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">(${browser.toString()})(${JSON.stringify(speeds)})</script></body></html>`;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (type, body) => {
    res.writeHead(200, { 'content-type': type + '; charset=utf-8' });
    res.end(body);
  };
  try {
    if (url.pathname === '/') send('text/html', page());
    else if (url.pathname === '/model.glb') send('model/gltf-binary', glb);
    else if (url.pathname.startsWith('/three/'))
      send('text/javascript', readFileSync(join(three, url.pathname.slice(7).replace(/\.\./g, ''))));
    else throw new Error('404');
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browserApp = await chromium.launch({
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
try {
  const tab = await browserApp.newPage();
  const errors = [];
  tab.on('pageerror', (e) => errors.push(e.message));
  tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  await tab.waitForFunction(() => globalThis.preview || globalThis.previewError, null, { timeout: 60000 });
  const failed = await tab.evaluate(() => globalThis.previewError);
  if (failed) throw new Error(failed);
  const info = await tab.evaluate(() => globalThis.preview.info());
  process.stdout.write(info.text);
  const wanted = only ? only.split(',') : ['sheet', ...info.clips, 'sockets'];
  for (const name of wanted) {
    const shot = await tab.evaluate(
      (n) =>
        ['sheet', 'sockets', 'closeup'].includes(n) ? globalThis.preview[n]() : globalThis.preview.strip(n),
      name,
    );
    const file = join(outDir, name + '.png');
    writeFileSync(file, Buffer.from(shot.png.split(',')[1], 'base64'));
    process.stdout.write(`${file}${shot.note ? '  ' + shot.note : ''}\n`);
  }
  if (errors.length) process.stderr.write(errors.join('\n') + '\n');
} finally {
  await browserApp.close();
  server.close();
}

// Everything below runs in the page.
async function browser(speeds) {
  try {
    const T = await import('three');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const doc = globalThis.document;
    const gltf = await new GLTFLoader().loadAsync('/model.glb');
    const scene = new T.Scene();
    scene.background = new T.Color('#dfe7ee');
    const root = gltf.scene;
    scene.add(root);
    const skin = root.getObjectsByProperty('isSkinnedMesh', true)[0];
    skin.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
    // The game's Hero.shader draws a nap on the fur finish from the local UV of each
    // patch and fades it out below pixel size. Do the same here, so a coat that will
    // look plain in the game looks plain in the preview too.
    skin.material.defines = { USE_UV: '' };
    skin.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float tile = floor(vUv.x);
          float kind = tile - floor(tile / 8.0) * 8.0;
          vec2 cloth = vec2((fract(vUv.x) - 0.125) / 0.75, vUv.y);
          if (abs(kind - 2.0) < 0.5) {
            float a = 6.2831853 * cloth.x;
            float f = a * 78.0 + 1.86 * sin(a * 19.0 + cloth.y * 36.0);
            float nap = sin(f) * sin(cloth.y * 31.0 - a * 3.0) + 0.65 * sin(f * 2.0 + cloth.y * 21.0);
            diffuseColor.rgb *= 1.0 + nap * 0.072 * (1.0 - smoothstep(0.001, 0.007, fwidth(cloth).x));
          }
        }`,
      );
    };
    skin.castShadow = true;
    skin.frustumCulled = false;
    const bones = skin.skeleton.bones;
    const bone = (n) => bones.find((b) => b.name === n);
    const clips = gltf.animations;
    const mixer = new T.AnimationMixer(root);

    scene.add(new T.HemisphereLight('#f4f8ff', '#7a6a55', 1.5));
    const sun = new T.DirectionalLight('#fff6e8', 2.6);
    sun.position.set(-2.2, 4.5, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 });
    sun.shadow.radius = 6;
    sun.shadow.blurSamples = 16;
    scene.add(sun);
    const fill = new T.DirectionalLight('#dfe9ff', 0.7);
    fill.position.set(3, 2, -3);
    scene.add(fill);

    // Ground with a line every 25 cm and a stronger one every metre, so foot slide shows.
    const tex = doc.createElement('canvas');
    tex.width = tex.height = 512;
    const g = tex.getContext('2d');
    g.fillStyle = '#c9c2a8';
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#a39a7c';
    for (let i = 0; i < 4; i++) g.fillRect(0, i * 128, 512, i ? 4 : 10);
    const map = new T.CanvasTexture(tex);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(40, 40);
    map.anisotropy = 8;
    const ground = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ map, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    // A 1 m ruler beside the animal and a 1 m post behind it, in 10 cm bands.
    const scale = new T.Group();
    for (let i = 0; i < 10; i++) {
      const m = new T.MeshStandardMaterial({ color: i % 2 ? '#202020' : '#f4f4f4' });
      const bar = new T.Mesh(new T.BoxGeometry(0.03, 0.01, 0.1), m);
      bar.position.set(-0.62, 0.005, -0.45 + i * 0.1);
      const post = new T.Mesh(new T.BoxGeometry(0.03, 0.1, 0.03), m);
      post.position.set(0.62, 0.05 + i * 0.1, -0.95);
      scale.add(bar, post);
    }
    scene.add(scale);
    // The dragon's mass: a 0.9 m wide, 1.25 m tall block, shown only in the size views.
    const block = new T.Mesh(
      new T.BoxGeometry(0.9, 1.25, 0.9),
      new T.MeshStandardMaterial({ color: '#5fbf5a', roughness: 0.9 }),
    );
    block.position.set(1.25, 0.625, 0);
    block.castShadow = true;
    block.visible = false;
    scene.add(block);

    const canvas = doc.createElement('canvas');
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.VSMShadowMap;
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.setPixelRatio(1);

    const tmp = new T.Vector3();
    function pose(clip, t) {
      mixer.stopAllAction();
      if (clip) {
        mixer.clipAction(clip).play();
        mixer.setTime(t);
      } else skin.skeleton.pose();
      root.updateMatrixWorld(true);
      skin.skeleton.update();
    }
    function box() {
      const b = new T.Box3();
      const n = skin.geometry.attributes.position.count;
      for (let i = 0; i < n; i++)
        b.expandByPoint(skin.getVertexPosition(i, tmp).applyMatrix4(skin.matrixWorld));
      return b;
    }

    // Views. Orthographic for judging proportion, perspective for the look in play.
    function ortho(dir, up, b, aspect) {
      const c = b.getCenter(new T.Vector3());
      const size = b.getSize(new T.Vector3());
      const d = new T.Vector3(...dir).normalize();
      const u = new T.Vector3(...up);
      const r = new T.Vector3().crossVectors(d, u).normalize().negate();
      const w = Math.abs(size.dot(new T.Vector3(Math.abs(r.x), Math.abs(r.y), Math.abs(r.z))));
      const h = Math.abs(size.dot(new T.Vector3(Math.abs(u.x), Math.abs(u.y), Math.abs(u.z))));
      const half = Math.max(w / aspect, h) * 0.58 + 0.04;
      const cam = new T.OrthographicCamera(-half * aspect, half * aspect, half, -half, 0.01, 30);
      cam.up.copy(u);
      cam.position.copy(c).addScaledVector(d, -8);
      cam.lookAt(c);
      return cam;
    }
    function persp(from, at, fov, aspect) {
      const cam = new T.PerspectiveCamera(fov, aspect, 0.05, 60);
      cam.position.set(...from);
      cam.lookAt(new T.Vector3(...at));
      return cam;
    }
    const gameplay = (aspect) => persp([0, 2, -4], [0, 0.55, 0], 50, aspect);
    const views = {
      // Ten degrees above the horizon, so the ground and the shadow show.
      side: (b, a) => ortho([1, -0.18, 0], [0, 1, 0], b, a),
      front: (b, a) => ortho([0, -0.18, -1], [0, 1, 0], b, a),
      back: (b, a) => ortho([0, -0.18, 1], [0, 1, 0], b, a),
      top: (b, a) => ortho([0, -1, 0], [0, 0, 1], b, a),
      'three-quarter': (b, a) => {
        const c = b.getCenter(new T.Vector3());
        const r = b.getSize(new T.Vector3()).length() * 1.25;
        return persp([c.x + 0.55 * r, c.y + 0.28 * r, c.z + 0.78 * r], c.toArray(), 32, a);
      },
      'rear three-quarter': (b, a) => {
        const c = b.getCenter(new T.Vector3());
        const r = b.getSize(new T.Vector3()).length() * 1.25;
        return persp([c.x - 0.55 * r, c.y + 0.4 * r, c.z - 0.72 * r], c.toArray(), 32, a);
      },
      gameplay: (b, a) => gameplay(a),
      // The game camera's height and distance (2 m up, 4 m back), swung 40 degrees to the
      // side, so the back, the rump and one flank show together.
      'rear three-quarter from above': (b, a) => {
        const s = Math.sin((40 * Math.PI) / 180),
          c = Math.cos((40 * Math.PI) / 180);
        return persp([-4 * s, 2, -4 * c], [0.5, 0.55, 0], 40, a);
      },
    };

    // Render a grid of cells, each { cam, label, before() }, into one labelled PNG.
    function grid(cols, w, h, cells, title) {
      const rows = Math.ceil(cells.length / cols);
      renderer.setSize(cols * w, rows * h, false);
      renderer.setScissorTest(true);
      cells.forEach((cell, i) => {
        const x = (i % cols) * w,
          y = (rows - 1 - Math.floor(i / cols)) * h;
        cell.before?.();
        renderer.setViewport(x, y, w, h);
        renderer.setScissor(x, y, w, h);
        renderer.render(scene, cell.cam);
      });
      renderer.setScissorTest(false);
      const out = doc.createElement('canvas');
      out.width = cols * w;
      out.height = rows * h + 34;
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#20242c';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(canvas, 0, 34);
      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(title, 10, 24);
      ctx.font = '18px sans-serif';
      cells.forEach((cell, i) => {
        const x = (i % cols) * w,
          y = Math.floor(i / cols) * h + 34;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(x, y, ctx.measureText(cell.label).width + 16, 26);
        ctx.fillStyle = '#fff';
        ctx.fillText(cell.label, x + 8, y + 19);
        ctx.strokeStyle = '#20242c';
        ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      });
      return out.toDataURL('image/png');
    }
    const clipNamed = (n) => clips.find((c) => c.name === n);
    const still = (clip, t) => () => {
      pose(clip, t);
      ground.position.z = 0;
    };

    function sheet() {
      const idle = clipNamed('Idle');
      pose(idle, 0);
      const b = box();
      const w = 640,
        h = 520;
      const cells = ['side', 'front', 'back', 'top', 'three-quarter', 'gameplay'].map((v) => ({
        label: v,
        cam: views[v](b, w / h),
        before: () => {
          block.visible = false;
          still(idle, 0)();
        },
      }));
      // The same pose beside the dragon-sized block, from the game camera's angle.
      for (const v of ['rear three-quarter from above', 'gameplay'])
        cells.push({
          label: `${v}, beside a 0.9 × 1.25 m block (the dragon)`,
          cam: views[v](b, w / h),
          before: () => {
            block.visible = true;
            block.position.set(v === 'gameplay' ? 1.1 : 1.25, 0.625, 0);
            still(idle, 0)();
          },
        });
      const size = b.getSize(new T.Vector3());
      const png = grid(
        4,
        w,
        h,
        cells,
        `${skin.name} · ${idle ? 'Idle t=0' : 'bind'} · ${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m (w × h × l) · ruler and post 1 m`,
      );
      block.visible = false;
      return { png };
    }

    // Large side and three-quarter views, and the head up close.
    function closeup() {
      const idle = clipNamed('Idle');
      pose(idle, 0);
      const b = box();
      const head = bone('Hood')
        ? new T.Box3().setFromCenterAndSize(
            bone('Hood')
              .getWorldPosition(new T.Vector3())
              .add(new T.Vector3(0, 0.05, 0.12)),
            new T.Vector3(0.4, 0.4, 0.5),
          )
        : b;
      const w = 960,
        h = 720;
      const cells = [
        { label: 'head, front', cam: views.front(head, w / h) },
        { label: 'head, top', cam: views.top(head, w / h) },
        { label: 'head, three-quarter', cam: views['three-quarter'](head, w / h) },
        { label: 'rear three-quarter', cam: views['rear three-quarter'](b, w / h) },
      ].map((c) => ({ ...c, before: still(idle, 0) }));
      return { png: grid(2, w, h, cells, `${skin.name} · close-up`) };
    }

    function strip(name) {
      const clip = clipNamed(name);
      const v = speeds[name] ?? 0;
      const loop = name !== 'Leap';
      const times = Array.from({ length: 8 }, (_, k) => (clip.duration * k) / (loop ? 8 : 7));
      const b = new T.Box3();
      for (const t of times) {
        pose(clip, t);
        b.union(box());
      }
      b.min.y = Math.min(b.min.y, 0);
      const w = 640,
        h = 520;
      const at = (t) => () => {
        pose(clip, t);
        ground.position.z = -((v * t) % 1);
      };
      const side = times.map((t, k) => ({
        label: `side ${k}/8 · t=${t.toFixed(3)}s`,
        cam: views.side(b, w / h),
        before: at(t),
      }));
      const play = times.map((t, k) => ({ label: `gameplay ${k}/8`, cam: gameplay(w / h), before: at(t) }));
      const slide = v ? footSlide(clip, v) : null;
      return {
        png: grid(
          4,
          w,
          h,
          [...side, ...play],
          `${skin.name} · ${name} · ${clip.duration.toFixed(3)} s${v ? ` · ground at ${v} m/s` : ''}${slide ? ' · foot slide ' + slide.summary : ''}`,
        ),
        note: slide ? 'foot slide ' + slide.summary : '',
      };
    }

    // Track one pad vertex per foot: the one nearest the centre of the lowest
    // centimetre of the foot. A planted pad should move back at exactly v.
    function pads() {
      const { skinIndex, skinWeight, position } = skin.geometry.attributes;
      const out = [];
      for (const n of ['FootL', 'FootR', 'PawL', 'PawR']) {
        const j = bones.findIndex((b) => b.name === n);
        if (j < 0) continue;
        const list = [];
        for (let i = 0; i < position.count; i++)
          if (skinIndex.getX(i) === j && skinWeight.getX(i) >= 0.5) list.push(i);
        if (!list.length) continue;
        if (list.some((i) => !Number.isFinite(position.getY(i)))) throw new Error(n + ' has NaN positions');
        const low = Math.min(...list.map((i) => position.getY(i)));
        const base = list.filter((i) => position.getY(i) < low + 0.01);
        const c = new T.Vector3();
        for (const i of base) c.add(tmp.fromBufferAttribute(position, i));
        c.divideScalar(base.length);
        c.y = low;
        const pick = base.reduce((a, i) =>
          tmp.fromBufferAttribute(position, i).distanceTo(c) <
          new T.Vector3().fromBufferAttribute(position, a).distanceTo(c)
            ? i
            : a,
        );
        out.push({ name: n, vertex: pick, rest: position.getY(pick) });
      }
      return out;
    }
    function footSlide(clip, v) {
      const N = 240,
        dt = clip.duration / N;
      const feet = pads().map((f) => ({ ...f, path: [] }));
      for (let i = 0; i < N; i++) {
        pose(clip, i * dt);
        for (const f of feet)
          f.path.push(skin.getVertexPosition(f.vertex, new T.Vector3()).applyMatrix4(skin.matrixWorld));
      }
      const parts = [];
      let total = 0,
        count = 0;
      for (const f of feet) {
        let sum = 0,
          n = 0,
          low = Infinity;
        // A sample counts as planted when it and both neighbours are within 5 mm of the
        // pad's rest height, so the speed is measured over contact, not the toe roll.
        const planted = (q) => q.y <= f.rest + 0.005;
        for (let i = 0; i < N; i++) {
          const p = f.path[i];
          low = Math.min(low, p.y);
          const a = f.path[(i + N - 1) % N],
            b = f.path[(i + 1) % N];
          if (!planted(p) || !planted(a) || !planted(b)) continue;
          const vx = (b.x - a.x) / (2 * dt),
            vz = (b.z - a.z) / (2 * dt) + v;
          sum += Math.hypot(vx, vz);
          n++;
        }
        total += sum;
        count += n;
        parts.push(
          `${f.name} ${n ? (sum / n).toFixed(3) : '—'} m/s (${Math.round((100 * n) / N)}% down, low ${low.toFixed(3)})`,
        );
      }
      return { summary: `${count ? (total / count).toFixed(3) : '—'} m/s mean`, parts };
    }

    function sockets() {
      const proxies = [];
      const mat = (color, opacity = 1) =>
        new T.MeshStandardMaterial({
          color,
          side: T.DoubleSide,
          transparent: opacity < 1,
          opacity,
          roughness: 0.6,
        });
      const put = (parent, mesh, p) => {
        if (!parent) return;
        mesh.position.set(...p);
        parent.add(mesh);
        proxies.push(mesh);
      };
      const crown = bone('Crown'),
        saddle = bone('Saddle'),
        rump = bone('Rump');
      put(crown, new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 0.3, 32), mat('#3b2f5c')), [
        0,
        0.576 + 0.15,
        0,
      ]);
      put(crown, new T.Mesh(new T.CylinderGeometry(0.38, 0.38, 0.025, 40), mat('#3b2f5c')), [
        0,
        0.576 + 0.0125,
        0,
      ]);
      put(crown, new T.Mesh(new T.BoxGeometry(0.56, 0.035, 0.035), mat('#111111')), [0, 0.32, 0.37]);
      for (const s of [-1, 1])
        put(crown, new T.Mesh(new T.TorusGeometry(0.085, 0.014, 8, 24), mat('#111111')), [
          s * 0.18,
          0.32,
          0.37,
        ]);
      put(saddle, new T.Mesh(new T.BoxGeometry(0.36, 0.4, 0.16), mat('#e8862a', 0.85)), [0, 0.208, -0.3]);
      const cape = new T.BufferGeometry().setFromPoints(
        [
          [-0.25, 0.21],
          [0.25, 0.21],
          [-0.25, -0.35],
          [0.25, 0.21],
          [0.25, -0.35],
          [-0.25, -0.35],
        ].map(([x, y]) => new T.Vector3(x, y, -0.253)),
      );
      cape.computeVertexNormals();
      put(saddle, new T.Mesh(cape, mat('#d0263a', 0.7)), [0, 0, 0]);
      const plume = new T.QuadraticBezierCurve3(
        new T.Vector3(0, -0.018, -0.173),
        new T.Vector3(0, -0.06, -0.62),
        new T.Vector3(0, 0.3, -0.78),
      );
      put(rump, new T.Mesh(new T.TubeGeometry(plume, 32, 0.05, 10), mat('#f2c230')), [0, 0, 0]);
      for (const [n, s] of [
        ['WingL', 1],
        ['WingR', -1],
      ]) {
        const wing = new T.Mesh(new T.PlaneGeometry(0.6, 0.5), mat('#29b6d6', 0.75));
        put(bone(n), wing, [s * 0.3, 0, 0]);
      }
      const idle = clipNamed('Idle');
      pose(idle, 0);
      root.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(root);
      const w = 800,
        h = 640;
      const cells = ['side', 'front', 'top', 'rear three-quarter'].map((v) => ({
        label: v,
        cam: views[v](b, w / h),
        before: still(idle, 0),
      }));
      const png = grid(
        2,
        w,
        h,
        cells,
        `${skin.name} · socket proxies: hat + glasses (Crown), pack + cape (Saddle), plume (Rump), wings (WingL/R)`,
      );
      for (const m of proxies) m.removeFromParent();
      return { png };
    }

    function info() {
      const lines = [];
      const geo = skin.geometry;
      lines.push(
        `${skin.name}: ${geo.index.count / 3} triangles, ${geo.attributes.position.count} vertices, ${bones.length} joints`,
      );
      lines.push(
        'joints: ' +
          bones
            .map((b) => {
              const s = b.scale.x !== 1 ? ` s${b.scale.x.toFixed(3)}` : '';
              const r = b.quaternion.w < 0.99999 ? ' rot' : '';
              return `${b.name}<${b.parent?.isBone ? b.parent.name : '-'}${s}${r}`;
            })
            .join(' '),
      );
      for (const c of clips)
        lines.push(
          `clip ${c.name}: ${c.duration.toFixed(3)} s, ${c.tracks[0].times.length} keys, ${c.tracks.length} tracks`,
        );
      pose(clipNamed('Idle'), 0);
      const b = box();
      lines.push(
        `bounds (Idle t=0): x ${b.min.x.toFixed(3)}..${b.max.x.toFixed(3)}  y ${b.min.y.toFixed(3)}..${b.max.y.toFixed(3)}  z ${b.min.z.toFixed(3)}..${b.max.z.toFixed(3)}`,
      );
      for (const [n, v] of Object.entries(speeds)) {
        const clip = clipNamed(n);
        if (!clip) continue;
        const s = footSlide(clip, v);
        lines.push(`foot slide ${n} @ ${v} m/s: ${s.summary}; ${s.parts.join('; ')}`);
      }
      return { text: lines.join('\n') + '\n', clips: clips.map((c) => c.name) };
    }

    globalThis.preview = { info, sheet, strip, sockets, closeup };
  } catch (e) {
    globalThis.previewError = String(e?.stack ?? e);
  }
}
