/**
 * Facts that must hold for every GameState between two ticks. The soak test calls
 * assertInvariants() after every tick of long random games; any test may call it too.
 * Each failure names the tick, the character or entity, the field and the value.
 *
 * The world (bounds, obstacles, spawn points) is static: step() never writes it, and it is
 * most of the state's bytes. Its own JSON checks run once per world object (cached), so a
 * check every tick stays cheap; the soak test separately asserts the world never changes.
 */
import {
  CHARACTER_RADIUS,
  COIN_TOP_UP_TICKS,
  HIT_STUN_TICKS,
  MAX_HP,
  NPC_REPLACE_TICKS,
  OUTFIT_IDS,
  RESPAWN_TICKS,
  SCHEMA_VERSION,
  SPAWN_PROTECTION_TICKS,
  STARTING_WEAPON,
  START_LIVES,
  TELEPORT_COOLDOWN_TICKS,
  TELEPORT_PICKUP_TARGET,
  TICK_DT,
  WEAPONS,
  WEAPON_IDS,
  WEAPON_PICKUP_TARGET,
} from '../../src/sim';
import type { Character, GameState, Obstacle, Projectile, Vec2, World } from '../../src/sim';
import { overlapsObstacle } from '../../src/sim/collision';

/** How far (in metres) a character may sink into an obstacle or the edge before it counts. */
const EPSILON = 1e-6;

function fail(state: GameState, what: string): never {
  throw new Error(`invariant broken at tick ${String(state.tick)}: ${what}`);
}

type Path = (string | number)[];

function showPath(root: string, path: Path): string {
  return root + path.map((k) => (typeof k === 'number' ? `[${String(k)}]` : `.${k}`)).join('');
}

/**
 * Why the first value under `value` cannot go through JSON unchanged, with `path` left
 * pointing at it, or null if every value is fine: finite numbers (never -0, which JSON turns
 * into 0), strings, booleans, null, arrays and plain objects. Keys are tracked in a stack, so
 * the path text is only built when something is wrong.
 */
function badJsonValue(value: unknown, path: Path): string | null {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return `= ${String(value)} is not a finite number`;
    if (Object.is(value, -0)) return 'is -0 (JSON would turn it into 0)';
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      path.push(i);
      const bad = badJsonValue(value[i], path);
      if (bad !== null) return bad;
      path.pop();
    }
    return null;
  }
  if (typeof value === 'object') {
    const proto: unknown = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return 'is not a plain object';
    for (const key in value) {
      path.push(key);
      const bad = badJsonValue((value as Record<string, unknown>)[key], path);
      if (bad !== null) return bad;
      path.pop();
    }
    return null;
  }
  return `has a ${typeof value}, which JSON cannot carry`;
}

function checkJsonValues(state: GameState, value: unknown, root: string): void {
  const path: Path = [];
  const bad = badJsonValue(value, path);
  if (bad !== null) fail(state, `${showPath(root, path)} ${bad}`);
}

/** True if `a` and `b` are equal (Object.is on leaves); `path` is left at the first difference. */
function sameJson(a: unknown, b: unknown, path: Path): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      path.push(i);
      if (!sameJson(a[i], b[i], path)) return false;
      path.pop();
    }
    return true;
  }
  if (Array.isArray(b)) return false;
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  let keys = 0;
  for (const key in ra) {
    keys += 1;
    path.push(key);
    if (!Object.hasOwn(rb, key) || !sameJson(ra[key], rb[key], path)) return false;
    path.pop();
  }
  for (const key in rb) {
    keys -= 1;
    if (!Object.hasOwn(ra, key)) {
      path.push(key);
      return false;
    }
  }
  return keys === 0;
}

/** First path where `a` and `b` differ, or null. */
function firstDifference(a: unknown, b: unknown, root: string): string | null {
  const path: Path = [];
  return sameJson(a, b, path) ? null : showPath(root, path);
}

function isNonNegativeInteger(n: number): boolean {
  return Number.isInteger(n) && n >= 0;
}

function checkInBounds(state: GameState, world: World, p: Vec2, radius: number, who: string): void {
  const b = world.bounds;
  if (
    p.x - radius < b.minX - EPSILON ||
    p.x + radius > b.maxX + EPSILON ||
    p.z - radius < b.minZ - EPSILON ||
    p.z + radius > b.maxZ + EPSILON
  ) {
    fail(state, `${who} at (${String(p.x)}, ${String(p.z)}) is outside the world bounds`);
  }
}

/** Obstacles bucketed by grid cell, per obstacle list, so the per-tick checks stay cheap. */
const GRID_CELL = 4;
type ObstacleGrid = { count: number; cells: Map<string, number[]> };
const grids = new WeakMap<readonly Obstacle[], ObstacleGrid>();

function cellKey(i: number, j: number): string {
  return `${String(i)},${String(j)}`;
}

/** Indices of the obstacles that could touch a circle of radius <= 1 at `p`. */
function obstaclesNear(obstacles: readonly Obstacle[], p: Vec2): readonly number[] {
  let grid = grids.get(obstacles);
  if (grid?.count !== obstacles.length) {
    grid = { count: obstacles.length, cells: new Map() };
    obstacles.forEach((o, index) => {
      const r = (o.kind === 'circle' ? o.radius : Math.hypot(o.halfWidth, o.halfDepth)) + 1;
      for (let i = Math.floor((o.x - r) / GRID_CELL); i <= Math.floor((o.x + r) / GRID_CELL); i++) {
        for (let j = Math.floor((o.z - r) / GRID_CELL); j <= Math.floor((o.z + r) / GRID_CELL); j++) {
          const key = cellKey(i, j);
          const list = grid?.cells.get(key) ?? [];
          list.push(index);
          grid?.cells.set(key, list);
        }
      }
    });
    grids.set(obstacles, grid);
  }
  return grid.cells.get(cellKey(Math.floor(p.x / GRID_CELL), Math.floor(p.z / GRID_CELL))) ?? [];
}

function checkNotInObstacle(state: GameState, p: Vec2, radius: number, who: string): void {
  const obstacles = state.world.obstacles;
  for (const i of obstaclesNear(obstacles, p)) {
    const o = obstacles[i];
    if (o !== undefined && overlapsObstacle(p, radius - EPSILON, o)) {
      fail(
        state,
        `${who} at (${String(p.x)}, ${String(p.z)}) is inside obstacle ${String(i)} (${o.kind} at ${String(o.x)}, ${String(o.z)})`,
      );
    }
  }
}

/** Worlds whose JSON was already checked. */
const checkedWorlds = new WeakSet<World>();

function checkWorld(state: GameState): void {
  if (checkedWorlds.has(state.world)) return;
  checkJsonValues(state, state.world, 'state.world');
  const diff = firstDifference(JSON.parse(JSON.stringify(state.world)), state.world, 'state.world');
  if (diff !== null) fail(state, `the world changes in a JSON round trip at ${diff}`);
  for (const p of state.world.spawnPoints) {
    checkInBounds(state, state.world, p, CHARACTER_RADIUS, `spawn point (${String(p.x)}, ${String(p.z)})`);
    checkNotInObstacle(state, p, CHARACTER_RADIUS, `spawn point (${String(p.x)}, ${String(p.z)})`);
  }
  checkedWorlds.add(state.world);
}

const MAX_COOLDOWN = Math.max(...WEAPON_IDS.map((id) => WEAPONS[id].cooldownTicks));

function checkCharacter(state: GameState, c: Character): void {
  const who = `character ${c.id}`;
  const bad = (field: string, value: unknown, expected: string): never =>
    fail(state, `${who} ${field} = ${JSON.stringify(value)}, expected ${expected}`);

  checkInBounds(state, state.world, c.position, CHARACTER_RADIUS, who);
  checkNotInObstacle(state, c.position, CHARACTER_RADIUS, who);

  if (c.hp < 0 || c.hp > MAX_HP) bad('hp', c.hp, `0..${String(MAX_HP)}`);
  if (!isNonNegativeInteger(c.lives) || c.lives > START_LIVES)
    bad('lives', c.lives, `0..${String(START_LIVES)}`);
  if (!isNonNegativeInteger(c.coins)) bad('coins', c.coins, 'a whole number >= 0');
  if (!isNonNegativeInteger(c.knockouts)) bad('knockouts', c.knockouts, 'a whole number >= 0');

  if (!c.inventory.includes(c.weaponId))
    bad('weaponId', c.weaponId, `one of its inventory ${JSON.stringify(c.inventory)}`);
  if (new Set(c.inventory).size !== c.inventory.length) bad('inventory', c.inventory, 'no duplicates');
  for (const id of c.inventory) {
    if (!WEAPON_IDS.includes(id))
      bad('inventory', c.inventory, `only known weapons (${WEAPON_IDS.join(', ')})`);
  }

  if (!c.ownedOutfits.includes(c.outfitId))
    bad('outfitId', c.outfitId, `one of its ownedOutfits ${JSON.stringify(c.ownedOutfits)}`);
  if (new Set(c.ownedOutfits).size !== c.ownedOutfits.length)
    bad('ownedOutfits', c.ownedOutfits, 'no duplicates');
  for (const id of c.ownedOutfits) {
    if (!OUTFIT_IDS.includes(id))
      bad('ownedOutfits', c.ownedOutfits, `only known outfits (${OUTFIT_IDS.join(', ')})`);
  }
  if (!isNonNegativeInteger(c.teleportCooldownTicks) || c.teleportCooldownTicks > TELEPORT_COOLDOWN_TICKS)
    bad('teleportCooldownTicks', c.teleportCooldownTicks, `0..${String(TELEPORT_COOLDOWN_TICKS)}`);
  // The cooldown starts only with a jump, and the item is never lost during a game.
  if (!c.hasTeleport && c.teleportCooldownTicks !== 0)
    bad('teleportCooldownTicks', c.teleportCooldownTicks, '0 without the teleport');
  for (const id of c.inventory) {
    if (!Number.isInteger(WEAPONS[id].tier)) bad('inventory', c.inventory, 'weapons with a known tier');
  }
  if (!c.inventory.includes(STARTING_WEAPON))
    bad('inventory', c.inventory, `to hold the ${STARTING_WEAPON} (nobody loses it)`);

  if (!isNonNegativeInteger(c.cooldownTicks) || c.cooldownTicks > MAX_COOLDOWN) {
    bad('cooldownTicks', c.cooldownTicks, `0..${String(MAX_COOLDOWN)}`);
  }
  if (!isNonNegativeInteger(c.stunTicks) || c.stunTicks > HIT_STUN_TICKS) {
    bad('stunTicks', c.stunTicks, `0..${String(HIT_STUN_TICKS)}`);
  }
  if (!isNonNegativeInteger(c.protectedTicks) || c.protectedTicks > SPAWN_PROTECTION_TICKS) {
    bad('protectedTicks', c.protectedTicks, `0..${String(SPAWN_PROTECTION_TICKS)}`);
  }
  if (c.stunTicks === 0 && (c.knockback.x !== 0 || c.knockback.z !== 0)) {
    bad('knockback', c.knockback, '{0, 0} when not stunned');
  }
  if (!isNonNegativeInteger(c.respawnTicks) || c.respawnTicks > RESPAWN_TICKS) {
    bad('respawnTicks', c.respawnTicks, `0..${String(RESPAWN_TICKS)}`);
  }

  if (c.alive) {
    if (c.hp <= 0) bad('hp', c.hp, '> 0 while alive');
    if (c.lives < 1) bad('lives', c.lives, '>= 1 while alive');
    if (c.respawnTicks !== 0) bad('respawnTicks', c.respawnTicks, '0 while alive');
  } else {
    if (c.hp !== 0) bad('hp', c.hp, '0 while knocked out');
    if (c.lives > 0 && c.respawnTicks < 1)
      bad('respawnTicks', c.respawnTicks, '>= 1 while waiting to come back');
    if (c.stunTicks !== 0) bad('stunTicks', c.stunTicks, '0 while knocked out');
    if (c.protectedTicks !== 0) bad('protectedTicks', c.protectedTicks, '0 while knocked out');
  }
}

/** Longest flight of any shot, in ticks. */
const MAX_FLIGHT_TICKS = Math.max(
  ...WEAPON_IDS.map((id) => {
    const a = WEAPONS[id].attack;
    return a.kind === 'projectile' ? Math.ceil(a.range / (a.speed * TICK_DT)) : 0;
  }),
);

/** A character id that ever existed in this game: one in the list, or an NPC number handed out. */
function everExisted(state: GameState, id: string): boolean {
  if (state.characters.some((c) => c.id === id)) return true;
  const npc = /^npc(\d+)$/.exec(id);
  // Players are never removed from the list; NPCs are, once out for good.
  return npc !== null && Number(npc[1]) >= 1 && Number(npc[1]) < state.spawner.nextNpcNumber;
}

function checkProjectile(state: GameState, p: Projectile): void {
  const who = `projectile ${String(p.id)} (${p.weaponId})`;
  if (!WEAPON_IDS.includes(p.weaponId)) fail(state, `${who} has an unknown weapon`);
  const attack = WEAPONS[p.weaponId].attack;
  if (attack.kind !== 'projectile') fail(state, `${who} is from a ${attack.kind} weapon`);
  checkInBounds(state, state.world, p.position, 0, who);
  // Between ticks a shot is never inside an obstacle: it stops at the surface and is removed.
  const obstacles = state.world.obstacles;
  for (const i of obstaclesNear(obstacles, p.position)) {
    const o = obstacles[i];
    if (o === undefined) continue;
    const dx = Math.abs(p.position.x - o.x);
    const dz = Math.abs(p.position.z - o.z);
    const inside =
      o.kind === 'circle'
        ? Math.hypot(dx, dz) < o.radius - EPSILON
        : dx < o.halfWidth - EPSILON && dz < o.halfDepth - EPSILON;
    if (inside) {
      fail(
        state,
        `${who} at (${String(p.position.x)}, ${String(p.position.z)}) is inside obstacle ${String(i)}`,
      );
    }
  }
  const speed = Math.hypot(p.velocity.x, p.velocity.z);
  if (Math.abs(speed - attack.speed) > 1e-6)
    fail(state, `${who} flies at ${String(speed)} m/s, its weapon at ${String(attack.speed)}`);
  if (!Number.isInteger(p.ticksLeft) || p.ticksLeft < 1 || p.ticksLeft > MAX_FLIGHT_TICKS)
    fail(state, `${who} ticksLeft = ${String(p.ticksLeft)}, expected 1..${String(MAX_FLIGHT_TICKS)}`);
  if (!everExisted(state, p.ownerId)) fail(state, `${who} owner ${p.ownerId} never existed`);
}

/** Throws a precise error if any fact about the state is false. */
export function assertInvariants(state: GameState): void {
  if (state.schemaVersion !== SCHEMA_VERSION) fail(state, `schemaVersion ${String(state.schemaVersion)}`);
  if (!isNonNegativeInteger(state.tick)) fail(state, `tick = ${String(state.tick)}`);
  if (!Number.isInteger(state.rng) || state.rng < 0 || state.rng >= 2 ** 32)
    fail(state, `rng = ${String(state.rng)}`);

  checkWorld(state);
  // The world is checked once (above); everything else is checked on every call.
  const dynamic = { ...state, world: null };
  checkJsonValues(state, dynamic, 'state');

  const ids = new Set<string>();
  for (const c of state.characters) {
    if (ids.has(c.id)) fail(state, `two characters have id ${c.id}`);
    ids.add(c.id);
    checkCharacter(state, c);
  }

  const entityIds = new Set<number>();
  for (const e of [...state.pickups, ...state.projectiles]) {
    if (entityIds.has(e.id)) fail(state, `two entities have id ${String(e.id)}`);
    if (!isNonNegativeInteger(e.id) || e.id >= state.nextEntityId) {
      fail(state, `entity id ${String(e.id)} is not below nextEntityId ${String(state.nextEntityId)}`);
    }
    entityIds.add(e.id);
  }
  for (const p of state.pickups) {
    const who = `pickup ${String(p.id)} (${p.kind})`;
    checkInBounds(state, state.world, p.position, 0, who);
    // A pickup lies where a character can stand, so it can always be collected.
    checkNotInObstacle(state, p.position, CHARACTER_RADIUS, who);
    if (p.kind === 'coin' && (!Number.isInteger(p.amount) || p.amount < 1))
      fail(state, `${who} amount ${String(p.amount)}`);
    if (p.kind === 'weapon' && (!WEAPON_IDS.includes(p.weaponId) || p.weaponId === STARTING_WEAPON))
      fail(state, `${who} lies there with ${JSON.stringify(p.weaponId)}`);
  }
  const weaponsLying = state.pickups.filter((p) => p.kind === 'weapon').length;
  if (weaponsLying > WEAPON_PICKUP_TARGET)
    fail(state, `${String(weaponsLying)} weapons lying around, target ${String(WEAPON_PICKUP_TARGET)}`);
  const teleportsLying = state.pickups.filter((p) => p.kind === 'teleport').length;
  if (teleportsLying > TELEPORT_PICKUP_TARGET)
    fail(state, `${String(teleportsLying)} teleports lying around, target ${String(TELEPORT_PICKUP_TARGET)}`);
  for (const p of state.projectiles) checkProjectile(state, p);

  const s = state.spawner;
  const players = state.characters.filter((c) => c.kind === 'player').length;
  const npcs = state.characters.filter((c) => c.kind === 'npc');
  const living = state.characters.filter((c) => c.alive).length;
  if (living > players + s.npcTarget) {
    fail(
      state,
      `${String(living)} living characters, more than ${String(players)} players + ${String(s.npcTarget)} NPCs`,
    );
  }
  if (npcs.length > s.npcTarget)
    fail(state, `${String(npcs.length)} NPCs in the list, target ${String(s.npcTarget)}`);
  for (const c of npcs) {
    const n = Number(c.id.replace(/^npc/, ''));
    if (!Number.isInteger(n) || n < 1 || n >= s.nextNpcNumber) {
      fail(state, `NPC id ${c.id} is not below nextNpcNumber ${String(s.nextNpcNumber)}`);
    }
  }
  if (!isNonNegativeInteger(s.npcTicks) || s.npcTicks > NPC_REPLACE_TICKS)
    fail(state, `spawner.npcTicks = ${String(s.npcTicks)}`);
  if (!isNonNegativeInteger(s.coinTicks) || s.coinTicks > COIN_TOP_UP_TICKS)
    fail(state, `spawner.coinTicks = ${String(s.coinTicks)}`);
  const coins = state.pickups.filter((p) => p.kind === 'coin').length;
  if (coins > s.coinTarget)
    fail(state, `${String(coins)} coins lying around, target ${String(s.coinTarget)}`);

  // Everything but the (already checked) world survives a JSON round trip unchanged.
  const diff = firstDifference(JSON.parse(JSON.stringify(dynamic)), dynamic, 'state');
  if (diff !== null) fail(state, `the state changes in a JSON round trip at ${diff}`);
}
