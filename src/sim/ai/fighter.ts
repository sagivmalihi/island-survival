/**
 * The fighting brain: wander and fetch coins; when someone comes close (or aims a weapon that
 * shoots at it from further off), notice them, go for them and swing (or, with a weapon that
 * shoots, keep some distance and shoot); back off now and then, and run away when hurt.
 *
 * Everyone is an opponent, so NPCs fight each other too. It is tuned so that a child on a
 * touch screen wins her fights and the world does not empty itself: NPCs react late, walk a
 * little slower than a player at full stick, approach and aim imperfectly, and pause between
 * swings (a player can swing every 0.5 s; an NPC about every 1.25 s, and misses some) and
 * even more between shots (every 1.2 to 2.2 s; a bazooka every 2.5 to 4 s), turning only
 * roughly toward its foe, so aim assist catches about half its shots.
 * All of that tuning lives here, never as a check of Character.kind in the rules.
 *
 * It never buys, switches weapons (a better weapon is equipped when gained) or teleports.
 *
 * Contract (see ./index.ts): reads the state, writes only `self.brain` and the RNG.
 */
import { AIM_ASSIST_HALF_ANGLE, FACING_DEADZONE, TICK_RATE } from '../constants';
import { weaponDef } from '../data/weapons';
import type { ProjectileAttack } from '../data/weapons';
import { distance, yawDifference, yawTo } from '../geometry';
import { idleIntent } from '../intent';
import { random, randomInt, randomRange } from '../rng';
import type { BrainMemory, Character, GameState, Intent, Vec2 } from '../types';
import { wanderIntent } from './wander';

/** Looks around for foes and coins this often (5 times a second), not every tick. */
const LOOK_INTERVAL_TICKS = 6;
/** Notices a living character within this many metres. */
const NOTICE_RADIUS = 9;
/**
 * It also notices someone further off, up to this many metres (as far as it would chase),
 * who aims a weapon that shoots at it (it stands in that one's aim-assist cone): a sniper
 * draws a reply instead of picking it off unseen.
 */
const NOTICE_AIMED_RADIUS = 14;
/** Gives up the chase when its foe gets this far away (a player at full speed escapes). */
const GIVE_UP_RADIUS = 14;
/** When it notices someone it goes for them this often; otherwise it lets them be a while. */
const ENGAGE_CHANCE = 0.75;
const IGNORE_TICKS = 3 * TICK_RATE;
/** Reaction time: after noticing a foe it turns to look at them for 0.4 to 0.8 s first. */
const REACTION_MIN_TICKS = 12;
const REACTION_MAX_TICKS = 24;
/** Chasing speed as a share of full speed. A player at full stick (1.0) can always get away. */
const CHASE_SPEED = 0.8;
/** Distance between centres at which it stops closing in and swings (sword reach is 2.25). */
const ATTACK_DISTANCE = 1.5;
/** Pause between two of its swings: 0.9 to 1.6 s (the sword itself allows one every 0.5 s). */
const SWING_PAUSE_MIN_TICKS = 27;
const SWING_PAUSE_MAX_TICKS = 48;
/**
 * Aim error per swing, up to this many radians either way. The sword's half-arc is 1.05, so
 * about a quarter of its swings miss. Its approach is off by APPROACH_ERROR_SHARE of it.
 */
const AIM_ERROR_MAX = 1.4;
const APPROACH_ERROR_SHARE = 0.3;
/** After a swing it steps back for 0.5 to 1.2 s this often: fights get a rhythm. */
const BACK_OFF_CHANCE = 0.3;
const BACK_OFF_MIN_TICKS = 15;
const BACK_OFF_MAX_TICKS = 36;
/** With this much hp or less it may run away (each look, this chance) for 2 to 4 s. */
const LOW_HP = 35;
const FLEE_CHANCE_PER_LOOK = 0.08;
const FLEE_MIN_TICKS = 2 * TICK_RATE;
const FLEE_MAX_TICKS = 4 * TICK_RATE;
/** Speed when backing off or running away, as a share of full speed. */
const RETREAT_SPEED = 0.9;
/** Goes to pick up a coin it sees within this many metres (when not fighting). */
const COIN_NOTICE_RADIUS = 8;
/** Gives up walking to a coin after this long (someone else may have taken it). */
const COIN_FETCH_TICKS = 4 * TICK_RATE;
/** Stick push used to turn on the spot: just above the facing dead zone, barely moves. */
const TURN_NUDGE = FACING_DEADZONE * 1.6;

// With a weapon that shoots:
/** It backs off from a foe closer than this, in metres... */
const KEEP_MIN = 4;
/** ...and closes in to this share of its weapon's range, but no further than KEEP_MAX. */
const KEEP_SHARE = 0.6;
const KEEP_MAX = 9;
/** Backing off from a foe at this share of full speed: a child at full stick catches up. */
const KITE_SPEED = 0.6;
/** Pause between two of its shots: 1.2 to 2.2 s (a bow allows one every 0.7 s). */
const SHOT_PAUSE_MIN_TICKS = 36;
const SHOT_PAUSE_MAX_TICKS = 66;
/** With a splash weapon (the bazooka): 2.5 to 4 s, so it is no one-shot nightmare. */
const SPLASH_PAUSE_MIN_TICKS = 75;
const SPLASH_PAUSE_MAX_TICKS = 120;
/**
 * Its aim error for a shot, as a share of AIM_ERROR_MAX: up to 64 degrees either side (76
 * with a splash weapon). Aim assist catches 35, so a bit over half its shots (under half its
 * rockets) go straight at the foe and the rest go wide, before the foe even tries to dodge.
 */
const SHOT_AIM_SHARE = 0.8;
const SPLASH_AIM_SHARE = 0.95;

function findLiving(state: GameState, id: string | null): Character | null {
  if (id === null) return null;
  const c = state.characters.find((x) => x.id === id);
  return c?.alive === true ? c : null;
}

/** The nearest living character, other than itself, that can be hurt, within `radius`. */
function nearestFoe(state: GameState, self: Character, radius: number): Character | null {
  let best: Character | null = null;
  let bestDist = radius;
  for (const other of state.characters) {
    if (other === self || !other.alive || other.protectedTicks > 0) continue;
    const d = distance(self.position, other.position);
    if (d <= bestDist) {
      best = other;
      bestDist = d;
    }
  }
  return best;
}

/** The nearest living character within NOTICE_AIMED_RADIUS that aims a shooting weapon at `self`. */
function nearestAimingAt(state: GameState, self: Character): Character | null {
  let best: Character | null = null;
  let bestDist = NOTICE_AIMED_RADIUS;
  for (const other of state.characters) {
    if (other === self || !other.alive || other.protectedTicks > 0) continue;
    const attack = weaponDef(other.weaponId).attack;
    if (attack.kind !== 'projectile') continue;
    const d = distance(self.position, other.position);
    if (d > bestDist || d > attack.range) continue;
    if (Math.abs(yawDifference(yawTo(other.position, self.position), other.facing)) > AIM_ASSIST_HALF_ANGLE)
      continue;
    best = other;
    bestDist = d;
  }
  return best;
}

function nearestCoin(state: GameState, from: Vec2, radius: number): Vec2 | null {
  let best: Vec2 | null = null;
  let bestDist = radius;
  for (const p of state.pickups) {
    if (p.kind !== 'coin') continue;
    const d = distance(from, p.position);
    if (d <= bestDist) {
      best = p.position;
      bestDist = d;
    }
  }
  return best;
}

function walk(yaw: number, speed: number): Intent {
  return { ...idleIntent(), moveX: Math.sin(yaw) * speed, moveZ: Math.cos(yaw) * speed };
}

function toWander(b: BrainMemory): void {
  b.mode = 'wander';
  b.foeId = null;
  b.target = null;
}

function startChase(state: GameState, b: BrainMemory, foe: Character): void {
  b.mode = 'chase';
  b.foeId = foe.id;
  b.modeUntilTick = state.tick + randomInt(state, REACTION_MIN_TICKS, REACTION_MAX_TICKS + 1);
  b.nextSwingTick = Math.max(b.nextSwingTick, b.modeUntilTick);
  b.aimError = randomRange(state, -AIM_ERROR_MAX, AIM_ERROR_MAX);
}

function startRetreat(state: GameState, b: BrainMemory, minTicks: number, maxTicks: number): void {
  b.mode = 'retreat';
  b.modeUntilTick = state.tick + randomInt(state, minTicks, maxTicks + 1);
}

/** Looks around and changes plans. Runs every LOOK_INTERVAL_TICKS. */
function look(state: GameState, self: Character): void {
  const b = self.brain;
  b.nextLookTick = state.tick + LOOK_INTERVAL_TICKS;
  const foe = findLiving(state, b.foeId);

  switch (b.mode) {
    case 'wander': {
      const seen = nearestFoe(state, self, NOTICE_RADIUS) ?? nearestAimingAt(state, self);
      if (seen !== null) {
        if (random(state) < ENGAGE_CHANCE) {
          startChase(state, b, seen);
          return;
        }
        b.nextLookTick = state.tick + IGNORE_TICKS;
      }
      const coin = nearestCoin(state, self.position, COIN_NOTICE_RADIUS);
      if (coin !== null) {
        b.target = { x: coin.x, z: coin.z };
        b.nextThinkTick = state.tick + COIN_FETCH_TICKS;
      }
      return;
    }
    case 'chase':
      if (foe === null || foe.protectedTicks > 0 || distance(self.position, foe.position) > GIVE_UP_RADIUS) {
        toWander(b);
      } else if (self.hp <= LOW_HP && random(state) < FLEE_CHANCE_PER_LOOK) {
        startRetreat(state, b, FLEE_MIN_TICKS, FLEE_MAX_TICKS);
      }
      return;
    case 'retreat':
      if (state.tick < b.modeUntilTick) return;
      if (foe !== null && distance(self.position, foe.position) <= NOTICE_RADIUS) {
        // Back into the fight, without a second reaction delay.
        b.mode = 'chase';
        b.modeUntilTick = state.tick;
      } else {
        toWander(b);
      }
      return;
  }
}

/** Chasing with a weapon that shoots: keep a good distance, turn roughly at the foe, shoot. */
function shootAt(state: GameState, self: Character, foe: Character, attack: ProjectileAttack): Intent {
  const b = self.brain;
  const dist = distance(self.position, foe.position);
  const toFoe = yawTo(self.position, foe.position);
  const splash = attack.splashRadius > 0;
  if (dist <= attack.range && state.tick >= b.nextSwingTick && self.cooldownTicks === 0) {
    const aim = walk(toFoe + b.aimError * (splash ? SPLASH_AIM_SHARE : SHOT_AIM_SHARE), TURN_NUDGE);
    b.nextSwingTick =
      state.tick +
      (splash
        ? randomInt(state, SPLASH_PAUSE_MIN_TICKS, SPLASH_PAUSE_MAX_TICKS + 1)
        : randomInt(state, SHOT_PAUSE_MIN_TICKS, SHOT_PAUSE_MAX_TICKS + 1));
    b.aimError = randomRange(state, -AIM_ERROR_MAX, AIM_ERROR_MAX);
    return { ...aim, attack: true };
  }
  if (dist > Math.min(KEEP_MAX, attack.range * KEEP_SHARE)) {
    return walk(toFoe + b.aimError * APPROACH_ERROR_SHARE, CHASE_SPEED);
  }
  if (dist < KEEP_MIN) return walk(toFoe + Math.PI, KITE_SPEED);
  return walk(toFoe, TURN_NUDGE);
}

function chase(state: GameState, self: Character): Intent {
  const b = self.brain;
  const foe = findLiving(state, b.foeId);
  if (foe === null) {
    toWander(b);
    return wanderIntent(state, self);
  }
  const toFoe = yawTo(self.position, foe.position);
  // Still reacting: it turns to look at its foe and stands there.
  if (state.tick < b.modeUntilTick) return walk(toFoe, TURN_NUDGE);
  const attack = weaponDef(self.weaponId).attack;
  if (attack.kind === 'projectile') return shootAt(state, self, foe, attack);
  if (distance(self.position, foe.position) > ATTACK_DISTANCE) {
    return walk(toFoe + b.aimError * APPROACH_ERROR_SHARE, CHASE_SPEED);
  }
  const aim = walk(toFoe + b.aimError, TURN_NUDGE);
  if (state.tick < b.nextSwingTick || self.cooldownTicks > 0) return aim;
  b.nextSwingTick = state.tick + randomInt(state, SWING_PAUSE_MIN_TICKS, SWING_PAUSE_MAX_TICKS + 1);
  b.aimError = randomRange(state, -AIM_ERROR_MAX, AIM_ERROR_MAX);
  if (random(state) < BACK_OFF_CHANCE) startRetreat(state, b, BACK_OFF_MIN_TICKS, BACK_OFF_MAX_TICKS);
  return { ...aim, attack: true };
}

function retreat(state: GameState, self: Character): Intent {
  const foe = findLiving(state, self.brain.foeId);
  if (foe === null) {
    toWander(self.brain);
    return wanderIntent(state, self);
  }
  return walk(yawTo(foe.position, self.position), RETREAT_SPEED);
}

/**
 * Decides the fighting character's Intent for this tick. May update `self.brain` and draw
 * from the state's RNG; touches nothing else.
 */
export function fighterIntent(state: GameState, self: Character): Intent {
  if (!self.alive || self.stunTicks > 0) return idleIntent();
  if (state.tick >= self.brain.nextLookTick) look(state, self);
  switch (self.brain.mode) {
    case 'wander':
      return wanderIntent(state, self);
    case 'chase':
      return chase(state, self);
    case 'retreat':
      return retreat(state, self);
  }
}
