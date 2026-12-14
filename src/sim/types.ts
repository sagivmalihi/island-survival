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
  /**
   * True while attack is held. The equipped weapon's cooldown limits how often it fires. A
   * projectile weapon's shot goes at an opponent roughly ahead (aim assist), else straight.
   */
  attack: boolean;
  /**
   * Teleport target for this tick, or null. Ignored unless the character hasTeleport and its
   * teleportCooldownTicks is 0. The point is kept inside the world and moved out of obstacles.
   */
  teleportTo: Vec2 | null;
  /**
   * Switch to this weapon this tick, or null to keep the one in hand. Ignored unless the
   * character owns it (it is in `inventory`). The switch never shortens a running cooldown.
   */
  equip: WeaponId | null;
  /**
   * Buy this this tick, or null. step() checks the price against `coins` and that it is not
   * owned already (a life: that lives are below START_LIVES), so a server owns purchases; an
   * outfit bought is worn at once. A refused purchase changes nothing and sends no event.
   */
  buy: ShopItem | null;
};

/**
 * Something the shop sells (the brief: buying back a life, weapons, outfits). Prices come
 * from the weapon and outfit tables; a life's price is a sim constant.
 */
export type ShopItem =
  { kind: 'life' } | { kind: 'weapon'; weaponId: WeaponId } | { kind: 'outfit'; outfitId: OutfitId };

/** Axis-aligned playable rectangle. Characters are kept inside it. */
export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };

/**
 * What a round obstacle looks like. Render only: collision uses the shape, never the look.
 * 'tree' is a broadleaf tree, 'pine' a conifer, 'bush' a low shrub (nature); 'coral',
 * 'seaweed' (underwater); 'post', 'barrel', 'lamp' (city).
 */
export type CircleLook = 'tree' | 'pine' | 'bush' | 'coral' | 'post' | 'seaweed' | 'barrel' | 'lamp';

/**
 * What a box obstacle looks like: 'rock' (nature), 'wreck' (underwater), 'building', 'car',
 * 'crate', 'ruinWall' (city).
 */
export type BoxLook = 'rock' | 'wreck' | 'building' | 'car' | 'crate' | 'ruinWall';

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
 * What the brain is doing: walking about (and fetching coins it sees), going after a foe,
 * or backing off from one.
 */
export type BrainMode = 'wander' | 'chase' | 'retreat';

/**
 * Memory of the AI brain that drives this character whenever step() gets no Intent for it.
 * Every character has one, so a human who drops out can be taken over by the AI.
 * Only the brain writes it (and step() resets it when the character respawns).
 */
export type BrainMemory = {
  /** Where the brain is currently walking to, or null if it has not chosen yet. */
  target: Vec2 | null;
  /** Tick at which the brain picks a new target even if it has not arrived. */
  nextThinkTick: number;
  mode: BrainMode;
  /** The character it is chasing or backing off from, or null. */
  foeId: CharacterId | null;
  /** 'chase': it only starts moving at this tick (reaction time). 'retreat': it stops then. */
  modeUntilTick: number;
  /** Earliest tick for its next swing (NPCs pause between swings). */
  nextSwingTick: number;
  /** Radians added to the true direction of its foe: NPCs approach and aim imperfectly. */
  aimError: number;
  /** Tick at which it next looks around for foes and coins. */
  nextLookTick: number;
};

export type Character = {
  id: CharacterId;
  kind: CharacterKind;
  /** Display name. A player's own name, or an NPC name from src/sim/data/npcNames.ts. */
  name: string;
  outfitId: OutfitId;
  /**
   * Outfits this character owns, in the order it got them. Always contains `outfitId`, no
   * duplicates. A player starts with the ones in its PlayerSetup; an NPC owns what it wears.
   */
  ownedOutfits: OutfitId[];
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
  /**
   * 0 while alive. While !alive: ticks until it comes back; with no lives left, ticks until
   * its poof is over and it is out for good (then it stays 0, and an NPC is cleared away).
   */
  respawnTicks: number;
  /** Has picked up the teleport item, so Intent.teleportTo works. */
  hasTeleport: boolean;
  /** Ticks until Intent.teleportTo works again. 0 = ready. Set to TELEPORT_COOLDOWN_TICKS by a jump. */
  teleportCooldownTicks: number;
  brain: BrainMemory;
  /**
   * Ticks of hit-stun left. While above 0 the character cannot move or attack and slides
   * along `knockback` (buying, switching weapons and teleporting still work).
   */
  stunTicks: number;
  /** Knock-back velocity in metres per second while stunned; {0, 0} otherwise. */
  knockback: Vec2;
  /**
   * Ticks of spawn protection left: nothing can hurt the character while above 0. Set when it
   * (re)appears; attacking ends it early. Render can show a shield or a blink.
   */
  protectedTicks: number;
};

export type CoinPickup = { id: EntityId; kind: 'coin'; position: Vec2; amount: number };
export type WeaponPickup = { id: EntityId; kind: 'weapon'; position: Vec2; weaponId: WeaponId };
export type TeleportPickup = { id: EntityId; kind: 'teleport'; position: Vec2 };

/** Something lying on the ground that a character collects by walking over it. */
export type Pickup = CoinPickup | WeaponPickup | TeleportPickup;

/**
 * A shot in flight (arrow, spark, bullet, rocket). Moves in a straight line each tick
 * (src/sim/projectiles.ts) until it hits a character, an obstacle or the edge, or has flown
 * its weapon's range.
 */
export type Projectile = {
  id: EntityId;
  /**
   * Who fired it. Never hit by its own shot. May have left the game since (a computer
   * character cleared away); a knock-out by such a shot gives nobody the credit.
   */
  ownerId: CharacterId;
  weaponId: WeaponId;
  position: Vec2;
  /** Metres per second; its length is the weapon's speed. */
  velocity: Vec2;
  /** Ticks of flight left (at least 1); the last one may be a partial step. */
  ticksLeft: number;
};

/**
 * What keeps the world full: the game never ends by itself, so computer characters who are
 * out for good are replaced, and coins are topped up (src/sim/population.ts, pickups.ts).
 */
export type Spawner = {
  /** How many computer characters the world keeps (GameConfig.npcCount). */
  npcTarget: number;
  /** Number of the next NPC id ('npc' + number). Ids are never reused. */
  nextNpcNumber: number;
  /** Ticks until the next replacement NPC appears; 0 when none is on the way. */
  npcTicks: number;
  /** How many coins the world keeps lying around (from the world table). */
  coinTarget: number;
  /** Ticks until the next coin appears; 0 when none is on the way. */
  coinTicks: number;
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
  /**
   * All characters, players and NPCs, in a stable order. Order matters for determinism.
   * New NPCs are appended (event 'spawn'); NPCs out for good are removed (event 'despawn').
   * Players are never removed.
   */
  characters: Character[];
  pickups: Pickup[];
  projectiles: Projectile[];
  spawner: Spawner;
};

/** One player joining a new game. */
export type PlayerSetup = {
  name: string;
  outfitId: OutfitId;
  /**
   * Outfits the player owns (bought ones survive a game over; the app keeps them). createGame
   * adds `outfitId` if it is missing and drops duplicates.
   */
  ownedOutfits: OutfitId[];
};

export type GameConfig = {
  /** Any integer. The same seed (and the same intents) gives the same game. */
  seed: number;
  worldId: WorldId;
  /** Human players. They get ids 'p1', 'p2', … in this order. */
  players: PlayerSetup[];
  /**
   * Computer characters to add. They get ids 'npc1', 'npc2', … The world keeps this many:
   * one that is out for good is replaced by a fresh one (higher number) after a while.
   */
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
  /** A knocked-out character with lives left came back (full hp, spawn protection). */
  | { type: 'respawn'; characterId: CharacterId }
  /** A character lost its last life. For a human on this device, the UI goes to game over. */
  | { type: 'gameOver'; characterId: CharacterId }
  /** A new character joined the game (a replacement NPC). It is now in state.characters. */
  | { type: 'spawn'; characterId: CharacterId }
  /** A character that was out for good was removed from state.characters. Drop its view. */
  | { type: 'despawn'; characterId: CharacterId }
  /**
   * A character got a weapon it did not own (it beat someone who had it, picked it up, or
   * bought it: then right after 'purchase'). `equipped` is true if it switched to it because
   * it is better (higher tier).
   */
  | { type: 'weaponGained'; characterId: CharacterId; weaponId: WeaponId; equipped: boolean }
  /** A character bought something in the shop and paid `cost` coins. */
  | { type: 'purchase'; characterId: CharacterId; item: ShopItem; cost: number }
  /** A character switched to another weapon it owns. */
  | { type: 'equip'; characterId: CharacterId; weaponId: WeaponId }
  /**
   * A splash weapon went off: everyone within `radius` of `position` may be hurt. Comes right
   * after the rocket's 'projectileHit', or alone if it burst at the end of its range.
   */
  | { type: 'explosion'; position: Vec2; radius: number; weaponId: WeaponId }
  /**
   * A projectile stopped at `position`: it hit character `targetId`, or (null) no one, e.g. an
   * obstacle or the edge of the world. A 'hit' follows unless spawn protection held. A shot
   * that flies its whole range without hitting anything just disappears, with no event.
   */
  | { type: 'projectileHit'; position: Vec2; weaponId: WeaponId; targetId: CharacterId | null };

export type GameEventType = GameEvent['type'];
