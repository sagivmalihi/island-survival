/**
 * Shared driver for the soak tests (soak.test.ts, soakIdle.test.ts): plays long games with a
 * seeded pseudo-random, AI-driven or idle human, checks every invariant after every tick, and
 * keeps a log of what happened for the liveness assertions.
 */
import { createGame, idleIntent, step } from '../../src/sim';
import type { GameEvent, GameEventType, GameState, Intent, IntentMap } from '../../src/sim';
import { random, randomInt, randomRange, seedRng } from '../../src/sim/rng';
import { assertInvariants } from './invariants';

/** NPCs in a soak game: the count recommended for the 120 m forest. */
export const SOAK_NPCS = 6;

/** How the human (p1) is driven: seeded random input, the AI (no Intent sent), or standing still. */
export type Driver = 'random' | 'ai' | 'still';

export type SoakLog = {
  ticks: number;
  /** Tick of the first event of each type. */
  firstTick: Partial<Record<GameEventType, number>>;
  counts: Partial<Record<GameEventType, number>>;
  /** Ticks of every 'despawn' and 'spawn'. */
  despawns: number[];
  spawns: number[];
  /** p1's knock-outs, comebacks and game over, in order. */
  p1: { tick: number; type: GameEventType }[];
  /** Sum over ticks of living NPCs (divide by ticks for the average). */
  livingNpcSum: number;
  /** Fewest coins lying in the world at the end of any tick. */
  minCoins: number;
};

export function newSoakGame(seed: number): GameState {
  return createGame({
    seed,
    worldId: 'nature',
    players: [{ name: 'בודקת', outfitId: 'unicorn', ownedOutfits: ['unicorn'] }],
    npcCount: SOAK_NPCS,
  });
}

/**
 * A child mashing at random: walks in a random direction for a while, or swings away while
 * shuffling, or stands still; each for 0.5 to 4 s. Same seed, same input, always.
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
    return { p1: intent };
  };
}

function intentsFor(driver: Driver, seed: number): (state: GameState) => IntentMap {
  switch (driver) {
    case 'random':
      return randomHuman(seed);
    case 'ai':
      return () => ({});
    case 'still':
      return () => ({ p1: idleIntent() });
  }
}

/**
 * Plays `ticks` ticks (or until p1 is out for good, if `untilP1Out`), checking every
 * invariant after every tick when `check` is set.
 */
export function soak(
  state: GameState,
  driver: Driver,
  seed: number,
  ticks: number,
  options: { check: boolean; untilP1Out?: boolean },
): SoakLog {
  const intents = intentsFor(driver, seed);
  const log: SoakLog = {
    ticks: 0,
    firstTick: {},
    counts: {},
    despawns: [],
    spawns: [],
    p1: [],
    livingNpcSum: 0,
    minCoins: Infinity,
  };
  const world = JSON.stringify(state.world);
  for (let i = 0; i < ticks; i++) {
    const tick = state.tick;
    const events: GameEvent[] = step(state, intents(state));
    if (options.check) assertInvariants(state);
    log.ticks += 1;
    for (const e of events) {
      log.firstTick[e.type] ??= tick;
      log.counts[e.type] = (log.counts[e.type] ?? 0) + 1;
      if (e.type === 'despawn') log.despawns.push(tick);
      if (e.type === 'spawn') log.spawns.push(tick);
      const aboutP1 =
        (e.type === 'knockout' && e.targetId === 'p1') ||
        ((e.type === 'respawn' || e.type === 'gameOver') && e.characterId === 'p1');
      if (aboutP1) log.p1.push({ tick, type: e.type });
    }
    log.livingNpcSum += state.characters.filter((c) => c.kind === 'npc' && c.alive).length;
    log.minCoins = Math.min(log.minCoins, state.pickups.filter((p) => p.kind === 'coin').length);
    if (options.untilP1Out === true && log.p1.some((e) => e.type === 'gameOver')) break;
  }
  if (JSON.stringify(state.world) !== world) throw new Error('the world changed during the game');
  return log;
}
