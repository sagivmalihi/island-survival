/**
 * The outfit picker's live preview: the chosen character, slowly turning on a little patch of
 * grass, with the player's badge (selfie and name) over its head, the same badge the game
 * shows. Now and then it swings its sword.
 *
 * One WebGL context per preview, given back on dispose(): iPad Safari allows only a few, and
 * a child may open the outfit screen many times. If WebGL is missing it returns
 * `{ ok: false }` and the caller keeps its drawing.
 */
import * as THREE from 'three';
import { MAX_HP, newCharacter } from '../sim';
import type { OutfitId } from '../sim';
import { createCharacterKit, createCharacterView } from './characterView';
import { createFramePacer } from './framePacer';
import { loadSelfie } from './selfieImage';

export type OutfitPreview = {
  readonly canvas: HTMLCanvasElement;
  /** Shows another outfit (with a little pop). */
  setOutfit(outfitId: OutfitId): void;
  dispose(): void;
};

export type OutfitPreviewOptions = {
  /** The player's name for the badge. */
  name: string;
  /** The player's selfie (data: URL) for the badge, or null for the drawn face. */
  selfieUrl: string | null;
};

export type CreateOutfitPreviewResult = { ok: true; preview: OutfitPreview } | { ok: false };

/** Radians per second of the slow turn. */
const TURN_SPEED = 0.55;
/** Seconds between two sword swings. */
const SWING_EVERY = 4.5;
const MAX_PIXEL_RATIO = 2;

function grassPatch(): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(1.15, 1.25, 0.2, 40);
  const colors: number[] = [];
  const pos = geometry.getAttribute('position');
  const top = new THREE.Color(0x7fd05a);
  const side = new THREE.Color(0x8a5a35);
  for (let i = 0; i < pos.count; i++) {
    const c = pos.getY(i) > 0.09 ? top : side;
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.position.y = -0.1;
  return mesh;
}

export function createOutfitPreview(
  container: HTMLElement,
  outfitId: OutfitId,
  options: OutfitPreviewOptions,
): CreateOutfitPreviewResult {
  const canvas = document.createElement('canvas');
  canvas.className = 'outfit-preview-canvas';
  canvas.dataset.testid = 'outfit-preview-canvas';
  let gl: WebGL2RenderingContext | null;
  try {
    gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  } catch {
    gl = null;
  }
  if (gl === null) return { ok: false };
  let webgl: THREE.WebGLRenderer;
  try {
    webgl = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true });
  } catch {
    return { ok: false };
  }
  webgl.setClearColor(0x000000, 0);
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x8fbf5a, 1.9));
  const sun = new THREE.DirectionalLight(0xfff2dc, 1.8);
  sun.position.set(-2, 4, 3);
  scene.add(sun);
  const patch = grassPatch();
  scene.add(patch);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 1.6, 5.5);
  camera.lookAt(0, 1.2, 0);

  const selfie = loadSelfie(options.selfieUrl);
  const kit = createCharacterKit(MAX_HP, () => selfie.get());
  const character = newCharacter('preview', 'player', options.name, outfitId, { x: 0, z: 0 }, 0);
  character.protectedTicks = 0;
  const view = createCharacterView(character, kit);
  scene.add(view.root);

  const pacer = createFramePacer(gl, () => performance.now());
  let contextLost = false;
  let disposed = false;
  let frame = 0;
  let last: number | null = null;
  let time = 0;
  let nextSwing = 1.2;

  const resize = (): void => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    webgl.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);

  const onLost = (e: Event): void => {
    e.preventDefault();
    contextLost = true;
    pacer.reset();
  };
  const onRestored = (): void => {
    contextLost = false;
    pacer.reset();
    resize();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  const loop = (now: number): void => {
    if (disposed) return;
    frame = requestAnimationFrame(loop);
    const dt = last === null ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    if (time >= nextSwing) {
      nextSwing = time + SWING_EVERY;
      view.attack(character.weaponId);
    }
    try {
      view.update(character, { x: 0, z: 0, facing: time * TURN_SPEED }, 'self', dt, time, camera);
      if (contextLost || !pacer.ready()) return;
      webgl.render(scene, camera);
      pacer.submitted();
    } catch (err) {
      // A broken frame must not take the picker down: stop animating, keep the screen.
      cancelAnimationFrame(frame);
      console.error('outfit preview: drawing stopped', err);
    }
  };

  resize();
  container.append(canvas);
  frame = requestAnimationFrame(loop);

  return {
    ok: true,
    preview: {
      canvas,
      setOutfit(id) {
        if (id === character.outfitId) return;
        character.outfitId = id;
        view.respawn();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        cancelAnimationFrame(frame);
        observer.disconnect();
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        selfie.dispose();
        view.dispose();
        kit.dispose();
        patch.geometry.dispose();
        (patch.material as THREE.Material).dispose();
        webgl.dispose();
        try {
          // Give the context back now, not whenever garbage collection runs.
          webgl.forceContextLoss();
        } catch {
          // Already lost.
        }
        canvas.remove();
      },
    },
  };
}
