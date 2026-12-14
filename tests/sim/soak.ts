/**
 * Shared driver for the soak tests (soak.test.ts, soakIdle.test.ts) and for balance
 * measurements: plays long games with a seeded pseudo-random, bot, AI-driven or idle human,
 * checks every invariant after every tick, and keeps a log of what happened for the liveness
 * assertions.
 */
import {
  LIFE_PRICE,
  OUTFIT_IDS,
  START_LIVES,
  WEAPONS,
  WEAPON_IDS,
  createGame,
  idleIntent,
  step,
} from '../../src/sim';
import type {
  Character,
  GameEvent,
  GameEventType,
  GameState,
  Intent,
  IntentMap,
  ShopItem,
  Vec2,
  WeaponId,
  WorldId,
} from '../../src/sim';
import { random, randomInt, randomPick, randomRange, seedRng } from '../../src/sim/rng';
import { assertInvariants } from './invariants';

/** NPCs in a soak game: the count recommended for the 120 m forest. */
export const SOAK_NPCS = 6;

/**
 * How the human (p1) is driven: seeded random input (also buying, switching and teleporting
 * at random), a bot that fights and saves up to shop, the AI (no Intent sent), or standing still.
 */
export type Driver = 'random' | 'bot' | 'ai' | 'still';

export type SoakLog = {
  ticks: number;
  /** Tick of the first event of each type. */
  firstTick: Partial<Record<GameEventType, number>>;
  counts: Partial<Record<GameEventType, number>>;
  /** Ticks of every 'despawn' and 'spawn'. */
  despawns: number[];
  spawns: number[];
  /** Weapon in hand of every computer character that appeared during the game, with the tick. */
  spawnedWeapons: { tick: number; weaponId: WeaponId }[];
  /** p1's knock-outs, comebacks and game over, in order. */
  p1: { tick: number; type: GameEventType }[];
  /** p1's purchases, in order. */
  purchases: { tick: number; item: ShopItem; cost: number }[];
  /** Weapons p1 collected from the ground. */
  weaponPickups: number;
  /** Sum over ticks of living NPCs (divide by ticks for the average). */
  livingNpcSum: number;
  /** Fewest coins lying in the world at the end of any tick. */
  minCoins: number;
};

export function newSoakGame(seed: number, worldId: WorldId = 'nature'): GameState {
  return createGame({
    seed,
    worldId,
    players: [{ name: 'בודקת', outfitId: 'unicorn', ownedOutfits: ['unicorn'] }],
    npcCount: SOAK_NPCS,
  });
}

function p1Of(state: GameState): Character | undefined {
  return state.characters.find((c) => c.id === 'p1');
}

function anyShopItem(rng: { rng: number }): ShopItem {
  const r = random(rng);
  if (r < 0.3) return { kind: 'life' };
  if (r < 0.7) return { kind: 'weapon', weaponId: randomPick(rng, WEAPON_IDS) };
  return { kind: 'outfit', outfitId: randomPick(rng, OUTFIT_IDS) };
}

/**
 * A child mashing at random: walks in a random direction for a while, or swings away while
 * shuffling, or stands still; each for 0.5 to 4 s. Now and then she also taps the shop (any
 * item, affordable or not), switches to a random weapon (owned or not) or taps a random
 * point of the map (with or without the teleport). Same seed, same input, always.
 */
export function randomHuman(seed: number): (state: GameState) => IntentMap {
  const rng = { rng: seedRng(seed * 7919 + 1) };
  let mode: 'move' | 'swing' | 'idle' = 'idle';
  let until = 0;
  let yaw = 0;
  let speed = 0;
  return (state) => {
    if (state.tick >= until) {
      const r = random(rng);
      mode = r < 0.5 ? 'move' : r < 0.75 ? 'swing' : 'idle';
      until = state.tick + randomInt(rng, 15, 120);
      yaw = random(rng) * Math.PI * 2;
      speed = randomRange(rng, 0.3, 1);
    }
    let intent: Intent = idleIntent();
    if (mode === 'move') {
      intent = {
        ...intent,
        moveX: Math.sin(yaw) * speed,
        moveZ: Math.cos(yaw) * speed,
        attack: random(rng) < 0.05,
      };
    } else if (mode === 'swing') {
      intent = { ...intent, moveX: Math.sin(yaw) * 0.2, moveZ: Math.cos(yaw) * 0.2, attack: true };
    }
    const b = state.world.bounds;
    if (random(rng) < 0.01) intent.buy = anyShopItem(rng);
    if (random(rng) < 0.01) intent.equip = randomPick(rng, WEAPON_IDS);
    if (random(rng) < 0.005) {
      // Anywhere, also a little outside the map, as a sloppy tap on the corner map would be.
      intent.teleportTo = {
        x: randomRange(rng, b.minX - 2, b.maxX + 2),
        z: randomRange(rng, b.minZ - 2, b.maxZ + 2),
      };
    }
    return { p1: intent };
  };
}

/** What the bot saves up for, in order: a life when it has lost one, else the next weapon. */
function wish(c: Character): ShopItem | null {
  if (c.lives < START_LIVES) return { kind: 'life' };
  const next = WEAPON_IDS.find((id) => WEAPONS[id].price > 0 && !c.inventory.includes(id));
  return next === undefined ? null : { kind: 'weapon', weaponId: next };
}

function priceOf(item: ShopItem): number {
  switch (item.kind) {
    case 'life':
      return LIFE_PRICE;
    case 'weapon':
      return WEAPONS[item.weaponId].price;
    case 'outfit':
      return 0;
  }
}

function nearest<T extends { position: Vec2 }>(
  from: Vec2,
  items: readonly T[],
): { item: T; dist: number } | null {
  let best: { item: T; dist: number } | null = null;
  for (const item of items) {
    const dist = Math.hypot(item.position.x - from.x, item.position.z - from.z);
    if (best === null || dist < best.dist) best = { item, dist };
  }
  return best;
}

/**
 * A simple bot, about what a child who plays to win does: goes for the nearest opponent
 * within 12 m and attacks once it is in reach (straight at it: no aim error), else walks to
 * the nearest coin or useful pickup; saves its coins and buys a life when it lost one, else
 * the next weapon in the shop, as soon as it can pay.
 */
export function botHuman(): (state: GameState) => IntentMap {
  return (state) => {
    const me = p1Of(state);
    if (!me?.alive) return { p1: idleIntent() };
    const intent: Intent = idleIntent();
    const item = wish(me);
    if (item !== null && me.coins >= priceOf(item)) intent.buy = item;
    const foes = state.characters.filter((c) => c !== me && c.alive && c.protectedTicks === 0);
    const foe = nearest(me.position, foes);
    const attack = WEAPONS[me.weaponId].attack;
    const reach = attack.kind === 'melee' ? attack.range + 0.3 : attack.range * 0.7;
    let goal: Vec2 | null;
    if (foe !== null && foe.dist < 12) {
      const dx = foe.item.position.x - me.position.x;
      const dz = foe.item.position.z - me.position.z;
      if (foe.dist <= reach) {
        // Turn to face it (a nudge just above the dead zone), and attack.
        return {
          p1: { ...intent, moveX: (dx / foe.dist) * 0.1, moveZ: (dz / foe.dist) * 0.1, attack: true },
        };
      }
      goal = foe.item.position;
    } else {
      const useful = state.pickups.filter(
        (p) => p.kind === 'coin' || (p.kind === 'weapon' && !me.inventory.includes(p.weaponId)),
      );
      goal = nearest(me.position, useful)?.item.position ?? null;
    }
    if (goal !== null) {
      const dx = goal.x - me.position.x;
      const dz = goal.z - me.position.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.1) {
        intent.moveX = dx / len;
        intent.moveZ = dz / len;
      }
    }
    return { p1: intent };
  };
}

function intentsFor(driver: Driver, seed: number): (state: GameState) => IntentMap {
  switch (driver) {
    case 'random':
      return randomHuman(seed);
    case 'bot':
      return botHuman();
    case 'ai':
      return () => ({});
    case 'still':
      return () => ({ p1: idleIntent() });
  }
}

export type SoakOptions = {
  /** Check every invariant after every tick. */
  check: boolean;
  /** Stop after the first tick for which this is true. */
  until?: (state: GameState, log: SoakLog) => boolean;
  /** Called with every tick's intents (to replay the game later). */
  record?: (intents: IntentMap) => void;
};

/** Stop condition: p1 is out for good. */
export function p1Out(_state: GameState, log: SoakLog): boolean {
  return log.p1.some((e) => e.type === 'gameOver');
}

/**
 * Plays `ticks` ticks (or until a stop condition in `options`), checking every invariant
 * after every tick when `options.check` is set.
 */
export function soak(
  state: GameState,
  driver: Driver,
  seed: number,
  ticks: number,
  options: SoakOptions,
): SoakLog {
  const intents = intentsFor(driver, seed);
  const log: SoakLog = {
    ticks: 0,
    firstTick: {},
    counts: {},
    despawns: [],
    spawns: [],
    spawnedWeapons: [],
    p1: [],
    purchases: [],
    weaponPickups: 0,
    livingNpcSum: 0,
    minCoins: Infinity,
  };
  const world = JSON.stringify(state.world);
  for (let i = 0; i < ticks; i++) {
    const tick = state.tick;
    const now = intents(state);
    options.record?.(now);
    const events: GameEvent[] = step(state, now);
    if (options.check) assertInvariants(state);
    log.ticks += 1;
    for (const e of events) {
      log.firstTick[e.type] ??= tick;
      log.counts[e.type] = (log.counts[e.type] ?? 0) + 1;
      if (e.type === 'despawn') log.despawns.push(tick);
      if (e.type === 'spawn') {
        log.spawns.push(tick);
        const c = state.characters.find((x) => x.id === e.characterId);
        if (c !== undefined) log.spawnedWeapons.push({ tick, weaponId: c.weaponId });
      }
      if (e.type === 'purchase' && e.characterId === 'p1')
        log.purchases.push({ tick, item: e.item, cost: e.cost });
      if (e.type === 'pickup' && e.characterId === 'p1' && e.pickup.kind === 'weapon') log.weaponPickups += 1;
      const aboutP1 =
        (e.type === 'knockout' && e.targetId === 'p1') ||
        ((e.type === 'respawn' || e.type === 'gameOver') && e.characterId === 'p1');
      if (aboutP1) log.p1.push({ tick, type: e.type });
    }
    log.livingNpcSum += state.characters.filter((c) => c.kind === 'npc' && c.alive).length;
    log.minCoins = Math.min(log.minCoins, state.pickups.filter((p) => p.kind === 'coin').length);
    if (options.until?.(state, log) === true) break;
  }
  if (JSON.stringify(state.world) !== world) throw new Error('the world changed during the game');
  return log;
}
