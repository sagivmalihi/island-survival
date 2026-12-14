/**
 * Render: draws a GameState with three.js. It reads the state and never changes it.
 *
 * Interpolation: the sim runs at a fixed 30 Hz but the screen refreshes at 60-120 Hz.
 * src/app calls captureBeforeTick(state) right before each step(), and draw(state, alpha)
 * every frame; characters and projectiles are drawn between their captured and current
 * positions.
 *
 * Every animation is driven by the `frameSeconds` passed to draw(), never by a clock, so the
 * gallery (gallery.html) can reproduce any moment exactly.
 */
import * as THREE from 'three';
import { MAX_HP } from '../sim';
import type { Character, CharacterId, GameEvent, GameState, Pickup } from '../sim';
import { lerp, lerpAngle } from './angles';
import { createFollowRig, followPlacement, snapToLightTexels, updateFollowRig } from './cameraMath';
import type { Vec3 } from './cameraMath';
import { createCharacterKit, createCharacterView } from './characterView';
import type { CharacterView, Pose } from './characterView';
import type { BadgeKind } from './badgeView';
import { aimCutout, createCutoutUniforms } from './cutout';
import { createEffectsView } from './effectsView';
import { createFramePacer } from './framePacer';
import { hashString } from './hash';
import { hitBurst, poofBurst, ringBurst, sparkleBurst } from './particles';
import { createPickupsView } from './pickupsView';
import { buildWorldView, worldBackground, worldFog } from './worldView';

export type GameRenderer = {
  /** Remember where everyone is, just before the sim advances a tick. */
  captureBeforeTick(state: GameState): void;
  /** Draw a frame. `alpha` (0..1) is how far we are between the last two ticks. */
  draw(state: GameState, alpha: number, frameSeconds: number): void;
  /** React to the events of a tick (swings, hits, poofs, sparkles). */
  handleEvents(events: readonly GameEvent[]): void;
  /** Where the camera looks (yaw, same convention as Character.facing). Input needs it. */
  cameraYaw(): number;
  dispose(): void;
};

export type RendererOptions = {
  /**
   * The local player's selfie as a data: or blob: URL of a square image, shown in their
   * badge. null or absent: a friendly default face. It is only drawn, never sent anywhere.
   */
  selfieUrl?: string | null;
};

export type CreateRendererResult =
  { ok: true; renderer: GameRenderer } | { ok: false; reason: 'webgl-unavailable' };

/** A fixed camera for the gallery: from `eye`, looking at `target`. `fog: false` for aerial shots. */
export type CameraShot = { eye: Vec3; target: Vec3; fov?: number; fog?: boolean };

export type RenderStats = {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  obstacles: number;
  decor: number;
  particles: number;
};

/** The game renderer plus the controls the gallery page needs. Not used by the game. */
export type GalleryRenderer = GameRenderer & {
  readonly canvas: HTMLCanvasElement;
  /** Resolves once the selfie (if any) has loaded or failed, so a shot shows it. */
  ready(): Promise<void>;
  /** Fixes the camera (null: back to following the player). */
  setCamera(shot: CameraShot | null): void;
  /** Like draw() without drawing: advances animations by `frameSeconds`. */
  advance(state: GameState, alpha: number, frameSeconds: number): void;
  /** Draws the current frame. */
  render(): void;
  stats(): RenderStats;
};

export type CreateGalleryRendererResult =
  { ok: true; renderer: GalleryRenderer } | { ok: false; reason: 'webgl-unavailable' };

/** Most pixels per CSS pixel: sharp on a Retina iPad, without paying for 3x. */
const MAX_PIXEL_RATIO = 2;
/** A character that moves further than this in one tick teleported: no sliding across. */
const SNAP_DISTANCE = 2;
const SHADOW_MAP_SIZE = 2048;
/** Half-size of the box around the player that gets sun shadows, metres. */
const SHADOW_HALF = 26;

const PICKUP_SPARKLES: Record<Pickup['kind'], readonly number[]> = {
  coin: [0xffd23f, 0xfff3a0, 0xffffff],
  weapon: [0xffe066, 0xffffff, 0xffb02e],
  teleport: [0xc08cff, 0xffffff, 0x7fd7ff],
};
const COIN_SPARKLES = [0xffd23f, 0xffe98a];
const POP_SPARKLES = [0xffffff, 0xfff3a0, 0x9fe8ff];
const TELEPORT_SPARKLES = [0xc08cff, 0xffffff, 0x7fd7ff];
const WEAPON_SPARKLES = [0xffffff, 0xd8ecff, 0xffd23f];

/**
 * Creates the 3D view inside `container`, following character `followId`.
 * Returns `{ ok: false }` (instead of throwing) when the device cannot do WebGL 2, so the
 * app can show a friendly message.
 */
export function createRenderer(
  container: HTMLElement,
  state: GameState,
  followId: CharacterId,
  options?: RendererOptions,
): CreateRendererResult {
  return buildRenderer(container, state, followId, options ?? {});
}

/** The same renderer with camera and frame controls, for gallery.html only. */
export function createGalleryRenderer(
  container: HTMLElement,
  state: GameState,
  followId: CharacterId,
  options?: RendererOptions,
): CreateGalleryRendererResult {
  return buildRenderer(container, state, followId, options ?? {});
}

function badgeKind(c: Character, followId: CharacterId): BadgeKind {
  if (c.id === followId) return 'self';
  return c.kind === 'player' ? 'player' : 'npc';
}

function buildRenderer(
  container: HTMLElement,
  initial: GameState,
  followId: CharacterId,
  options: RendererOptions,
): CreateGalleryRendererResult {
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
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  webgl.shadowMap.enabled = true;
  webgl.shadowMap.type = THREE.PCFShadowMap;
  container.append(canvas);

  const scene = new THREE.Scene();
  scene.background = worldBackground(initial.world.id);
  const fog = worldFog(initial.world.id);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1000);

  const cutout = createCutoutUniforms();
  const world = buildWorldView(initial.world, cutout);
  scene.add(world.group);
  const sun = world.sun;
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  sun.shadow.camera.left = -SHADOW_HALF;
  sun.shadow.camera.right = SHADOW_HALF;
  sun.shadow.camera.top = SHADOW_HALF;
  sun.shadow.camera.bottom = -SHADOW_HALF;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 140;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2.5;
  const shadowTexel = (SHADOW_HALF * 2) / SHADOW_MAP_SIZE;

  let selfie: HTMLImageElement | null = null;
  let selfieLoader: HTMLImageElement | null = null;
  let selfieSettled: Promise<void> = Promise.resolve();
  if (typeof options.selfieUrl === 'string' && options.selfieUrl !== '') {
    const img = new Image();
    img.decoding = 'async';
    selfieSettled = new Promise((resolve) => {
      img.onload = () => {
        selfie = img;
        resolve();
      };
      img.onerror = () => {
        selfie = null;
        resolve();
      };
    });
    img.src = options.selfieUrl;
    selfieLoader = img;
  }

  const kit = createCharacterKit(MAX_HP, () => selfie);
  const views = new Map<CharacterId, CharacterView>();
  const effects = createEffectsView();
  scene.add(effects.group);
  const pickups = createPickupsView();
  scene.add(pickups.group);

  const previous = new Map<CharacterId, Pose>();
  /** Characters that need a sparkle ring at their feet once draw() has placed them. */
  const pendingRings = new Set<CharacterId>();
  /** Knock-outs to poof where the state says the character is (the event has no position). */
  const pendingPoofs = new Set<CharacterId>();
  /** Characters announced by a 'spawn' event: they pop in when their view is created. */
  const spawning = new Set<CharacterId>();
  const follow = initial.characters.find((c) => c.id === followId);
  const rig = createFollowRig(follow?.facing ?? 0);
  let lastFollow: { x: number; z: number } | null = null;
  let shot: CameraShot | null = null;
  let time = 0;
  let eventCount = 0;
  let contextLost = false;
  let reportedError = false;
  let disposed = false;
  const tmp = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const bufferSize = new THREE.Vector2();

  const resize = (): void => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    webgl.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    webgl.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  window.addEventListener('orientationchange', resize);
  resize();

  // three.js stops drawing while the context is lost and rebuilds GPU resources when it is
  // restored; we only have to keep the page from crashing in between.
  const pacer = createFramePacer(gl, () => performance.now());
  const onContextLost = (e: Event): void => {
    e.preventDefault();
    contextLost = true;
    pacer.reset();
  };
  const onContextRestored = (): void => {
    contextLost = false;
    pacer.reset();
    resize();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  const poseOf = (c: Character, alpha: number): Pose => {
    const prev = previous.get(c.id);
    if (prev === undefined || Math.hypot(c.position.x - prev.x, c.position.z - prev.z) > SNAP_DISTANCE) {
      return { x: c.position.x, z: c.position.z, facing: c.facing };
    }
    return {
      x: lerp(prev.x, c.position.x, alpha),
      z: lerp(prev.z, c.position.z, alpha),
      facing: lerpAngle(prev.facing, c.facing, alpha),
    };
  };

  const validCharacter = (c: Character): boolean =>
    Number.isFinite(c.position.x) && Number.isFinite(c.position.z) && Number.isFinite(c.facing);

  const dropView = (id: CharacterId): void => {
    views.get(id)?.dispose();
    views.delete(id);
    previous.delete(id);
    pendingRings.delete(id);
    pendingPoofs.delete(id);
  };

  /** Makes the views match the state: characters may appear and disappear at any tick. */
  const syncViews = (s: GameState): void => {
    const present = new Set<CharacterId>();
    for (const c of s.characters) {
      present.add(c.id);
      if (!views.has(c.id)) {
        const view = createCharacterView(c, kit);
        views.set(c.id, view);
        scene.add(view.root);
        if (spawning.delete(c.id) && view.respawn()) pendingRings.add(c.id);
      }
    }
    for (const id of views.keys()) {
      if (!present.has(id)) dropView(id);
    }
    for (const id of spawning) {
      if (!present.has(id)) spawning.delete(id);
    }
  };

  const placeCamera = (s: GameState, alpha: number, dt: number): void => {
    scene.fog = shot?.fog === false ? null : fog;
    if (shot !== null) {
      camera.position.set(shot.eye.x, shot.eye.y, shot.eye.z);
      camera.lookAt(shot.target.x, shot.target.y, shot.target.z);
      if (shot.fov !== undefined && shot.fov !== camera.fov) {
        camera.fov = shot.fov;
        camera.updateProjectionMatrix();
      }
      return;
    }
    const me = s.characters.find((c) => c.id === followId);
    if (me !== undefined && validCharacter(me)) {
      const pose = poseOf(me, alpha);
      const moving = lastFollow !== null && Math.hypot(pose.x - lastFollow.x, pose.z - lastFollow.z) > 1e-4;
      lastFollow = { x: pose.x, z: pose.z };
      updateFollowRig(rig, pose, moving, dt);
    } else if (!rig.ready) {
      const b = s.world.bounds;
      updateFollowRig(
        rig,
        { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, facing: rig.yaw },
        false,
        dt,
      );
    }
    const place = followPlacement(rig);
    camera.position.set(place.eye.x, place.eye.y, place.eye.z);
    camera.lookAt(place.target.x, place.target.y, place.target.z);
  };

  const placeSun = (): void => {
    // The shadow box follows the camera's focus, a little ahead of it, snapped to texels.
    const dir = camera.getWorldDirection(tmp);
    const cx = (shot === null ? rig.fx : camera.position.x + dir.x * 8) + dir.x * 8;
    const cz = (shot === null ? rig.fz : camera.position.z + dir.z * 8) + dir.z * 8;
    const p = snapToLightTexels({ x: cx, y: 0, z: cz }, world.toSun, shadowTexel);
    sun.target.position.set(p.x, p.y, p.z);
    sun.position.set(p.x + world.toSun.x * 60, p.y + world.toSun.y * 60, p.z + world.toSun.z * 60);
    sun.target.updateMatrixWorld();
  };

  const advance = (s: GameState, alpha: number, frameSeconds: number): void => {
    const dt = Number.isFinite(frameSeconds) && frameSeconds > 0 ? frameSeconds : 0;
    const a = Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1;
    time += dt;
    syncViews(s);
    placeCamera(s, a, dt);
    camera.updateMatrixWorld();

    let focusChar: THREE.Vector3 | null = null;
    for (const id of pendingPoofs) {
      if (!views.has(id)) pendingPoofs.delete(id);
    }
    for (const c of s.characters) {
      const view = views.get(c.id);
      if (view === undefined || !validCharacter(c)) continue;
      const pose = poseOf(c, a);
      const changed = view.update(c, pose, badgeKind(c, followId), dt, time, camera);
      const seed = hashString(c.id) + eventCount;
      const poofed = pendingPoofs.delete(c.id);
      if (changed === 'knockout' || poofed) {
        view.chest(tmp);
        effects.spawn(poofBurst(tmp.x, tmp.y, tmp.z, seed));
      }
      if (changed === 'respawn' || pendingRings.has(c.id)) {
        pendingRings.delete(c.id);
        effects.spawn(ringBurst(pose.x, pose.z, seed, POP_SPARKLES));
      }
      if (c.id === followId && c.alive) focusChar = focus.set(pose.x, 0.95, pose.z);
    }

    placeSun();
    world.update(camera, time);
    pickups.update(s, a, time);
    effects.update(dt, camera);
    webgl.getDrawingBufferSize(bufferSize);
    aimCutout(cutout, camera, shot === null ? focusChar : null, bufferSize.x, bufferSize.y);
  };

  const render = (): void => {
    if (contextLost || disposed) return;
    webgl.render(scene, camera);
  };

  const reportOnce = (err: unknown): void => {
    if (reportedError) return;
    reportedError = true;
    console.error('render: a frame failed; drawing continues', err);
  };

  const renderer: GalleryRenderer = {
    canvas,
    ready: () => selfieSettled,
    captureBeforeTick(s) {
      for (const c of s.characters) {
        previous.set(c.id, { x: c.position.x, z: c.position.z, facing: c.facing });
      }
      pickups.captureBeforeTick(s);
    },
    draw(s, alpha, frameSeconds) {
      if (disposed) return;
      try {
        advance(s, alpha, frameSeconds);
        // While the GPU is still busy with the last frame, skip drawing (animation went on).
        if (contextLost || !pacer.ready()) return;
        render();
        pacer.submitted();
      } catch (err) {
        reportOnce(err);
      }
    },
    advance(s, alpha, frameSeconds) {
      advance(s, alpha, frameSeconds);
    },
    render,
    handleEvents(events) {
      for (const e of events) {
        eventCount++;
        switch (e.type) {
          case 'attack':
            views.get(e.characterId)?.attack(e.weaponId);
            break;
          case 'hit': {
            const view = views.get(e.targetId);
            if (view === undefined) break;
            view.hit();
            view.chest(tmp);
            effects.spawn(hitBurst(tmp.x, view.top - 0.2, tmp.z, hashString(e.targetId) + eventCount));
            break;
          }
          case 'knockout': {
            // No position in the event: draw() poofs the character where the state has it,
            // and starts its vanish there (unless the view already saw it go down).
            const view = views.get(e.targetId);
            if (view?.knockout() === true) pendingPoofs.add(e.targetId);
            break;
          }
          case 'respawn': {
            // Shown where the character comes back, once draw() has moved it there.
            if (views.get(e.characterId)?.respawn() === true) pendingRings.add(e.characterId);
            break;
          }
          case 'coin': {
            const view = views.get(e.characterId);
            if (view === undefined) break;
            view.chest(tmp);
            effects.spawn(
              sparkleBurst(tmp.x, view.top, tmp.z, hashString(e.characterId) + eventCount, COIN_SPARKLES, 8),
            );
            break;
          }
          case 'pickup': {
            const p = e.pickup.position;
            if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) break;
            effects.spawn(
              sparkleBurst(p.x, 0.6, p.z, e.pickup.id + eventCount, PICKUP_SPARKLES[e.pickup.kind]),
            );
            break;
          }
          case 'teleport': {
            if (Number.isFinite(e.from.x) && Number.isFinite(e.from.z)) {
              effects.spawn(ringBurst(e.from.x, e.from.z, eventCount, TELEPORT_SPARKLES));
            }
            if (Number.isFinite(e.to.x) && Number.isFinite(e.to.z)) {
              effects.spawn(ringBurst(e.to.x, e.to.z, eventCount + 1, TELEPORT_SPARKLES));
              // Arrive at once rather than gliding across the map.
              const prev = previous.get(e.characterId);
              if (prev !== undefined) previous.set(e.characterId, { ...prev, x: e.to.x, z: e.to.z });
            }
            break;
          }
          case 'gameOver':
            // The UI takes over; nothing to draw.
            break;
          case 'spawn': {
            const view = views.get(e.characterId);
            if (view === undefined) spawning.add(e.characterId);
            else if (view.respawn()) pendingRings.add(e.characterId);
            break;
          }
          case 'despawn':
            spawning.delete(e.characterId);
            dropView(e.characterId);
            break;
          case 'weaponGained': {
            const view = views.get(e.characterId);
            if (view === undefined) break;
            view.chest(tmp);
            effects.spawn(
              sparkleBurst(
                tmp.x,
                tmp.y + 0.3,
                tmp.z,
                hashString(e.characterId) + eventCount,
                WEAPON_SPARKLES,
                12,
              ),
            );
            break;
          }
        }
      }
    },
    cameraYaw: () => rig.yaw,
    setCamera(next) {
      shot = next;
      if (next === null && camera.fov !== 60) {
        camera.fov = 60;
        camera.updateProjectionMatrix();
      }
    },
    stats() {
      const w = world.stats();
      return {
        drawCalls: webgl.info.render.calls,
        triangles: webgl.info.render.triangles,
        geometries: webgl.info.memory.geometries,
        textures: webgl.info.memory.textures,
        programs: webgl.info.programs?.length ?? 0,
        obstacles: w.obstacles,
        decor: w.decor,
        particles: effects.liveCount(),
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      window.removeEventListener('orientationchange', resize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      if (selfieLoader !== null) {
        selfieLoader.onload = null;
        selfieLoader.onerror = null;
      }
      selfie = null;
      for (const view of views.values()) view.dispose();
      views.clear();
      kit.dispose();
      effects.dispose();
      pickups.dispose();
      world.dispose();
      webgl.dispose();
      try {
        // Give the context back now: iPad Safari only allows a few at a time.
        webgl.forceContextLoss();
      } catch {
        // Already lost; nothing to give back.
      }
      canvas.remove();
    },
  };
  return { ok: true, renderer };
}
