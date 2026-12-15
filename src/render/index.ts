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
import type { Character, CharacterId, GameEvent, GameState, Pickup, ShopItem, WeaponId } from '../sim';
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
import {
  bubbleTrail,
  celebrationBurst,
  explosionBurst,
  hitBurst,
  impactBurst,
  muzzleBurst,
  poofBurst,
  ringBurst,
  sparkleBurst,
  swirlBurst,
} from './particles';
import { createPickupsView } from './pickupsView';
import { PROJECTILE_HEIGHT, createProjectilesView } from './projectilesView';
import { START_LEVEL, createGovernor, governFrame, qualitySettings, resetGovernor } from './quality';
import { loadSelfie } from './selfieImage';
import { WEAPON_FX } from './weaponFx';
import { buildWorldView, worldBackground, worldFog, worldFogRange } from './worldView';

export { createOutfitPreview } from './outfitPreview';
export type { CreateOutfitPreviewResult, OutfitPreview, OutfitPreviewOptions } from './outfitPreview';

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
  /**
   * Picture quality: 'auto' (the default) starts at a middle level and follows how fast
   * frames really come; a number fixes a level, 0 = best (QUALITY_LEVELS in quality.ts).
   */
  quality?: number | 'auto';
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
  /** The quality level drawing now (0 = best). */
  quality: number;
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

/** A character that moves further than this in one tick teleported: no sliding across. */
const SNAP_DISTANCE = 2;
/** Half-size of the box around the player that gets sun shadows, metres. */
const SHADOW_HALF = 26;
/** Seconds between the little bubbles each character breathes out under the sea. */
const BUBBLE_EVERY = 0.6;

const PICKUP_SPARKLES: Record<Pickup['kind'], readonly number[]> = {
  coin: [0xffd23f, 0xfff3a0, 0xffffff],
  weapon: [0xffe066, 0xffffff, 0xffb02e],
  teleport: [0xc08cff, 0xffffff, 0x7fd7ff],
};
const COIN_SPARKLES = [0xffd23f, 0xffe98a];
const POP_SPARKLES = [0xffffff, 0xfff3a0, 0x9fe8ff];
const TELEPORT_SPARKLES = [0xc08cff, 0xffffff, 0x7fd7ff, 0xff9fe0];
const WEAPON_SPARKLES = [0xffffff, 0xd8ecff, 0xffd23f];

/** Colours of the celebration for each kind of purchase, and the glow over the character. */
const PURCHASE_LOOK: Record<ShopItem['kind'], { colors: readonly number[]; glow: number }> = {
  life: { colors: [0xff5f97, 0xffffff, 0xff9fc2], glow: 0xff5f97 },
  weapon: { colors: [0xffd23f, 0xffffff, 0xffb02e], glow: 0xffd23f },
  outfit: { colors: [0xff5f97, 0xffd23f, 0x3fb8ff, 0x9be06a, 0xb98cff], glow: 0xffd8f0 },
};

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
  const fixedQuality = options.quality === undefined || options.quality === 'auto' ? null : options.quality;
  const governor = createGovernor(fixedQuality ?? START_LEVEL);
  let level = governor.level;
  let settings = qualitySettings(level);
  webgl.setPixelRatio(Math.min(window.devicePixelRatio, settings.pixelRatio));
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
  const fogRange = worldFogRange(initial.world.id);
  sun.castShadow = settings.shadowMap > 0;
  sun.shadow.mapSize.set(Math.max(256, settings.shadowMap), Math.max(256, settings.shadowMap));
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
  let shadowTexel = (SHADOW_HALF * 2) / sun.shadow.mapSize.x;

  const selfie = loadSelfie(options.selfieUrl);

  const kit = createCharacterKit(MAX_HP, () => selfie.get());
  const views = new Map<CharacterId, CharacterView>();
  const effects = createEffectsView();
  scene.add(effects.group);
  const pickups = createPickupsView();
  scene.add(pickups.group);
  const projectiles = createProjectilesView();
  scene.add(projectiles.group);
  const underwater = initial.world.id === 'underwater';

  const previous = new Map<CharacterId, Pose>();
  /** Characters that need a sparkle ring at their feet once draw() has placed them. */
  const pendingRings = new Set<CharacterId>();
  /** Knock-outs to poof where the state says the character is (the event has no position). */
  const pendingPoofs = new Set<CharacterId>();
  /** Characters announced by a 'spawn' event: they pop in when their view is created. */
  const spawning = new Set<CharacterId>();
  /** Shots fired this tick: the muzzle flash is drawn once draw() has posed the shooter. */
  const pendingMuzzles = new Map<CharacterId, WeaponId>();
  /** Glows (purchases) and sparkles (a new weapon in hand) to show once the view exists. */
  const pendingGlows = new Map<CharacterId, number>();
  let bubbleClock = 0;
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
    webgl.setPixelRatio(Math.min(window.devicePixelRatio, settings.pixelRatio));
    webgl.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  window.addEventListener('orientationchange', resize);
  resize();

  /** Puts quality level `next` into effect: resolution, shadows, how much world is drawn. */
  const applyQuality = (next: number): void => {
    level = next;
    settings = qualitySettings(next);
    const shadows = settings.shadowMap > 0;
    if (sun.castShadow !== shadows) sun.castShadow = shadows;
    if (shadows && sun.shadow.mapSize.x !== settings.shadowMap) {
      sun.shadow.mapSize.set(settings.shadowMap, settings.shadowMap);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    shadowTexel = (SHADOW_HALF * 2) / sun.shadow.mapSize.x;
    // Fog closes in before the draw distance, so nothing pops out of thin air.
    fog.far = Math.min(fogRange.far, settings.drawDistance * 0.95);
    fog.near = Math.min(fogRange.near, fog.far * 0.45);
    world.setDetail({
      decorDensity: settings.decorDensity,
      drawDistance: settings.drawDistance,
      ambience: settings.ambience,
      caustics: settings.caustics,
    });
    resize();
  };
  applyQuality(level);
  let lastSubmit: number | null = null;

  // three.js stops drawing while the context is lost and rebuilds GPU resources when it is
  // restored; we only have to keep the page from crashing in between.
  const pacer = createFramePacer(gl, () => performance.now());
  const restartTiming = (): void => {
    lastSubmit = null;
    resetGovernor(governor);
  };
  const onContextLost = (e: Event): void => {
    e.preventDefault();
    contextLost = true;
    pacer.reset();
    restartTiming();
  };
  const onContextRestored = (): void => {
    contextLost = false;
    pacer.reset();
    restartTiming();
    resize();
  };
  const onVisibility = (): void => {
    restartTiming();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  document.addEventListener('visibilitychange', onVisibility);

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
    pendingMuzzles.delete(id);
    pendingGlows.delete(id);
  };

  /** Makes the views match the state: characters may appear and disappear at any tick. */
  const syncViews = (s: GameState): void => {
    const present = new Set<CharacterId>();
    for (const c of s.characters) {
      present.add(c.id);
      if (!views.has(c.id)) {
        const view = createCharacterView(c, kit, c.id === followId ? null : cutout);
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
    bubbleClock += dt;
    const breathe = underwater && bubbleClock >= BUBBLE_EVERY;
    if (breathe) bubbleClock = 0;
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
      const glow = pendingGlows.get(c.id);
      if (glow !== undefined) {
        pendingGlows.delete(c.id);
        view.glow(glow);
      }
      const shot = pendingMuzzles.get(c.id);
      if (shot !== undefined) {
        pendingMuzzles.delete(c.id);
        const fx = WEAPON_FX[shot];
        view.muzzle(tmp);
        effects.spawn(
          muzzleBurst(
            tmp.x,
            tmp.y,
            tmp.z,
            Math.sin(pose.facing),
            Math.cos(pose.facing),
            seed,
            fx.muzzle,
            fx.smoke,
          ),
        );
      }
      if (breathe && c.alive) {
        effects.spawn(bubbleTrail(pose.x, view.top - 0.1, pose.z, seed + Math.round(time * 10)));
      }
      if (c.id === followId && c.alive) focusChar = focus.set(pose.x, 0.95, pose.z);
    }

    placeSun();
    world.update(camera, time);
    pickups.update(s, a, time);
    projectiles.update(s, a, time, camera);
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
    ready: () => selfie.settled,
    captureBeforeTick(s) {
      for (const c of s.characters) {
        previous.set(c.id, { x: c.position.x, z: c.position.z, facing: c.facing });
      }
      pickups.captureBeforeTick(s);
      projectiles.captureBeforeTick(s);
    },
    draw(s, alpha, frameSeconds) {
      if (disposed) return;
      try {
        advance(s, alpha, frameSeconds);
        // While the GPU is still busy with the last frame, skip drawing (animation went on).
        if (contextLost || !pacer.ready()) return;
        render();
        pacer.submitted();
        // The time between frames actually drawn is what the player sees (a GPU that cannot
        // keep up makes the pacer skip frames, which stretches it).
        const now = performance.now();
        if (fixedQuality === null && lastSubmit !== null && governFrame(governor, now - lastSubmit)) {
          applyQuality(governor.level);
        }
        lastSubmit = now;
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
          case 'attack': {
            const view = views.get(e.characterId);
            if (view === undefined) break;
            view.attack(e.weaponId);
            if (WEAPON_FX[e.weaponId].projectile !== 'bolt') pendingMuzzles.set(e.characterId, e.weaponId);
            break;
          }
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
            // A swirl carries the character away, another sets it down, and it pops in.
            if (Number.isFinite(e.from.x) && Number.isFinite(e.from.z)) {
              effects.spawn(swirlBurst(e.from.x, e.from.z, eventCount, TELEPORT_SPARKLES, 'vanish'));
            }
            if (Number.isFinite(e.to.x) && Number.isFinite(e.to.z)) {
              effects.spawn(swirlBurst(e.to.x, e.to.z, eventCount + 1, TELEPORT_SPARKLES, 'appear'));
              // Arrive at once rather than gliding across the map.
              const prev = previous.get(e.characterId);
              if (prev !== undefined) previous.set(e.characterId, { ...prev, x: e.to.x, z: e.to.z });
              views.get(e.characterId)?.respawn();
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
          case 'purchase': {
            const view = views.get(e.characterId);
            if (view === undefined) break;
            const look = PURCHASE_LOOK[e.item.kind];
            view.chest(tmp);
            effects.spawn(
              celebrationBurst(tmp.x, tmp.y, tmp.z, hashString(e.characterId) + eventCount, look.colors),
            );
            pendingGlows.set(e.characterId, look.glow);
            break;
          }
          case 'equip': {
            // The new weapon pops into the hand (the view sees the switch); a sparkle there.
            const view = views.get(e.characterId);
            if (view === undefined) break;
            view.chest(tmp);
            effects.spawn(
              sparkleBurst(
                tmp.x,
                tmp.y + 0.1,
                tmp.z,
                hashString(e.characterId) + eventCount,
                WEAPON_SPARKLES,
                10,
              ),
            );
            break;
          }
          case 'explosion': {
            const p = e.position;
            if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) break;
            effects.spawn(explosionBurst(p.x, p.z, e.radius, eventCount * 31 + 7));
            break;
          }
          case 'projectileHit': {
            const p = e.position;
            if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) break;
            effects.spawn(
              impactBurst(
                p.x,
                PROJECTILE_HEIGHT,
                p.z,
                eventCount * 17 + 3,
                WEAPON_FX[e.weaponId].impact,
                e.targetId !== null,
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
        quality: level,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      window.removeEventListener('orientationchange', resize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      document.removeEventListener('visibilitychange', onVisibility);
      selfie.dispose();
      for (const view of views.values()) view.dispose();
      views.clear();
      kit.dispose();
      effects.dispose();
      pickups.dispose();
      projectiles.dispose();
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
