/**
 * Fighting: swings, hits, hit-stun with knock-back, knock-outs.
 *
 * Attacks are simultaneous: first every character that swings this tick is found, then every
 * swing picks its targets (from positions after this tick's movement), then all hits apply.
 * So two characters who swing at each other in the same tick both land, whatever their order
 * in state.characters. Only the credit for a knock-out depends on order: if two hits in one
 * tick both take a target's last hp, the first attacker in character order gets it.
 *
 * Nothing here looks at Character.kind: a player and an NPC fight by the same rules.
 */
import {
  CHARACTER_RADIUS,
  HIT_STUN_TICKS,
  KNOCKBACK_DISTANCE,
  KNOCKOUT_COINS,
  RESPAWN_TICKS,
  TICK_DT,
} from './constants';
import { resolveAgainstWorld } from './collision';
import { weaponDef } from './data/weapons';
import type { MeleeAttack } from './data/weapons';
import { distance, noNegativeZero, yawDifference, yawTo } from './geometry';
import { gainWeapon } from './inventory';
import type { Character, GameEvent, GameState, Intent } from './types';

/** Knock-back speed that covers KNOCKBACK_DISTANCE over the hit-stun, in metres per second. */
const KNOCKBACK_SPEED = KNOCKBACK_DISTANCE / (HIT_STUN_TICKS * TICK_DT);

type Hit = { attacker: Character; target: Character; damage: number };

/** True if `target` can be hurt and is inside the reach and arc of `attacker`'s melee swing. */
function inMeleeReach(attacker: Character, target: Character, attack: MeleeAttack): boolean {
  if (target === attacker || !target.alive || target.protectedTicks > 0) return false;
  const dist = distance(attacker.position, target.position);
  if (dist > attack.range + CHARACTER_RADIUS) return false;
  // Standing right on top of each other: no direction to judge by, so it counts.
  if (dist === 0) return true;
  const off = yawDifference(yawTo(attacker.position, target.position), attacker.facing);
  return Math.abs(off) <= attack.arc / 2;
}

/**
 * Starts this tick's swings. `ready[i]` says whether character i could act this tick (alive
 * and not in hit-stun when the tick began). Returns the swingers; emits 'attack' for each.
 */
function startSwings(
  state: GameState,
  intents: readonly Intent[],
  ready: readonly boolean[],
  events: GameEvent[],
): Character[] {
  const swingers: Character[] = [];
  state.characters.forEach((c, i) => {
    if (ready[i] !== true || intents[i]?.attack !== true || c.cooldownTicks > 0) return;
    c.cooldownTicks = weaponDef(c.weaponId).cooldownTicks;
    // Attacking ends spawn protection, so nobody can fight from behind it.
    c.protectedTicks = 0;
    events.push({ type: 'attack', characterId: c.id, weaponId: c.weaponId });
    swingers.push(c);
  });
  return swingers;
}

function findHits(state: GameState, swingers: readonly Character[]): Hit[] {
  const hits: Hit[] = [];
  for (const attacker of swingers) {
    const attack = weaponDef(attacker.weaponId).attack;
    switch (attack.kind) {
      case 'melee':
        for (const target of state.characters) {
          if (inMeleeReach(attacker, target, attack)) hits.push({ attacker, target, damage: attack.damage });
        }
        break;
      case 'projectile':
        // TODO(Phase 2, sim agent: projectiles): fire a Projectile into state.projectiles,
        // move it each tick, emit 'projectileHit' and, with splashRadius > 0, 'explosion'.
        // Until then a projectile weapon only emits 'attack'.
        break;
    }
  }
  return hits;
}

/**
 * Takes a character out: it loses a life and waits RESPAWN_TICKS. With lives left it then
 * comes back (life.ts); with none, its game is over. The attacker, if any, gets the credit,
 * KNOCKOUT_COINS straight into its pocket, and a copy of the target's weapon.
 */
export function knockOut(target: Character, attacker: Character | null, events: GameEvent[]): void {
  target.hp = 0;
  target.alive = false;
  target.lives = Math.max(0, target.lives - 1);
  target.respawnTicks = RESPAWN_TICKS;
  target.cooldownTicks = 0;
  target.stunTicks = 0;
  target.knockback = { x: 0, z: 0 };
  target.protectedTicks = 0;
  events.push({ type: 'knockout', attackerId: attacker?.id ?? null, targetId: target.id });
  if (attacker !== null) {
    attacker.knockouts += 1;
    attacker.coins += KNOCKOUT_COINS;
    events.push({ type: 'coin', characterId: attacker.id, amount: KNOCKOUT_COINS });
    gainWeapon(attacker, target.weaponId, events);
  }
  if (target.lives === 0) events.push({ type: 'gameOver', characterId: target.id });
}

function applyHit(hit: Hit, events: GameEvent[]): void {
  const { attacker, target } = hit;
  // Already knocked out by an earlier hit this tick.
  if (!target.alive) return;
  target.hp = Math.max(0, target.hp - hit.damage);
  events.push({ type: 'hit', attackerId: attacker.id, targetId: target.id, damage: hit.damage });
  if (target.hp === 0) {
    knockOut(target, attacker, events);
    return;
  }
  const dist = distance(attacker.position, target.position);
  const yaw = dist === 0 ? attacker.facing : yawTo(attacker.position, target.position);
  target.stunTicks = HIT_STUN_TICKS;
  target.knockback = {
    x: noNegativeZero(Math.sin(yaw) * KNOCKBACK_SPEED),
    z: noNegativeZero(Math.cos(yaw) * KNOCKBACK_SPEED),
  };
}

/** All swings of this tick, then all their hits. */
export function resolveAttacks(
  state: GameState,
  intents: readonly Intent[],
  ready: readonly boolean[],
  events: GameEvent[],
): void {
  const swingers = startSwings(state, intents, ready, events);
  for (const hit of findHits(state, swingers)) applyHit(hit, events);
}

/** One tick of hit-stun: the character slides along its knock-back and cannot act. */
export function slide(state: GameState, c: Character): void {
  c.stunTicks -= 1;
  c.position.x += c.knockback.x * TICK_DT;
  c.position.z += c.knockback.z * TICK_DT;
  resolveAgainstWorld(c.position, CHARACTER_RADIUS, state.world);
  if (c.stunTicks === 0) c.knockback = { x: 0, z: 0 };
}
