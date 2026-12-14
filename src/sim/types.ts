/**
 * The simulation contract. Everything other layers (and future feature agents) need to know
 * about game state is declared here.
 *
 * Rules for every type in this file:
 * - Plain JSON data only: objects, arrays, strings, finite numbers, booleans, null.
 *   No classes, Maps, Sets, functions, Dates, `undefined` values or optional-with-undefined.
 *   `serialize()` assigns GameState to a JSON type, so breaking this fails typecheck.
 * - Declared with `type`, not `interface` (lint-enforced), which is what makes that
 *   JSON check possible.
 * - Nothing here knows about the DOM, three.js, input devices or which character is
 *   "the human on this device".
 */
import type { OutfitId } from './data/outfits';
import type { WeaponId } from './data/weapons';
import type { WorldId } from './data/worlds';

export type { OutfitId, WeaponId, WorldId };

/**
 * A point or vector on the ground plane, in metres. Same axes as three.js:
 * x is left/right on the map, z is up/down on the map. Height (y) is a render concern.
 */
export type Vec2 = { x: number; z: number };

/** Stable id of a character, unique within one game: 'p1', 'p2', … for players, 'npc1', … for NPCs. */
export type CharacterId = string;

/** Id of a pickup or projectile. Allocated from GameState.nextEntityId. */
export type EntityId = number;

/**
 * What one character wants to do during one tick. The ONLY way to drive a character:
 * the keyboard, the touch joystick, an NPC brain and (later) a network peer all produce an
 * Intent, and step() treats them the same way.
 */
export type Intent = {
  /**
   * Desired movement, as a world-space vector (x, z) with magnitude 0..1, where 1 is full
   * speed. Input converts camera-relative stick directions into this world-space vector
   * before it reaches the sim. step() clamps longer vectors to 1 and treats NaN as 0.
   */
  moveX: number;
  moveZ: number;
  /** True while attack is held. The equipped weapon's cooldown limits how often it fires. */
  attack: boolean;
  /** Teleport target for this tick, or null. Ignored unless the character hasTeleport. */
  teleportTo: Vec2 | null;
};

/** Axis-aligned playable rectangle. Characters are kept inside it. */
export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };

/**
 * What a round obstacle looks like. Render only: collision uses the shape, never the look.
 * 'tree' is a broadleaf tree, 'pine' a conifer, 'bush' a low shrub (nature); 'coral'
 * (underwater); 'post' (city).
 */
export type CircleLook = 'tree' | 'pine' | 'bush' | 'coral' | 'post';

/** What a box obstacle looks like: 'rock' (nature), 'wreck' (underwater), 'building' (city). */
export type BoxLook = 'rock' | 'wreck' | 'building';

export type ObstacleLook = CircleLook | BoxLook;

/** A round obstacle (tree trunk, coral, post). Blocks movement within `radius`. */
export type CircleObstacle = {
  kind: 'circle';
  x: number;
  z: number;
  /** Collision radius (for a tree: the trunk). The renderer may draw a wider crown above it. */
  radius: number;
  /** Visual height in metres. Not used by collision. */
  height: number;
  look: CircleLook;
};

/** An axis-aligned box obstacle (rock, wreck, building). */
export type BoxObstacle = {
  kind: 'box';
  /** Centre. */
  x: number;
  z: number;
  /** Half of the size along x. */
  halfWidth: number;
  /** Half of the size along z. */
  halfDepth: number;
  /** Visual height in metres. Not used by collision. */
  height: number;
  look: BoxLook;
};

export type Obstacle = CircleObstacle | BoxObstacle;

/** The static map of one game. Generated from the seed by createGame() and never changed after. */
export type World = {
  id: WorldId;
  bounds: Bounds;
  obstacles: Obstacle[];
  /**
   * Centres of open clearings, free of obstacles. Characters (re)appear near one of these
   * when it is far enough from everyone. The first one is the centre, where players start.
   */
  spawnPoints: Vec2[];
};

/**
 * Who the character is, for badges and the HUD only. No rule may branch on it: a 'player'
 * and an 'npc' given the same Intent do exactly the same thing.
 */
export type CharacterKind = 'player' | 'npc';

/**
 * Memory of the AI brain that drives this character whenever step() gets no Intent for it.
 * Every character has one, so a human who drops out can be taken over by the AI.
 */
export type BrainMemory = {
  /** Where the brain is currently walking to, or null if it has not chosen yet. */
  target: Vec2 | null;
  /** Tick at which the brain picks a new target even if it has not arrived. */
  nextThinkTick: number;
};

export type Character = {
  id: CharacterId;
  kind: CharacterKind;
  /** Display name. A player's own name, or an NPC name from src/sim/data/npcNames.ts. */
  name: string;
  outfitId: OutfitId;
  position: Vec2;
  /** Yaw in radians. Forward is (sin(facing), cos(facing)) in (x, z); 0 faces +z. */
  facing: number;
  /** 0..MAX_HP. At 0 the character is knocked out. */
  hp: number;
  /** Lives left. When it reaches 0 that character's game is over. */
  lives: number;
  coins: number;
  /** How many characters this one has knocked out. */
  knockouts: number;
  /** Equipped weapon. Always also present in `inventory`. */
  weaponId: WeaponId;
  /** Weapons this character owns. */
  inventory: WeaponId[];
  /** Ticks until the equipped weapon can attack again. 0 = ready. */
  cooldownTicks: number;
  /** False while knocked out and waiting to respawn. Dead characters ignore their Intent. */
  alive: boolean;
  /** While !alive: ticks until respawn. 0 while alive. */
  respawnTicks: number;
  /** Has picked up the teleport item, so Intent.teleportTo works. */
  hasTeleport: boolean;
  brain: BrainMemory;
};

export type CoinPickup = { id: EntityId; kind: 'coin'; position: Vec2; amount: number };
export type WeaponPickup = { id: EntityId; kind: 'weapon'; position: Vec2; weaponId: WeaponId };
export type TeleportPickup = { id: EntityId; kind: 'teleport'; position: Vec2 };

/** Something lying on the ground that a character collects by walking over it. */
export type Pickup = CoinPickup | WeaponPickup | TeleportPickup;

/** A shot in flight (arrow, bullet, rocket). Moves in a straight line each tick. */
export type Projectile = {
  id: EntityId;
  ownerId: CharacterId;
  weaponId: WeaponId;
  position: Vec2;
  /** Metres per second. */
  velocity: Vec2;
  /** Ticks until it disappears if it hits nothing. */
  ticksLeft: number;
};

/**
 * The whole game, as one plain JSON-serializable object. step() advances it one tick.
 * Two GameStates that serialize to the same string behave identically forever after,
 * given the same intents.
 */
export type GameState = {
  /** SCHEMA_VERSION when the state was made; deserialize() rejects other versions. */
  schemaVersion: number;
  /** Ticks since the game started. The sim's only clock. */
  tick: number;
  /** Seeded RNG state. Advance it only through the functions in src/sim/rng.ts. */
  rng: number;
  /** Next free EntityId for pickups and projectiles. */
  nextEntityId: EntityId;
  world: World;
  /** All characters, players and NPCs, in a stable order. Order matters for determinism. */
  characters: Character[];
  pickups: Pickup[];
  projectiles: Projectile[];
};

/** One player joining a new game. */
export type PlayerSetup = {
  name: string;
  outfitId: OutfitId;
};

export type GameConfig = {
  /** Any integer. The same seed (and the same intents) gives the same game. */
  seed: number;
  worldId: WorldId;
  /** Human players. They get ids 'p1', 'p2', … in this order. */
  players: PlayerSetup[];
  /** Computer characters to add. They get ids 'npc1', 'npc2', … */
  npcCount: number;
};

/**
 * Things that happened during one tick, for render, sound and UI to react to.
 * Events are output only: the sim never reads them back, and dropping them changes nothing.
 */
export type GameEvent =
  /** A character swung or fired its weapon. */
  | { type: 'attack'; characterId: CharacterId; weaponId: WeaponId }
  /** An attack landed. */
  | { type: 'hit'; attackerId: CharacterId; targetId: CharacterId; damage: number }
  /** A character reached 0 hp ("poof"). attackerId is null if nobody gets the credit. */
  | { type: 'knockout'; attackerId: CharacterId | null; targetId: CharacterId }
  /** A character gained coins (picked up or earned from a knock-out). */
  | { type: 'coin'; characterId: CharacterId; amount: number }
  /** A character collected a pickup. */
  | { type: 'pickup'; characterId: CharacterId; pickup: Pickup }
  | { type: 'teleport'; characterId: CharacterId; from: Vec2; to: Vec2 }
  | { type: 'respawn'; characterId: CharacterId }
  /** A character lost its last life. For a human on this device, the UI goes to game over. */
  | { type: 'gameOver'; characterId: CharacterId };

export type GameEventType = GameEvent['type'];
