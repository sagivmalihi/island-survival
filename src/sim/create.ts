import { CHARACTER_RADIUS, MAX_HP, SCHEMA_VERSION, START_LIVES } from './constants';
import { isFree } from './collision';
import { NPC_NAMES } from './data/npcNames';
import { OUTFIT_IDS } from './data/outfits';
import { STARTING_WEAPON, WEAPONS } from './data/weapons';
import { WORLDS } from './data/worlds';
import { random, randomPick, randomRange, seedRng } from './rng';
import type { RngHolder } from './rng';
import type {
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
/** NPCs spawn at least this far from the centre, so the start is calm. */
const NPC_MIN_SPAWN_DISTANCE = 10;
const SPAWN_ATTEMPTS = 60;

/** A fresh character with full hp, 3 lives, no coins and the starting weapon. */
export function newCharacter(
  id: CharacterId,
  kind: CharacterKind,
  name: string,
  outfitId: OutfitId,
  position: Vec2,
  facing: number,
): Character {
  return {
    id,
    kind,
    name,
    outfitId,
    position: { x: position.x, z: position.z },
    facing,
    hp: MAX_HP,
    lives: START_LIVES,
    coins: 0,
    knockouts: 0,
    weaponId: STARTING_WEAPON,
    inventory: [STARTING_WEAPON],
    cooldownTicks: 0,
    alive: true,
    respawnTicks: 0,
    hasTeleport: false,
    brain: { target: null, nextThinkTick: 0 },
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

function npcName(index: number): string {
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
    if (nearest !== null) {
      self.facing = Math.atan2(nearest.position.x - self.position.x, nearest.position.z - self.position.z);
    }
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
 * scattered at free spots. Same config in, same state out.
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
    characters.push(newCharacter(`p${String(i + 1)}`, 'player', setup.name, setup.outfitId, position, 0));
  });

  for (let i = 0; i < config.npcCount; i++) {
    const position = npcSpawnPoint(rng, world);
    const facing = random(rng) * Math.PI * 2;
    const outfitId = randomPick(rng, OUTFIT_IDS);
    characters.push(newCharacter(`npc${String(i + 1)}`, 'npc', npcName(i), outfitId, position, facing));
  }

  faceNearestOther(characters, playerCount);

  return {
    schemaVersion: SCHEMA_VERSION,
    tick: 0,
    rng: rng.rng,
    nextEntityId: 1,
    world,
    characters,
    pickups: [],
    projectiles: [],
  };
}
