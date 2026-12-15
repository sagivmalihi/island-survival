/**
 * Render gallery (gallery.html): shows the real render modules without the game flow, so the
 * looks can be reviewed and screenshotted. Not linked from the game.
 *
 *   gallery.html?scene=outfits            every outfit, people and animals, front and back
 *   gallery.html?scene=closeup&outfit=cat one outfit, big, front and back (&weapon=bow)
 *   gallery.html?scene=badges             badges near and far, behind the player
 *   gallery.html?scene=weapons            every weapon held (front, back) and lying as a pickup
 *   gallery.html?scene=attacks            every weapon mid-attack (&t= picks the moment)
 *   gallery.html?scene=projectiles        every kind of shot in flight, from the side
 *   gallery.html?scene=blasts             explosions, teleport, purchases, equip, shot hits
 *   gallery.html?scene=world              a generated world in the follow camera, walking
 *   gallery.html?scene=island             a whole generated world from above
 *   gallery.html?scene=showcase           every obstacle look of a world, placed by hand
 *   gallery.html?scene=effects            attack, hit, knock-out poof, respawn, coin pickup
 *
 * More parameters: &t=0.3 (seconds of animation before the shot; deterministic), &world=city,
 * &seed=7 (which generated world), &quality=2 (a fixed quality level; default 0, the best),
 * &ui=0 (no toolbar, for screenshots), &play=1 (animate in real time).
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
  HIT_STUN_TICKS,
  MAX_HP,
  OUTFIT_IDS,
  SPAWN_PROTECTION_TICKS,
  TICK_DT,
  WEAPON_IDS,
  WORLD_IDS,
  createGame,
  newCharacter,
  outfitDef,
  weaponDef,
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
  WeaponId,
  WorldId,
} from '../sim';

const SCENES = [
  'outfits',
  'closeup',
  'badges',
  'weapons',
  'attacks',
  'projectiles',
  'blasts',
  'world',
  'island',
  'showcase',
  'effects',
] as const;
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
function openGround(
  half: number,
  characters: Character[],
  obstacles: Obstacle[] = [],
  worldId: WorldId = 'nature',
): GameState {
  const state = baseGame(worldId, 7);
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
  weaponId?: WeaponId,
): Character {
  const c = newCharacter(id, kind, name, outfitId, { x, z }, facing);
  c.protectedTicks = 0;
  if (weaponId !== undefined) {
    c.weaponId = weaponId;
    if (!c.inventory.includes(weaponId)) c.inventory.push(weaponId);
  }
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

/** Quality level for every panel (from &quality=, default 0: the best). */
let galleryQuality = 0;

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
  const created = createGalleryRenderer(element, state, followId, { selfieUrl, quality: galleryQuality });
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
  stageGrid(stage, 1, 4);
  const spacing = 2.6;
  const people = OUTFIT_IDS.filter((id) => outfitDef(id).kind === 'human');
  const animals = OUTFIT_IDS.filter((id) => outfitDef(id).kind === 'animal');
  const row = (shown: readonly OutfitId[], kind: CharacterKind, prefix: string): Character[] =>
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
  const shot = (z: number, count: number): CameraShot => ({
    eye: { x: 0, y: 1.6, z },
    target: { x: 0, y: 1.15, z: 0 },
    fov:
      2 *
      Math.atan(
        ((count * spacing) / 2 + 0.6) / Math.abs(z) / (window.innerWidth / (window.innerHeight / 4)),
      ) *
      (180 / Math.PI),
  });
  // People with player badges (the first is "me", with the selfie); animals as computer characters.
  const panels = [
    addPanel(stage, openGround(20, row(people, 'player', 'p')), 'p1', selfie, shot(14, people.length)),
    addPanel(stage, openGround(20, row(people, 'player', 'q')), 'none', null, shot(-14, people.length)),
    addPanel(stage, openGround(20, row(animals, 'npc', 'a')), 'none', null, shot(14, animals.length)),
    addPanel(stage, openGround(20, row(animals, 'npc', 'b')), 'none', null, shot(-14, animals.length)),
  ];
  const names = [
    'people: front (first = me, with selfie)',
    'people: back',
    'animals: front',
    'animals: back',
  ];
  panels.forEach((p, i) => {
    label(p, names[i] ?? '', 50, 'calc(100% - 28px)');
  });
  return { panels, defaultT: 0.6 };
}

function closeupScene(stage: HTMLElement, selfie: string, outfit: OutfitId, weapon: WeaponId): Scene {
  stageGrid(stage, 2, 1);
  const state = (): GameState =>
    openGround(12, [character('p1', 'player', outfitDef(outfit).nameHe, outfit, 0, 0, 0, weapon)]);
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
  if (p0 !== undefined) label(p0, `${outfit}: front`, 50, 'calc(100% - 28px)');
  if (p1 !== undefined) label(p1, `${outfit}: back`, 50, 'calc(100% - 28px)');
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
  const me = character('p1', 'player', 'אריאל', 'unicorn', 0, -3, 0, 'wand');
  state.characters.push(me);
  const ahead = state.world.spawnPoints
    .slice(1)
    .filter((p) => p.z > 6)
    .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const npcSpots: Vec2[] = [{ x: 2.6, z: 4.5 }, { x: -3.8, z: 6 }, ...ahead.slice(0, 2)];
  const npcs: [OutfitId, string, WeaponId][] = [
    ['wolf', 'בומבה', 'hammer'],
    ['pirate', 'זיזי', 'sword'],
    ['cat', 'קיווי', 'rifle'],
    ['dragon', 'מנגו', 'bazooka'],
  ];
  npcs.forEach(([outfit, name, weapon], i) => {
    const at = npcSpots[i];
    if (at === undefined) return;
    state.characters.push(character(`npc${String(i + 1)}`, 'npc', name, outfit, at.x, at.z, Math.PI, weapon));
  });
  // Coins, a weapon and a teleport lying ahead in the clearing, and a magic star in flight.
  state.pickups.push(
    { id: newPickupId(state), kind: 'coin', position: { x: -1.2, z: 1 }, amount: 1 },
    { id: newPickupId(state), kind: 'coin', position: { x: -1.0, z: 2 }, amount: 1 },
    { id: newPickupId(state), kind: 'coin', position: { x: -0.8, z: 3 }, amount: 5 },
    { id: newPickupId(state), kind: 'weapon', position: { x: 0.6, z: 7 }, weaponId: 'bow' },
    { id: newPickupId(state), kind: 'teleport', position: { x: -3.4, z: 2.5 } },
  );
  state.projectiles.push({
    id: newPickupId(state),
    ownerId: 'npc2',
    weaponId: 'wand',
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

/** Outfits that take turns holding the weapons, so each weapon is seen in more than one hand. */
const HOLDERS: OutfitId[] = ['knight', 'princess', 'fox', 'astronaut', 'pirate', 'lion'];

function weaponsScene(stage: HTMLElement, selfie: string): Scene {
  stageGrid(stage, 1, 3);
  const spacing = 2.8;
  const xs = WEAPON_IDS.map((_, i) => (i - (WEAPON_IDS.length - 1) / 2) * spacing);
  const holders = (prefix: string): Character[] =>
    WEAPON_IDS.map((w, i) =>
      character(
        `${prefix}${String(i + 1)}`,
        'npc',
        weaponDef(w).nameHe,
        HOLDERS[i] ?? 'dress',
        xs[i] ?? 0,
        0,
        0,
        w,
      ),
    );
  const wide = (z: number, y: number): CameraShot => ({
    eye: { x: 0, y, z },
    target: { x: 0, y: 1.0, z: 0 },
    fov:
      2 *
      Math.atan(
        (WEAPON_IDS.length * spacing * 0.5 + 0.5) /
          Math.abs(z) /
          (window.innerWidth / (window.innerHeight / 3)),
      ) *
      (180 / Math.PI),
  });
  // Pickups: every weapon, the teleport, and coins (one big).
  const ground = openGround(20, []);
  WEAPON_IDS.forEach((w, i) => {
    ground.pickups.push({
      id: newPickupId(ground),
      kind: 'weapon',
      position: { x: (xs[i] ?? 0) - 0.9, z: 0 },
      weaponId: w,
    });
  });
  ground.pickups.push(
    { id: newPickupId(ground), kind: 'teleport', position: { x: (xs[5] ?? 0) + 1.1, z: 0 } },
    { id: newPickupId(ground), kind: 'coin', position: { x: -2.2, z: 2.4 }, amount: 1 },
    { id: newPickupId(ground), kind: 'coin', position: { x: -1.2, z: 2.4 }, amount: 5 },
    { id: newPickupId(ground), kind: 'coin', position: { x: 2.2, z: 2.4 }, amount: 1 },
  );
  const panels = [
    addPanel(stage, openGround(20, holders('f')), 'none', selfie, wide(13, 1.9)),
    addPanel(stage, openGround(20, holders('b')), 'none', null, wide(-13, 2.2)),
    addPanel(stage, ground, 'none', null, {
      eye: { x: 0, y: 2.6, z: 13 },
      target: { x: 0, y: 0.8, z: 0 },
      fov: wide(13, 2.6).fov ?? 30,
    }),
  ];
  const names = [
    'weapons held: front',
    'weapons held: back',
    'pickups: every weapon, the teleport (right) and coins',
  ];
  panels.forEach((p, i) => {
    label(p, names[i] ?? '', 50, 'calc(100% - 28px)');
  });
  return { panels, defaultT: 0.5 };
}

function attacksScene(stage: HTMLElement, selfie: string): Scene {
  stageGrid(stage, 1, 2);
  const spacing = 2.8;
  const xs = WEAPON_IDS.map((_, i) => (i - (WEAPON_IDS.length - 1) / 2) * spacing);
  const make = (prefix: string): GameState =>
    openGround(
      20,
      WEAPON_IDS.map((w, i) =>
        character(
          `${prefix}${String(i + 1)}`,
          'npc',
          weaponDef(w).nameHe,
          HOLDERS[i] ?? 'dress',
          xs[i] ?? 0,
          0,
          Math.PI / 2,
          w,
        ),
      ),
    );
  const front = make('f');
  const side = make('s');
  const fov =
    2 *
    Math.atan(
      (WEAPON_IDS.length * spacing * 0.5 + 0.6) / 12 / (window.innerWidth / (window.innerHeight / 2)),
    ) *
    (180 / Math.PI);
  const panels = [
    addPanel(stage, front, 'none', selfie, {
      eye: { x: 0, y: 1.6, z: 12 },
      target: { x: 0, y: 1.1, z: 0 },
      fov,
    }),
    addPanel(stage, side, 'none', null, {
      eye: { x: 0, y: 4.5, z: -11.5 },
      target: { x: 0, y: 0.8, z: 0 },
      fov,
    }),
  ];
  const [p0, p1] = panels;
  if (p0 !== undefined) label(p0, 'attacks, from the side (facing right)', 50, 'calc(100% - 28px)');
  if (p1 !== undefined) label(p1, 'attacks, the other side, from above', 50, 'calc(100% - 28px)');
  return {
    panels,
    defaultT: 0.15,
    fire() {
      for (const panel of panels) {
        panel.renderer.handleEvents(
          panel.state.characters.map((c) => ({
            type: 'attack' as const,
            characterId: c.id,
            weaponId: c.weaponId,
          })),
        );
      }
    },
  };
}

function projectilesScene(stage: HTMLElement): Scene {
  stageGrid(stage, 1, 1);
  const ranged = WEAPON_IDS.filter((w) => weaponDef(w).attack.kind === 'projectile');
  const rows = ranged.map((_, i) => (i - (ranged.length - 1) / 2) * 2.6);
  const shooters = ranged.map((w, i) =>
    character(
      `s${String(i + 1)}`,
      'npc',
      weaponDef(w).nameHe,
      HOLDERS[i + 2] ?? 'dress',
      -4.6,
      rows[i] ?? 0,
      Math.PI / 2,
      w,
    ),
  );
  const state = openGround(24, shooters);
  ranged.forEach((w, i) => {
    const attack = weaponDef(w).attack;
    const speed = attack.kind === 'projectile' ? attack.speed : 10;
    state.projectiles.push({
      id: newPickupId(state),
      ownerId: `s${String(i + 1)}`,
      weaponId: w,
      position: { x: -3.0 + i * 1.6, z: rows[i] ?? 0 },
      velocity: { x: speed, z: 0 },
      ticksLeft: 90,
    });
  });
  const panel = addPanel(stage, state, 'none', null, {
    eye: { x: 0, y: 7.5, z: -13 },
    target: { x: 0, y: 0.6, z: 0 },
    fov: 50,
  });
  label(
    panel,
    'shots in flight: arrow, magic star, blaster, rocket (each from its own shooter)',
    50,
    'calc(100% - 28px)',
  );
  return {
    panels: [panel],
    defaultT: 0.3,
    tick() {
      for (const p of state.projectiles) {
        p.position.x += p.velocity.x * TICK_DT;
        p.position.z += p.velocity.z * TICK_DT;
        // Shots loop across the field, so any moment shows all of them.
        if (p.position.x > 5.6) p.position.x -= 8.6;
      }
    },
    fire() {
      panel.renderer.handleEvents(
        shooters.map((c) => ({ type: 'attack' as const, characterId: c.id, weaponId: c.weaponId })),
      );
    },
  };
}

function blastsScene(stage: HTMLElement, selfie: string): Scene {
  stageGrid(stage, 1, 1);
  const spacing = 3.2;
  const names = ['big boom', 'small boom', 'teleport', 'buy: life', 'buy: outfit', 'equip', 'shot hits'];
  const xs = names.map((_, i) => (i - (names.length - 1) / 2) * spacing);
  const x = (i: number): number => xs[i] ?? 0;
  const traveller = character('t', 'npc', 'קפיצה', 'ninja', x(2) + 0.8, -1, 0.3);
  const lifeBuyer = character('l', 'player', 'חיים', 'bunny', x(3), 0, 0.3);
  const outfitBuyer = character('o', 'player', 'בגד', 'pantsShirt', x(4), 0, 0.3);
  const equipper = character('e', 'npc', 'נשק', 'panda', x(5), 0, 0.3);
  const target = character('h', 'npc', 'פגיעה', 'penguin', x(6), 0, -0.3);
  const state = openGround(24, [traveller, lifeBuyer, outfitBuyer, equipper, target]);
  const panel = addPanel(stage, state, 'o', selfie, {
    eye: { x: 0, y: 4.8, z: 17.5 },
    target: { x: 0, y: 1.0, z: 0 },
    fov: 54,
  });
  const halfWidth =
    Math.hypot(17.5, 3.8) *
    Math.tan((27 * Math.PI) / 180) *
    (window.innerWidth / Math.max(1, window.innerHeight));
  names.forEach((name, i) => {
    label(panel, name, 50 + (x(i) / halfWidth) * 50, 'calc(100% - 34px)');
  });
  return {
    panels: [panel],
    defaultT: 0.25,
    tick() {
      tickTimers(state);
    },
    fire() {
      const from = { x: x(2) - 0.8, z: 1 };
      const to = { x: traveller.position.x, z: traveller.position.z };
      outfitBuyer.outfitId = 'superhero';
      equipper.weaponId = 'bazooka';
      equipper.inventory.push('bazooka');
      target.hp = 70;
      target.stunTicks = HIT_STUN_TICKS;
      const events: GameEvent[] = [
        { type: 'explosion', position: { x: x(0), z: 0 }, radius: 2.5, weaponId: 'bazooka' },
        { type: 'explosion', position: { x: x(1), z: 0 }, radius: 1.2, weaponId: 'bazooka' },
        { type: 'teleport', characterId: traveller.id, from, to },
        { type: 'purchase', characterId: lifeBuyer.id, item: { kind: 'life' }, cost: 10 },
        {
          type: 'purchase',
          characterId: outfitBuyer.id,
          item: { kind: 'outfit', outfitId: 'superhero' },
          cost: 60,
        },
        { type: 'equip', characterId: equipper.id, weaponId: 'bazooka' },
        { type: 'projectileHit', position: { x: x(6) - 0.4, z: 0.2 }, weaponId: 'wand', targetId: target.id },
        { type: 'hit', attackerId: equipper.id, targetId: target.id, damage: 15 },
      ];
      panel.renderer.handleEvents(events);
    },
  };
}

/** Every obstacle look of a world, hand-placed round a small square, with people and coins. */
function showcaseObstacles(worldId: WorldId): Obstacle[] {
  const c = (
    x: number,
    z: number,
    radius: number,
    height: number,
    look: Extract<Obstacle, { kind: 'circle' }>['look'],
  ): Obstacle => ({
    kind: 'circle',
    x,
    z,
    radius,
    height,
    look,
  });
  const b = (
    x: number,
    z: number,
    halfWidth: number,
    halfDepth: number,
    height: number,
    look: Extract<Obstacle, { kind: 'box' }>['look'],
  ): Obstacle => ({ kind: 'box', x, z, halfWidth, halfDepth, height, look });
  switch (worldId) {
    case 'underwater':
      return [
        c(-7, 5, 1.2, 2, 'coral'),
        c(-6, 8.4, 1.3, 2.1, 'coral'),
        c(4.2, 6.5, 0.8, 2.8, 'coral'),
        c(7.5, 3, 1.5, 1.1, 'coral'),
        c(-9, 0.5, 0.6, 3.2, 'seaweed'),
        c(9, -2, 0.6, 3, 'seaweed'),
        c(5.6, 0.2, 0.5, 1.1, 'barrel'),
        c(-5.5, -1.5, 0.3, 4, 'lamp'),
        b(0, 11, 4, 1.6, 2.6, 'wreck'),
        b(-10, 9, 1.6, 1.5, 2, 'wreck'),
        b(10, 9, 1.4, 1.2, 1.4, 'rock'),
      ];
    case 'city':
      return [
        b(-9, 9, 3.5, 3, 9, 'building'),
        b(0, 12, 3.5, 2.2, 6, 'building'),
        b(9, 9, 3, 3, 3.6, 'building'),
        b(-10, 0, 0.5, 3, 2.2, 'ruinWall'),
        b(4.5, 4, 2, 1, 1.4, 'car'),
        b(-4.8, 4.5, 1, 2, 1.4, 'car'),
        b(7.5, 0, 0.7, 0.7, 1.2, 'crate'),
        c(6, -1.8, 0.5, 1.1, 'barrel'),
        c(-6.5, -2, 0.3, 4, 'lamp'),
        c(2.2, 7, 0.4, 3, 'post'),
        c(10, 3.8, 0.8, 5, 'tree'),
      ];
    case 'nature':
      return [
        c(-7, 6, 0.6, 6, 'tree'),
        c(6, 7, 0.7, 7, 'pine'),
        c(8, 1, 0.5, 1, 'bush'),
        b(-6, -1, 1.4, 1.1, 1.2, 'rock'),
        b(3, 10, 1.8, 1.5, 0.7, 'rock'),
        c(-2.5, 9, 0.4, 3, 'post'),
      ];
  }
}

function showcaseScene(stage: HTMLElement, selfie: string, worldId: WorldId): Scene {
  stageGrid(stage, 1, 1);
  const chars = [
    character('p1', 'player', 'אריאל', 'princess', -1.2, -1, 0.2, 'wand'),
    character('npc1', 'npc', 'בומבה', 'fox', 1.6, 1.2, -0.6, 'bow'),
    character('npc2', 'npc', 'זיזי', 'astronaut', -2.8, 2.6, 0.5, 'rifle'),
  ];
  const state = openGround(16, chars, showcaseObstacles(worldId), worldId);
  state.pickups.push(
    { id: newPickupId(state), kind: 'coin', position: { x: 0.2, z: -2.6 }, amount: 1 },
    { id: newPickupId(state), kind: 'coin', position: { x: 0.9, z: -2 }, amount: 1 },
    { id: newPickupId(state), kind: 'coin', position: { x: 1.6, z: -1.4 }, amount: 5 },
    { id: newPickupId(state), kind: 'weapon', position: { x: 3.2, z: -2.5 }, weaponId: 'hammer' },
    { id: newPickupId(state), kind: 'teleport', position: { x: -3.6, z: -3.2 } },
  );
  const panel = addPanel(stage, state, 'p1', selfie, {
    eye: { x: 0, y: 7.5, z: -15.5 },
    target: { x: 0, y: 1.2, z: 4 },
    fov: 56,
  });
  label(panel, `${worldId}: every obstacle look, placed by hand`, 50, 'calc(100% - 28px)');
  return { panels: [panel], defaultT: 1.2 };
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
  const weapon = WEAPON_IDS.find((id) => id === params.get('weapon')) ?? 'sword';
  const qualityParam = Number(params.get('quality'));
  galleryQuality = params.has('quality') && Number.isInteger(qualityParam) ? qualityParam : 0;
  const seedParam = Number(params.get('seed'));
  const seed = params.has('seed') && Number.isInteger(seedParam) ? seedParam : 7;
  switch (name) {
    case 'outfits':
      return outfitsScene(stage, selfie);
    case 'closeup':
      return closeupScene(
        stage,
        selfie,
        OUTFIT_IDS.find((id) => id === params.get('outfit')) ?? 'dress',
        weapon,
      );
    case 'badges':
      return badgesScene(stage, selfie);
    case 'weapons':
      return weaponsScene(stage, selfie);
    case 'attacks':
      return attacksScene(stage, selfie);
    case 'projectiles':
      return projectilesScene(stage);
    case 'blasts':
      return blastsScene(stage, selfie);
    case 'showcase':
      return showcaseScene(stage, selfie, worldId);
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
  if (current === 'world' || current === 'island' || current === 'showcase') {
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
