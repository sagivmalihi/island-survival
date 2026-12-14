/**
 * Render gallery (gallery.html): shows the real render modules without the game flow, so the
 * looks can be reviewed and screenshotted. Not linked from the game.
 *
 *   gallery.html?scene=outfits            every outfit in a row, front and back, with badges
 *   gallery.html?scene=closeup&outfit=cat one outfit, big, front and back
 *   gallery.html?scene=badges             badges near and far, behind the player
 *   gallery.html?scene=world              the forest in the follow camera, player walking
 *   gallery.html?scene=island             the whole island from above
 *   gallery.html?scene=effects            attack, hit, knock-out poof, respawn, coin pickup
 *
 * More parameters: &t=0.3 (seconds of animation before the shot; deterministic), &world=city,
 * &dense=0 (the sim's own world instead of a dense test forest), &ui=0 (no toolbar, for
 * screenshots), &play=1 (animate in real time).
 *
 * window.__gallery exposes `ready`, `stats()`, `bench(frames)`, `loseContext()` and
 * `restoreContext()` for e2e/gallery.spec.ts. The selfie here is a generated cartoon, never
 * a real face.
 */
import { createGalleryRenderer } from '../render';
import type { CameraShot, GalleryRenderer, RenderStats } from '../render';
import {
  MAX_HP,
  OUTFIT_IDS,
  SCHEMA_VERSION,
  TICK_DT,
  WORLD_IDS,
  createGame,
  newCharacter,
  outfitDef,
} from '../sim';
import type {
  Character,
  CharacterKind,
  GameEvent,
  GameState,
  Obstacle,
  OutfitId,
  Pickup,
  World,
  WorldId,
} from '../sim';

const SCENES = ['outfits', 'closeup', 'badges', 'world', 'island', 'effects'] as const;
type SceneName = (typeof SCENES)[number];

type Panel = {
  renderer: GalleryRenderer;
  state: GameState;
  element: HTMLElement;
};

type Scene = {
  panels: Panel[];
  /** Seconds of animation shown when the URL has no `t`. */
  defaultT: number;
  /** Called on every tick of gallery time (1/30 s), after captureBeforeTick. */
  tick?: () => void;
  /** Fires the scene's events (effects scene). */
  fire?: () => void;
};

type GalleryHandle = {
  ready: boolean;
  scene: SceneName;
  stats(): RenderStats[];
  bench(frames: number): Promise<{ msPerFrame: number; frames: number }>;
  loseContext(): boolean;
  restoreContext(): boolean;
};

// ---------- state helpers ----------

function emptyWorld(id: WorldId, half: number, obstacles: Obstacle[] = []): World {
  return { id, bounds: { minX: -half, maxX: half, minZ: -half, maxZ: half }, obstacles };
}

function makeState(world: World, characters: Character[], pickups: Pickup[] = []): GameState {
  return {
    schemaVersion: SCHEMA_VERSION,
    tick: 0,
    rng: 1,
    nextEntityId: 1000,
    world,
    characters,
    pickups,
    projectiles: [],
  };
}

function character(
  id: string,
  kind: CharacterKind,
  name: string,
  outfitId: OutfitId,
  x: number,
  z: number,
  facing: number,
): Character {
  return newCharacter(id, kind, name, outfitId, { x, z }, facing);
}

/** A small deterministic generator for the test forest (the gallery is not the sim). */
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * A dense forest like the one the sim will generate: a few hundred trees, bushes and rocks
 * over 120 x 120 m, with a clear spawn area. Used to measure the cost of a full forest.
 */
function denseForest(seed: number): World {
  const half = 60;
  const rand = lcg(seed);
  const obstacles: Obstacle[] = [];
  const radiusOf = (o: Obstacle): number =>
    o.kind === 'circle' ? o.radius : Math.hypot(o.halfWidth, o.halfDepth);
  const fits = (o: Obstacle): boolean => {
    const r = radiusOf(o);
    if (Math.abs(o.x) + r > half - 1.5 || Math.abs(o.z) + r > half - 1.5) return false;
    if (Math.hypot(o.x, o.z) - r < 7) return false;
    return obstacles.every((p) => Math.hypot(p.x - o.x, p.z - o.z) > radiusOf(p) + r + 1.4);
  };
  const tryAdd = (make: () => Obstacle): void => {
    for (let i = 0; i < 30; i++) {
      const o = make();
      if (fits(o)) {
        obstacles.push(o);
        return;
      }
    }
  };
  for (let i = 0; i < 40; i++) {
    tryAdd(() => ({
      kind: 'box',
      x: (rand() * 2 - 1) * half,
      z: (rand() * 2 - 1) * half,
      halfWidth: 0.7 + rand() * 1.3,
      halfDepth: 0.7 + rand() * 1.3,
      height: 0.8 + rand() * 1.0,
    }));
  }
  for (let i = 0; i < 300; i++) {
    const bush = rand() < 0.15;
    tryAdd(() => ({
      kind: 'circle',
      x: (rand() * 2 - 1) * half,
      z: (rand() * 2 - 1) * half,
      radius: bush ? 0.8 + rand() * 0.5 : 0.5 + rand() * 0.6,
      height: bush ? 1.2 + rand() * 0.8 : 4 + rand() * 3,
    }));
  }
  return { id: 'nature', bounds: { minX: -half, maxX: half, minZ: -half, maxZ: half }, obstacles };
}

/** A cartoon placeholder "selfie", drawn on a canvas. Never a real face. */
function placeholderSelfie(): string {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx === null) return '';
  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, '#ffd6e8');
  bg.addColorStop(1, '#ffb0d0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#5a3420';
  ctx.beginPath();
  ctx.ellipse(128, 120, 92, 100, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f3c7a0';
  ctx.beginPath();
  ctx.ellipse(128, 140, 70, 78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a3420';
  ctx.beginPath();
  ctx.ellipse(128, 78, 74, 36, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b2024';
  for (const x of [100, 156]) {
    ctx.beginPath();
    ctx.ellipse(x, 140, 9, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#a0404a';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(128, 168, 22, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,110,140,0.5)';
  for (const x of [86, 170]) {
    ctx.beginPath();
    ctx.ellipse(x, 168, 14, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff5fa2';
  ctx.beginPath();
  ctx.arc(70, 70, 18, 0, Math.PI * 2);
  ctx.fill();
  return canvas.toDataURL('image/png');
}

// ---------- panels ----------

function addPanel(
  stage: HTMLElement,
  state: GameState,
  followId: string,
  selfieUrl: string | null,
  shot: CameraShot | null,
): Panel {
  const element = document.createElement('div');
  element.className = 'gallery-panel';
  stage.append(element);
  const created = createGalleryRenderer(element, state, followId, { selfieUrl });
  if (!created.ok) throw new Error('WebGL 2 is not available');
  created.renderer.setCamera(shot);
  return { renderer: created.renderer, state, element };
}

function label(panel: Panel, text: string, leftPercent: number, top: string): void {
  const el = document.createElement('div');
  el.className = 'gallery-label';
  el.textContent = text;
  el.style.left = `${String(leftPercent)}%`;
  el.style.top = top;
  panel.element.append(el);
}

function stageGrid(stage: HTMLElement, columns: number, rows: number): void {
  stage.style.gridTemplateColumns = `repeat(${String(columns)}, 1fr)`;
  stage.style.gridTemplateRows = `repeat(${String(rows)}, 1fr)`;
}

// ---------- scenes ----------

function outfitsScene(stage: HTMLElement, selfie: string): Scene {
  stageGrid(stage, 1, 2);
  const spacing = 3;
  const row = (kind: CharacterKind, prefix: string): Character[] =>
    OUTFIT_IDS.map((id, i) =>
      character(
        `${prefix}${String(i + 1)}`,
        kind,
        outfitDef(id).nameHe,
        id,
        (i - (OUTFIT_IDS.length - 1) / 2) * spacing,
        0,
        0,
      ),
    );
  const front = makeState(emptyWorld('nature', 16), row('player', 'p'));
  const back = makeState(emptyWorld('nature', 16), row('npc', 'npc'));
  // Front: players (the first is "me", with the selfie). Back: computer characters.
  const panels = [
    addPanel(stage, front, 'p1', selfie, {
      eye: { x: 0, y: 1.9, z: 9.6 },
      target: { x: 0, y: 1.25, z: 0 },
      fov: 48,
    }),
    addPanel(stage, back, 'none', null, {
      eye: { x: 0, y: 1.9, z: -9.6 },
      target: { x: 0, y: 1.25, z: 0 },
      fov: 48,
    }),
  ];
  const [p0, p1] = panels;
  if (p0 !== undefined) label(p0, 'front: player badges (first = me, with selfie)', 50, '4px');
  if (p1 !== undefined) label(p1, 'back: computer-character badges', 50, '4px');
  return { panels, defaultT: 0.6 };
}

function closeupScene(stage: HTMLElement, selfie: string, outfit: OutfitId): Scene {
  stageGrid(stage, 2, 1);
  const state = (): GameState =>
    makeState(emptyWorld('nature', 12), [
      character('p1', 'player', outfitDef(outfit).nameHe, outfit, 0, 0, 0),
    ]);
  const panels = [
    addPanel(stage, state(), 'p1', selfie, {
      eye: { x: 1.2, y: 1.7, z: 4.1 },
      target: { x: 0, y: 1.15, z: 0 },
      fov: 42,
    }),
    addPanel(stage, state(), 'p1', selfie, {
      eye: { x: -1.2, y: 1.9, z: -4.1 },
      target: { x: 0, y: 1.15, z: 0 },
      fov: 42,
    }),
  ];
  const [p0, p1] = panels;
  if (p0 !== undefined) label(p0, `${outfit}: front`, 50, '4px');
  if (p1 !== undefined) label(p1, `${outfit}: back`, 50, '4px');
  return { panels, defaultT: 0.6 };
}

function badgesScene(stage: HTMLElement, selfie: string): Scene {
  stageGrid(stage, 1, 1);
  const chars = [
    character('p1', 'player', 'אריאל', 'dress', 0, 0, 0),
    character('npc1', 'npc', 'בומבה', 'wolf', 1.6, 4.5, Math.PI),
    character('p2', 'player', 'נועה', 'knight', -3.2, 7.5, Math.PI),
    character('npc2', 'npc', 'פופקורן', 'dragon', 4.5, 13, Math.PI),
    character('npc3', 'npc', 'שוקו', 'cat', -6, 22, Math.PI),
    character('npc4', 'npc', 'טורבו', 'unicorn', 7, 32, Math.PI),
  ];
  const hp = [100, 65, 100, 25, 100, 100];
  chars.forEach((c, i) => {
    c.hp = hp[i] ?? MAX_HP;
  });
  const world = emptyWorld('nature', 40, [
    { kind: 'circle', x: -6, z: 9, radius: 0.8, height: 6 },
    { kind: 'circle', x: 8, z: 18, radius: 0.9, height: 5.5 },
    { kind: 'circle', x: -10, z: 26, radius: 0.7, height: 6.5 },
    { kind: 'box', x: 3.5, z: 24, halfWidth: 1.4, halfDepth: 1.1, height: 1.2 },
  ]);
  const panels = [addPanel(stage, makeState(world, chars), 'p1', selfie, null)];
  return { panels, defaultT: 1 };
}

function worldScene(stage: HTMLElement, selfie: string, worldId: WorldId, dense: boolean): Scene {
  stageGrid(stage, 1, 1);
  let state: GameState;
  if (worldId === 'nature' && dense) {
    const world = denseForest(11);
    state = makeState(world, [character('p1', 'player', 'אריאל', 'unicorn', 0, -3, 0)]);
    const npcs: [OutfitId, number, number, number, string][] = [
      ['wolf', 2.5, 6, Math.PI, 'בומבה'],
      ['knight', -4, 11, 2.6, 'זיזי'],
      ['cat', 6, 16, -2.6, 'קיווי'],
      ['dragon', -1, 22, Math.PI, 'מנגו'],
    ];
    npcs.forEach(([outfit, x, z, f, name], i) => {
      state.characters.push(character(`npc${String(i + 1)}`, 'npc', name, outfit, x, z, f));
    });
  } else {
    state = createGame({ seed: 7, worldId, players: [{ name: 'אריאל', outfitId: 'unicorn' }], npcCount: 4 });
  }
  // Coins, a weapon and a teleport lying ahead, and a bolt in flight.
  const ahead = (k: number, side: number): { x: number; z: number } => ({ x: side, z: -3 + k });
  state.pickups.push(
    { id: 1, kind: 'coin', position: ahead(4, -1.2), amount: 1 },
    { id: 2, kind: 'coin', position: ahead(5, -1.0), amount: 1 },
    { id: 3, kind: 'coin', position: ahead(6, -0.8), amount: 5 },
    { id: 4, kind: 'weapon', position: ahead(10, 0.6), weaponId: 'sword' },
    { id: 5, kind: 'teleport', position: ahead(8, -3.4) },
  );
  state.projectiles.push({
    id: 6,
    ownerId: 'npc2',
    weaponId: 'sword',
    position: { x: -2.5, z: 9 },
    velocity: { x: 6, z: -2 },
    ticksLeft: 30,
  });
  const me = state.characters[0];
  const panels = [addPanel(stage, state, me?.id ?? 'p1', selfie, null)];
  return {
    panels,
    defaultT: 1.2,
    tick() {
      // The player walks forward at full speed; the bolt flies.
      if (me !== undefined) {
        me.position.x += Math.sin(me.facing) * 4.5 * TICK_DT;
        me.position.z += Math.cos(me.facing) * 4.5 * TICK_DT;
      }
      for (const p of state.projectiles) {
        p.position.x += p.velocity.x * TICK_DT;
        p.position.z += p.velocity.z * TICK_DT;
      }
    },
  };
}

function islandScene(stage: HTMLElement, worldId: WorldId, dense: boolean): Scene {
  stageGrid(stage, 1, 1);
  const world =
    worldId === 'nature' && dense
      ? denseForest(11)
      : createGame({ seed: 7, worldId, players: [], npcCount: 0 }).world;
  const state = makeState(world, [character('p1', 'player', 'אריאל', 'dress', 0, 0, 0)]);
  const reach = world.bounds.maxX - world.bounds.minX;
  const panels = [
    addPanel(stage, state, 'p1', null, {
      eye: { x: reach * 0.5, y: reach * 0.62, z: -reach * 0.9 },
      target: { x: 0, y: 0, z: reach * 0.05 },
      fov: 55,
      fog: false,
    }),
  ];
  return { panels, defaultT: 0 };
}

const EFFECTS = ['attack', 'hit', 'knockout', 'respawn', 'coin'] as const;

function effectsScene(stage: HTMLElement, selfie: string): Scene {
  stageGrid(stage, 1, 1);
  const outfits: OutfitId[] = ['knight', 'cat', 'wolf', 'unicorn', 'pantsShirt'];
  const spacing = 2.6;
  const xs = EFFECTS.map((_, i) => (i - (EFFECTS.length - 1) / 2) * spacing);
  const chars = EFFECTS.map((name, i) =>
    character(
      `npc${String(i + 1)}`,
      i === 4 ? 'player' : 'npc',
      name,
      outfits[i] ?? 'dress',
      xs[i] ?? 0,
      0,
      0.35,
    ),
  );
  const respawner = chars[3];
  if (respawner !== undefined) {
    respawner.alive = false;
    respawner.hp = 0;
  }
  const coin: Pickup = { id: 1, kind: 'coin', position: { x: (xs[4] ?? 0) + 0.2, z: 0.6 }, amount: 1 };
  const state = makeState(emptyWorld('nature', 14), chars, [coin]);
  const panel = addPanel(stage, state, 'npc5', selfie, {
    eye: { x: 0, y: 2.6, z: 9.2 },
    target: { x: 0, y: 1.1, z: 0 },
    fov: 50,
  });
  // Where each character lands on screen: half the visible width at its distance (fov 50).
  const halfWidth =
    Math.hypot(9.2, 1.5) *
    Math.tan((25 * Math.PI) / 180) *
    (window.innerWidth / Math.max(1, window.innerHeight));
  EFFECTS.forEach((name, i) => {
    label(panel, name, 50 + ((xs[i] ?? 0) / halfWidth) * 50, 'calc(100% - 34px)');
  });
  return {
    panels: [panel],
    defaultT: 0.15,
    fire() {
      const [attacker, target, victim, back, collector] = chars;
      if (attacker === undefined || target === undefined || victim === undefined || back === undefined)
        return;
      if (collector === undefined) return;
      target.hp = 60;
      victim.hp = 0;
      victim.alive = false;
      back.hp = MAX_HP;
      back.alive = true;
      state.pickups = state.pickups.filter((p) => p.id !== coin.id);
      collector.coins += 1;
      const events: GameEvent[] = [
        { type: 'attack', characterId: attacker.id, weaponId: 'sword' },
        { type: 'hit', attackerId: attacker.id, targetId: target.id, damage: 40 },
        { type: 'knockout', attackerId: attacker.id, targetId: victim.id },
        { type: 'respawn', characterId: back.id },
        { type: 'pickup', characterId: collector.id, pickup: coin },
        { type: 'coin', characterId: collector.id, amount: 1 },
      ];
      panel.renderer.handleEvents(events);
    },
  };
}

// ---------- driver ----------

function readScene(params: URLSearchParams): SceneName {
  const s = params.get('scene');
  return SCENES.find((name) => name === s) ?? 'outfits';
}

function buildScene(name: SceneName, params: URLSearchParams, stage: HTMLElement): Scene {
  const selfie = placeholderSelfie();
  const worldId = WORLD_IDS.find((id) => id === params.get('world')) ?? 'nature';
  const dense = params.get('dense') !== '0';
  switch (name) {
    case 'outfits':
      return outfitsScene(stage, selfie);
    case 'closeup':
      return closeupScene(stage, selfie, OUTFIT_IDS.find((id) => id === params.get('outfit')) ?? 'dress');
    case 'badges':
      return badgesScene(stage, selfie);
    case 'world':
      return worldScene(stage, selfie, worldId, dense);
    case 'island':
      return islandScene(stage, worldId, dense);
    case 'effects':
      return effectsScene(stage, selfie);
  }
}

/** Advances every panel by `ticks` ticks of TICK_DT, the same way the game does. */
function runTicks(scene: Scene, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    for (const panel of scene.panels) panel.renderer.captureBeforeTick(panel.state);
    scene.tick?.();
    for (const panel of scene.panels) panel.renderer.advance(panel.state, 1, TICK_DT);
  }
}

function toolbar(bar: HTMLElement, current: SceneName, params: URLSearchParams): void {
  bar.hidden = false;
  const link = (text: string, query: Record<string, string>): HTMLAnchorElement => {
    const a = document.createElement('a');
    const next = new URLSearchParams(query);
    a.href = `?${next.toString()}`;
    a.textContent = text;
    return a;
  };
  for (const name of SCENES) {
    const a = link(name, { scene: name });
    if (name === current) a.setAttribute('aria-current', 'page');
    bar.append(a);
  }
  if (current === 'closeup') {
    for (const id of OUTFIT_IDS) bar.append(link(id, { scene: 'closeup', outfit: id }));
  }
  if (current === 'world' || current === 'island') {
    for (const id of WORLD_IDS) bar.append(link(id, { scene: current, world: id }));
  }
  const play = params.get('play') === '1';
  const toggle = link(play ? 'stop' : 'play', { ...Object.fromEntries(params), play: play ? '0' : '1' });
  bar.append(toggle);
}

async function start(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const stage = document.getElementById('gallery-stage');
  const bar = document.getElementById('gallery-bar');
  if (stage === null || bar === null) throw new Error('gallery.html is missing its stage');
  const name = readScene(params);
  if (params.get('ui') !== '0') toolbar(bar, name, params);

  const scene = buildScene(name, params, stage);
  await Promise.all(scene.panels.map((p) => p.renderer.ready()));
  const tParam = Number(params.get('t'));
  const t = params.has('t') && Number.isFinite(tParam) && tParam >= 0 ? tParam : scene.defaultT;

  // Settle one frame (characters placed, camera placed), fire events, then run to time t.
  for (const panel of scene.panels) panel.renderer.advance(panel.state, 1, 0);
  scene.fire?.();
  runTicks(scene, Math.round(t / TICK_DT));
  for (const panel of scene.panels) panel.renderer.render();

  let loseExt: WEBGL_lose_context | null = null;
  const handle: GalleryHandle = {
    ready: false,
    scene: name,
    stats: () =>
      scene.panels.map((p) => {
        p.renderer.render();
        return p.renderer.stats();
      }),
    bench(frames) {
      // Reading one pixel back waits for the GPU (or SwiftShader) to finish the frame, so the
      // time is the real cost of drawing it, not just of queueing the commands.
      const pixel = new Uint8Array(4);
      return new Promise((resolve) => {
        let n = 0;
        let busy = 0;
        const frame = (): void => {
          const t0 = performance.now();
          for (const p of scene.panels) {
            p.renderer.draw(p.state, 1, 1 / 60);
            const gl = p.renderer.canvas.getContext('webgl2');
            gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          }
          busy += performance.now() - t0;
          n++;
          if (n < frames) requestAnimationFrame(frame);
          else resolve({ msPerFrame: busy / frames, frames });
        };
        requestAnimationFrame(frame);
      });
    },
    loseContext() {
      // Kept: a lost context no longer hands out extensions, and restoring needs this one.
      loseExt ??=
        scene.panels[0]?.renderer.canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context') ?? null;
      if (loseExt === null) return false;
      loseExt.loseContext();
      return true;
    },
    restoreContext() {
      if (loseExt === null) return false;
      loseExt.restoreContext();
      return true;
    },
  };
  Object.defineProperty(window, '__gallery', { value: handle, configurable: true });

  if (params.get('play') === '1') {
    let last = performance.now();
    let pending = 0;
    let sinceFire = 0;
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      pending += dt;
      sinceFire += dt;
      if (scene.fire !== undefined && sinceFire > 2) {
        sinceFire = 0;
        scene.fire();
      }
      const ticks = Math.floor(pending / TICK_DT);
      pending -= ticks * TICK_DT;
      runTicks(scene, ticks);
      for (const panel of scene.panels) panel.renderer.render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  handle.ready = true;
  document.body.dataset.ready = 'true';
}

void start();
