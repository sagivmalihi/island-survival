import {
  CHARACTER_RADIUS,
  MAX_HP,
  NPC_LIVES,
  SCHEMA_VERSION,
  SPAWN_PROTECTION_TICKS,
  START_LIVES,
} from './constants';
import { armNewcomer } from './arming';
import { isFree } from './collision';
import { NPC_NAMES } from './data/npcNames';
import { OUTFIT_IDS } from './data/outfits';
import { STARTING_WEAPON, WEAPONS } from './data/weapons';
import { WORLDS, worldDef } from './data/worlds';
import { yawTo } from './geometry';
import { scatterPickups } from './pickups';
import { random, randomPick, randomRange, seedRng } from './rng';
import type { RngHolder } from './rng';
import type {
  BrainMemory,
  Character,
  CharacterId,
  CharacterKind,
  GameConfig,
  GameState,
  OutfitId,
  Vec2,
  World,
} from './types';
import { generateWorld } from './world';

/** Players spawn on a ring of this radius around the centre (or at the centre if alone). */
const PLAYER_SPAWN_RING = 2.5;
/**
 * NPCs start at least this far from the centre, outside their notice radius (9 m), so a
 * child gets a calm first few seconds to find the controls.
 */
const NPC_MIN_SPAWN_DISTANCE = 15;
const SPAWN_ATTEMPTS = 60;

/** A brain with no plans yet: it wanders, and looks around on its first tick. */
export function newBrainMemory(): BrainMemory {
  return {
    target: null,
    nextThinkTick: 0,
    mode: 'wander',
    foeId: null,
    modeUntilTick: 0,
    nextSwingTick: 0,
    aimError: 0,
    nextLookTick: 0,
  };
}

/**
 * A fresh character with full hp, `lives` lives, no coins, the starting weapon, spawn
 * protection, and only the outfit it wears (createGame gives a player the rest it owns).
 */
export function newCharacter(
  id: CharacterId,
  kind: CharacterKind,
  name: string,
  outfitId: OutfitId,
  position: Vec2,
  facing: number,
  lives: number = START_LIVES,
): Character {
  return {
    id,
    kind,
    name,
    outfitId,
    ownedOutfits: [outfitId],
    position: { x: position.x, z: position.z },
    facing,
    hp: MAX_HP,
    lives,
    coins: 0,
    knockouts: 0,
    weaponId: STARTING_WEAPON,
    inventory: [STARTING_WEAPON],
    cooldownTicks: 0,
    alive: true,
    respawnTicks: 0,
    hasTeleport: false,
    teleportCooldownTicks: 0,
    brain: newBrainMemory(),
    stunTicks: 0,
    knockback: { x: 0, z: 0 },
    protectedTicks: SPAWN_PROTECTION_TICKS,
  };
}

function npcSpawnPoint(rng: RngHolder, world: World): Vec2 {
  const b = world.bounds;
  let fallback: Vec2 | null = null;
  for (let i = 0; i < SPAWN_ATTEMPTS; i++) {
    const p = {
      x: randomRange(rng, b.minX + 2, b.maxX - 2),
      z: randomRange(rng, b.minZ + 2, b.maxZ - 2),
    };
    if (!isFree(p, CHARACTER_RADIUS, world)) continue;
    if (Math.hypot(p.x, p.z) >= NPC_MIN_SPAWN_DISTANCE) return p;
    fallback ??= p;
  }
  return fallback ?? { x: 0, z: 0 };
}

/** Name of the NPC with this 0-based number: the name list, then the list again with "2", "3"... */
export function npcName(index: number): string {
  const base = NPC_NAMES[index % NPC_NAMES.length] ?? 'בוט';
  const round = Math.floor(index / NPC_NAMES.length);
  return round === 0 ? base : `${base} ${String(round + 1)}`;
}

/**
 * Turns each of the first `count` characters (the players) toward the nearest other
 * character, so the camera behind a player shows an opponent from the first frame.
 */
function faceNearestOther(characters: Character[], count: number): void {
  for (const self of characters.slice(0, count)) {
    let nearest: Character | null = null;
    let best = Infinity;
    for (const other of characters) {
      if (other === self) continue;
      const d = Math.hypot(other.position.x - self.position.x, other.position.z - self.position.z);
      if (d < best) {
        best = d;
        nearest = other;
      }
    }
    if (nearest !== null) self.facing = yawTo(self.position, nearest.position);
  }
}

function assertValidConfig(config: GameConfig): void {
  if (!Number.isInteger(config.npcCount) || config.npcCount < 0) {
    throw new Error(`createGame: npcCount must be a whole number >= 0, got ${String(config.npcCount)}`);
  }
  if (!(config.worldId in WORLDS)) {
    throw new Error(`createGame: unknown worldId ${config.worldId}`);
  }
  if (!(STARTING_WEAPON in WEAPONS)) {
    throw new Error('createGame: STARTING_WEAPON is missing from WEAPONS');
  }
}

/**
 * Builds the state of a new game: world from the seed, players around the centre, NPCs
 * scattered at free spots (mostly with swords), coins all over, a few weapons and the
 * teleport lying around. Same config in, same state out.
 *
 * Together with src/sim/population.ts this is the only place that looks at Character.kind:
 * it decides who is a player (START_LIVES) and who is a computer character (NPC_LIVES).
 */
export function createGame(config: GameConfig): GameState {
  assertValidConfig(config);
  const rng: RngHolder = { rng: seedRng(config.seed) };
  const world = generateWorld(rng, config.worldId);
  const characters: Character[] = [];

  const playerCount = config.players.length;
  config.players.forEach((setup, i) => {
    const angle = (i / Math.max(1, playerCount)) * Math.PI * 2;
    const ring = playerCount === 1 ? 0 : PLAYER_SPAWN_RING;
    const position = { x: Math.sin(angle) * ring, z: Math.cos(angle) * ring };
    const player = newCharacter(`p${String(i + 1)}`, 'player', setup.name, setup.outfitId, position, 0);
    for (const id of setup.ownedOutfits) {
      if (!player.ownedOutfits.includes(id)) player.ownedOutfits.push(id);
    }
    characters.push(player);
  });

  for (let i = 0; i < config.npcCount; i++) {
    const position = npcSpawnPoint(rng, world);
    const facing = random(rng) * Math.PI * 2;
    const outfitId = randomPick(rng, OUTFIT_IDS);
    const npc = newCharacter(`npc${String(i + 1)}`, 'npc', npcName(i), outfitId, position, facing, NPC_LIVES);
    // Mostly swords at the start of a game (src/sim/arming.ts).
    armNewcomer(rng, npc, 0);
    characters.push(npc);
  }

  faceNearestOther(characters, playerCount);

  const state: GameState = {
    schemaVersion: SCHEMA_VERSION,
    tick: 0,
    rng: rng.rng,
    nextEntityId: 1,
    world,
    characters,
    pickups: [],
    projectiles: [],
    spawner: {
      npcTarget: config.npcCount,
      nextNpcNumber: config.npcCount + 1,
      npcTicks: 0,
      coinTarget: worldDef(config.worldId).coinTarget,
      coinTicks: 0,
    },
  };
  scatterPickups(state);
  return state;
}
