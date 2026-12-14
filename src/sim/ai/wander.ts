/**
 * Wandering, the calm part of the brain (./fighter.ts): walk to a random free spot, or now
 * and then toward where someone else is (everyone can see the whole map), then pick another.
 * If the brain has set a target (a coin it saw), walk there first.
 */
import { CHARACTER_RADIUS, MOVE_SPEED, TICK_RATE } from '../constants';
import { isFree } from '../collision';
import { idleIntent } from '../intent';
import { random, randomInt, randomPick, randomRange } from '../rng';
import type { Character, GameState, Intent, Vec2 } from '../types';

/** Fraction of full speed an idle NPC walks at. */
const WANDER_SPEED = 0.55;
/** Close enough to the target to count as arrived, in metres. */
const ARRIVE_DISTANCE = 0.8;
/** Gives up on a target after this long (it may be stuck behind something). */
const MIN_THINK_TICKS = 3 * TICK_RATE;
const MAX_THINK_TICKS = 8 * TICK_RATE;
const TARGET_ATTEMPTS = 8;
/**
 * Share of new wander targets that are where some other living character stands right now.
 * Without it, characters in a 120 m forest seldom meet, and a child who stands still waits
 * minutes for anyone to come by.
 */
const ROAM_TO_SOMEONE_CHANCE = 0.35;
/** Walking toward someone, it keeps going this long past the time the walk should take. */
const ROAM_SPARE_TICKS = 2 * TICK_RATE;

type Plan = { target: Vec2 | null; ticks: number };

function choosePlan(state: GameState, self: Character): Plan {
  if (random(state) < ROAM_TO_SOMEONE_CHANCE) {
    const others = state.characters.filter((c) => c !== self && c.alive);
    if (others.length > 0) {
      const p = randomPick(state, others).position;
      const walkTicks =
        (Math.hypot(p.x - self.position.x, p.z - self.position.z) / (WANDER_SPEED * MOVE_SPEED)) * TICK_RATE;
      return { target: { x: p.x, z: p.z }, ticks: Math.ceil(walkTicks) + ROAM_SPARE_TICKS };
    }
  }
  return { target: chooseSpot(state, self), ticks: randomInt(state, MIN_THINK_TICKS, MAX_THINK_TICKS) };
}

function chooseSpot(state: GameState, self: Character): Vec2 | null {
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
    target !== null && Math.hypot(target.x - self.position.x, target.z - self.position.z) < ARRIVE_DISTANCE;

  if (target === null || arrived || state.tick >= brain.nextThinkTick) {
    const plan = choosePlan(state, self);
    brain.target = plan.target;
    brain.nextThinkTick = state.tick + plan.ticks;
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
