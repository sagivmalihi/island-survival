/**
 * Render: draws a GameState with three.js. It reads the state and never changes it.
 *
 * Interpolation: the sim runs at a fixed 30 Hz but the screen refreshes at 60-120 Hz.
 * src/app calls captureBeforeTick(state) right before each step(), and draw(state, alpha)
 * every frame; characters are drawn between their captured and current positions.
 */
import * as THREE from 'three';
import type { CharacterId, GameEvent, GameState } from '../sim';
import { followCameraYaw, lerp, lerpAngle } from './angles';
import { createCharacterView } from './characterView';
import type { CharacterView } from './characterView';
import { buildWorld } from './worldView';

const CAMERA_DISTANCE = 7;
const CAMERA_HEIGHT = 4.2;
const CAMERA_LOOK_HEIGHT = 1.3;

type Pose = { x: number; z: number; facing: number };

export type GameRenderer = {
  /** Remember where everyone is, just before the sim advances a tick. */
  captureBeforeTick(state: GameState): void;
  /** Draw a frame. `alpha` (0..1) is how far we are between the last two ticks. */
  draw(state: GameState, alpha: number, frameSeconds: number): void;
  /** React to the events of a tick (animations; later sounds and poofs). */
  handleEvents(events: readonly GameEvent[]): void;
  /** Where the camera looks (yaw, same convention as Character.facing). Input needs it. */
  cameraYaw(): number;
  dispose(): void;
};

export type CreateRendererResult =
  | { ok: true; renderer: GameRenderer }
  | { ok: false; reason: 'webgl-unavailable' };

/**
 * Creates the 3D view inside `container`, following character `followId`.
 * Returns `{ ok: false }` (instead of throwing) when the device cannot do WebGL 2, so the
 * app can show a friendly message.
 */
export function createRenderer(
  container: HTMLElement,
  state: GameState,
  followId: CharacterId,
): CreateRendererResult {
  const canvas = document.createElement('canvas');
  canvas.className = 'game-canvas';
  canvas.dataset.testid = 'game-canvas';
  let gl: WebGL2RenderingContext | null;
  try {
    gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch {
    gl = null;
  }
  if (gl === null) return { ok: false, reason: 'webgl-unavailable' };

  let webgl: THREE.WebGLRenderer;
  try {
    webgl = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
  } catch {
    return { ok: false, reason: 'webgl-unavailable' };
  }
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.append(canvas);

  const scene = new THREE.Scene();
  buildWorld(scene, state.world);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);

  const views = new Map<CharacterId, CharacterView>();
  for (const c of state.characters) {
    const view = createCharacterView(c);
    views.set(c.id, view);
    scene.add(view.root);
  }

  const previous = new Map<CharacterId, Pose>();
  const lastDrawn = new Map<CharacterId, { x: number; z: number }>();
  const follow = state.characters.find((c) => c.id === followId);
  let cameraYaw = follow?.facing ?? 0;

  const resize = (): void => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    webgl.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const onContextLost = (e: Event): void => {
    e.preventDefault();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);

  return {
    ok: true,
    renderer: {
      captureBeforeTick(s) {
        for (const c of s.characters) {
          previous.set(c.id, { x: c.position.x, z: c.position.z, facing: c.facing });
        }
      },
      draw(s, alpha, frameSeconds) {
        let followPose: Pose | null = null;
        let followMoving = false;
        for (const c of s.characters) {
          const view = views.get(c.id);
          if (view === undefined) continue;
          const prev = previous.get(c.id) ?? { x: c.position.x, z: c.position.z, facing: c.facing };
          const pose = {
            x: lerp(prev.x, c.position.x, alpha),
            z: lerp(prev.z, c.position.z, alpha),
            facing: lerpAngle(prev.facing, c.facing, alpha),
          };
          view.root.visible = c.alive;
          view.root.position.set(pose.x, 0, pose.z);
          view.root.rotation.y = pose.facing;
          const last = lastDrawn.get(c.id);
          const moving = last !== undefined && Math.hypot(pose.x - last.x, pose.z - last.z) > 1e-4;
          lastDrawn.set(c.id, { x: pose.x, z: pose.z });
          view.animate(frameSeconds, moving);
          if (c.id === followId) {
            followPose = pose;
            followMoving = moving;
          }
        }

        if (followPose !== null) {
          cameraYaw = followCameraYaw(cameraYaw, followPose.facing, followMoving, frameSeconds);
          camera.position.set(
            followPose.x - Math.sin(cameraYaw) * CAMERA_DISTANCE,
            CAMERA_HEIGHT,
            followPose.z - Math.cos(cameraYaw) * CAMERA_DISTANCE,
          );
          camera.lookAt(followPose.x, CAMERA_LOOK_HEIGHT, followPose.z);
        }
        webgl.render(scene, camera);
      },
      handleEvents(events) {
        for (const e of events) {
          if (e.type === 'attack') views.get(e.characterId)?.swing();
        }
      },
      cameraYaw: () => cameraYaw,
      dispose() {
        observer.disconnect();
        canvas.removeEventListener('webglcontextlost', onContextLost);
        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            (obj.geometry as THREE.BufferGeometry).dispose();
            const material = obj.material as THREE.Material | THREE.Material[];
            for (const m of Array.isArray(material) ? material : [material]) m.dispose();
          }
        });
        webgl.dispose();
        canvas.remove();
      },
    },
  };
}
