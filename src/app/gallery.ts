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
 * &seed=7 (which generated world), &ui=0 (no toolbar, for screenshots), &play=1 (animate in
 * real time).
 *
 * Every state starts as a real createGame() state (characters from newCharacter()), so the
 * gallery always has exactly the shape the game has; scenes then place things by hand.
 *
 * window.__gallery exposes `ready`, `stats()`, `bench(frames)`, `loseContext()` and
 * `restoreContext()` for e2e/gallery.spec.ts. The selfie here is a generated cartoon, never
 * a real face.
 */
import { createGalleryRenderer } from '../render';
import type { CameraShot, GalleryRenderer, RenderStats } from '../render';
import {
  FREE_OUTFIT_IDS,
  HIT_STUN_TICKS,
  MAX_HP,
  OUTFIT_IDS,
  SPAWN_PROTECTION_TICKS,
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
  Vec2,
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

/** A real game state for `worldId` with nobody in it yet. */
function baseGame(worldId: WorldId, seed: number): GameState {
  const state = createGame({ seed, worldId, players: [], npcCount: 0 });
  state.characters = [];
  return state;
}

/** A real game state on open ground (the world's look, no obstacles) of half-size `half`. */
function openGround(half: number, characters: Character[], obstacles: Obstacle[] = []): GameState {
  const state = baseGame('nature', 7);
  state.world = {
    ...state.world,
    bounds: { minX: -half, maxX: half, minZ: -half, maxZ: half },
    obstacles,
    spawnPoints: [{ x: 0, z: 0 }],
  };
  state.characters = characters;
  state.pickups = [];
  return state;
}

/** A character as the sim makes it, without the spawn shield unless a scene asks for one. */
function character(
  id: string,
  kind: CharacterKind,
  name: string,
  outfitId: OutfitId,
  x: number,
  z: number,
  facing: number,
): Character {
  const c = newCharacter(id, kind, name, outfitId, { x, z }, facing);
  c.protectedTicks = 0;
  return c;
}

function newPickupId(state: GameState): number {
  const id = state.nextEntityId;
  state.nextEntityId += 1;
  return id;
}

/** Counts the sim's timers down the way step() does, for scenes that do not run the sim. */
function tickTimers(state: GameState): void {
  for (const c of state.characters) {
    if (c.stunTicks > 0) c.stunTicks -= 1;
    if (c.protectedTicks > 0) c.protectedTicks -= 1;
  }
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
  // PHASE2-PLACEHOLDER: the free outfits only, until the shop outfits have their own models.
  const shown = FREE_OUTFIT_IDS;
  const row = (kind: CharacterKind, prefix: string): Character[] =>
    shown.map((id, i) =>
      character(
        `${prefix}${String(i + 1)}`,
        kind,
        outfitDef(id).nameHe,
        id,
        (i - (shown.length - 1) / 2) * spacing,
        0,
        0,
      ),
    );
  const front = openGround(16, row('player', 'p'));
  const back = openGround(16, row('npc', 'npc'));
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
    openGround(12, [character('p1', 'player', outfitDef(outfit).nameHe, outfit, 0, 0, 0)]);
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
  const trees: Obstacle[] = [
    { kind: 'circle', x: -6, z: 9, radius: 0.6, height: 6, look: 'tree' },
    { kind: 'circle', x: 8, z: 18, radius: 0.7, height: 7, look: 'pine' },
    { kind: 'circle', x: -10, z: 26, radius: 0.6, height: 6.5, look: 'tree' },
    { kind: 'box', x: 3.5, z: 24, halfWidth: 1.4, halfDepth: 1.1, height: 1.2, look: 'rock' },
  ];
  const panels = [addPanel(stage, openGround(40, chars, trees), 'p1', selfie, null)];
  return { panels, defaultT: 1 };
}

function worldScene(stage: HTMLElement, selfie: string, worldId: WorldId, seed: number): Scene {
  stageGrid(stage, 1, 1);
  // The real generated world (with its own coins), the player walking out of the centre
  // clearing, computer characters near it and in the nearest clearings ahead.
  const state = baseGame(worldId, seed);
  const me = character('p1', 'player', 'אריאל', 'unicorn', 0, -3, 0);
  state.characters.push(me);
  const ahead = state.world.spawnPoints
    .slice(1)
    .filter((p) => p.z > 6)
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const npcSpots: Vec2[] = [{ x: 2.6, z: 4.5 }, { x: -3.8, z: 6 }, ...ahead.slice(0, 2)];
  const npcs: [OutfitId, string][] = [
    ['wolf', 'בומבה'],
    ['knight', 'זיזי'],
    ['cat', 'קיווי'],
    ['dragon', 'מנגו'],
  ];
  npcs.forEach(([outfit, name], i) => {
    const at = npcSpots[i];
    if (at === undefined) return;
    state.characters.push(character(`npc${String(i + 1)}`, 'npc', name, outfit, at.x, at.z, Math.PI));
  });
  // Coins, a weapon and a teleport lying ahead in the clearing, and a bolt in flight.
  state.pickups.push(
    { id: newPickupId(state), kind: 'coin', position: { x: -1.2, z: 1 }, amount: 1 },
    { id: newPickupId(state), kind: 'coin', position: { x: -1.0, z: 2 }, amount: 1 },
    { id: newPickupId(state), kind: 'coin', position: { x: -0.8, z: 3 }, amount: 5 },
    { id: newPickupId(state), kind: 'weapon', position: { x: 0.6, z: 7 }, weaponId: 'sword' },
    { id: newPickupId(state), kind: 'teleport', position: { x: -3.4, z: 2.5 } },
  );
  state.projectiles.push({
    id: newPickupId(state),
    ownerId: 'npc2',
    weaponId: 'sword',
    position: { x: -2.5, z: 7 },
    velocity: { x: 6, z: -2 },
    ticksLeft: 30,
  });
  const panels = [addPanel(stage, state, me.id, selfie, null)];
  return {
    panels,
    defaultT: 1.2,
    tick() {
      // The player walks forward at full speed; the bolt flies.
      me.position.x += Math.sin(me.facing) * 4.5 * TICK_DT;
      me.position.z += Math.cos(me.facing) * 4.5 * TICK_DT;
      for (const p of state.projectiles) {
        p.position.x += p.velocity.x * TICK_DT;
        p.position.z += p.velocity.z * TICK_DT;
      }
    },
  };
}

function islandScene(stage: HTMLElement, worldId: WorldId, seed: number): Scene {
  stageGrid(stage, 1, 1);
  const state = baseGame(worldId, seed);
  state.characters.push(character('p1', 'player', 'אריאל', 'dress', 0, 0, 0));
  const b = state.world.bounds;
  const reach = b.maxX - b.minX;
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

const EFFECTS = ['attack', 'hit', 'knockout', 'spawn', 'coin'] as const;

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
  // The 'spawn' column starts empty: its character joins the game when the events fire.
  const [attacker, target, victim, newcomer, collector] = chars;
  const state = openGround(
    14,
    chars.filter((c) => c !== newcomer),
  );
  const coin: Pickup = {
    id: newPickupId(state),
    kind: 'coin',
    position: { x: (xs[4] ?? 0) + 0.2, z: 0.6 },
    amount: 1,
  };
  state.pickups.push(coin);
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
    tick() {
      tickTimers(state);
    },
    fire() {
      if (attacker === undefined || target === undefined || victim === undefined) return;
      if (newcomer === undefined || collector === undefined) return;
      target.hp = 60;
      target.stunTicks = HIT_STUN_TICKS;
      victim.hp = 0;
      victim.alive = false;
      if (!state.characters.includes(newcomer)) state.characters.push(newcomer);
      newcomer.hp = MAX_HP;
      newcomer.alive = true;
      newcomer.protectedTicks = SPAWN_PROTECTION_TICKS;
      state.pickups = state.pickups.filter((p) => p.id !== coin.id);
      collector.coins += 1;
      const events: GameEvent[] = [
        { type: 'attack', characterId: attacker.id, weaponId: 'sword' },
        { type: 'hit', attackerId: attacker.id, targetId: target.id, damage: 40 },
        { type: 'knockout', attackerId: attacker.id, targetId: victim.id },
        { type: 'spawn', characterId: newcomer.id },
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
  const seedParam = Number(params.get('seed'));
  const seed = params.has('seed') && Number.isInteger(seedParam) ? seedParam : 7;
  switch (name) {
    case 'outfits':
      return outfitsScene(stage, selfie);
    case 'closeup':
      return closeupScene(stage, selfie, OUTFIT_IDS.find((id) => id === params.get('outfit')) ?? 'dress');
    case 'badges':
      return badgesScene(stage, selfie);
    case 'world':
      return worldScene(stage, selfie, worldId, seed);
    case 'island':
      return islandScene(stage, worldId, seed);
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
