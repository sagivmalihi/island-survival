/**
 * The Phase 0 brain: walk to a random free spot, then pick another. No fighting yet.
 */
import { CHARACTER_RADIUS, TICK_RATE } from '../constants';
import { isFree } from '../collision';
import { idleIntent } from '../intent';
import { randomInt, randomRange } from '../rng';
import type { Character, GameState, Intent, Vec2 } from '../types';

/** Fraction of full speed an idle NPC walks at. */
const WANDER_SPEED = 0.55;
/** Close enough to the target to count as arrived, in metres. */
const ARRIVE_DISTANCE = 0.8;
/** Gives up on a target after this long (it may be stuck behind something). */
const MIN_THINK_TICKS = 3 * TICK_RATE;
const MAX_THINK_TICKS = 8 * TICK_RATE;
const TARGET_ATTEMPTS = 8;

function chooseTarget(state: GameState, self: Character): Vec2 | null {
  const b = state.world.bounds;
  const margin = 2;
  for (let i = 0; i < TARGET_ATTEMPTS; i++) {
    const candidate = {
      x: randomRange(state, b.minX + margin, b.maxX - margin),
      z: randomRange(state, b.minZ + margin, b.maxZ - margin),
    };
    if (isFree(candidate, CHARACTER_RADIUS, state.world)) return candidate;
  }
  // Nothing free found this time: stay put and try again next think.
  return self.brain.target;
}

/**
 * Decides the wandering character's Intent for this tick. May update `self.brain` and draw
 * from the state's RNG; touches nothing else.
 */
export function wanderIntent(state: GameState, self: Character): Intent {
  const brain = self.brain;
  const target = brain.target;
  const arrived =
    target !== null &&
    Math.hypot(target.x - self.position.x, target.z - self.position.z) < ARRIVE_DISTANCE;

  if (target === null || arrived || state.tick >= brain.nextThinkTick) {
    brain.target = chooseTarget(state, self);
    brain.nextThinkTick = state.tick + randomInt(state, MIN_THINK_TICKS, MAX_THINK_TICKS);
  }

  const goal = brain.target;
  if (goal === null) return idleIntent();
  const dx = goal.x - self.position.x;
  const dz = goal.z - self.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < ARRIVE_DISTANCE) return idleIntent();
  return {
    moveX: (dx / dist) * WANDER_SPEED,
    moveZ: (dz / dist) * WANDER_SPEED,
    attack: false,
    teleportTo: null,
  };
}
