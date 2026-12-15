/**
 * Fighting: swings and shots, hits, hit-stun with knock-back, knock-outs.
 *
 * Attacks are simultaneous: first every character that attacks this tick is found (a melee
 * weapon swings, a projectile weapon fires a shot, src/sim/projectiles.ts), then every swing
 * picks its targets (from positions after this tick's movement) and all swing hits apply,
 * then every shot in flight moves and lands. So two characters who swing at each other in the
 * same tick both land, whatever their order in state.characters, and a shot fired by someone
 * knocked out in the same tick still flies. Only the credit for a knock-out depends on order:
 * if two hits in one tick both take a target's last hp, the first one applied gets it.
 *
 * Knock-back grows with damage (KNOCKBACK_DISTANCE for a sword hit, up to
 * MAX_KNOCKBACK_DISTANCE), so a hammer blow or a blast pushes further than a wand spark.
 *
 * Nothing here looks at Character.kind: a player and an NPC fight by the same rules.
 */
import {
  CHARACTER_RADIUS,
  HIT_STUN_TICKS,
  KNOCKBACK_DISTANCE,
  KNOCKBACK_REFERENCE_DAMAGE,
  KNOCKOUT_COINS,
  MAX_KNOCKBACK_DISTANCE,
  RESPAWN_TICKS,
  TICK_DT,
} from './constants';
import { resolveAgainstWorld } from './collision';
import { weaponDef } from './data/weapons';
import type { MeleeAttack } from './data/weapons';
import { distance, noNegativeZero, yawDifference, yawTo } from './geometry';
import { gainWeapon } from './inventory';
import { fireProjectile, updateProjectiles } from './projectiles';
import type { ShotHit } from './projectiles';
import type { Character, GameEvent, GameState, Intent } from './types';

/** A hit about to land: `pushYaw` is the direction the target is knocked back. */
type Hit = ShotHit;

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
 * Starts this tick's attacks. `ready[i]` says whether character i could act this tick (alive
 * and not in hit-stun when the tick began). Emits 'attack' for each; a projectile weapon
 * fires its shot right away. Returns the characters that swing a melee weapon.
 */
function startAttacks(
  state: GameState,
  intents: readonly Intent[],
  ready: readonly boolean[],
  events: GameEvent[],
): Character[] {
  const swingers: Character[] = [];
  state.characters.forEach((c, i) => {
    if (ready[i] !== true || intents[i]?.attack !== true || c.cooldownTicks > 0) return;
    const weapon = weaponDef(c.weaponId);
    c.cooldownTicks = weapon.cooldownTicks;
    // Attacking ends spawn protection, so nobody can fight from behind it.
    c.protectedTicks = 0;
    switch (weapon.attack.kind) {
      case 'melee':
        swingers.push(c);
        break;
      case 'projectile':
        // The shot may turn the shooter toward its target (aim assist) before 'attack'.
        fireProjectile(state, c, weapon.attack, intents);
        break;
    }
    events.push({ type: 'attack', characterId: c.id, weaponId: c.weaponId });
  });
  return swingers;
}

function findMeleeHits(state: GameState, swingers: readonly Character[]): Hit[] {
  const hits: Hit[] = [];
  for (const attacker of swingers) {
    const attack = weaponDef(attacker.weaponId).attack;
    if (attack.kind !== 'melee') continue;
    for (const target of state.characters) {
      if (!inMeleeReach(attacker, target, attack)) continue;
      const dist = distance(attacker.position, target.position);
      const pushYaw = dist === 0 ? attacker.facing : yawTo(attacker.position, target.position);
      hits.push({ attackerId: attacker.id, target, damage: attack.damage, pushYaw });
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

/** Knock-back speed for a hit of `damage`, in metres per second over the hit-stun. */
function knockbackSpeed(damage: number): number {
  const dist = Math.min(MAX_KNOCKBACK_DISTANCE, (KNOCKBACK_DISTANCE * damage) / KNOCKBACK_REFERENCE_DAMAGE);
  return dist / (HIT_STUN_TICKS * TICK_DT);
}

function applyHit(state: GameState, hit: Hit, events: GameEvent[]): void {
  const { target } = hit;
  // Already knocked out by an earlier hit this tick.
  if (!target.alive) return;
  target.hp = Math.max(0, target.hp - hit.damage);
  events.push({ type: 'hit', attackerId: hit.attackerId, targetId: target.id, damage: hit.damage });
  if (target.hp === 0) {
    // The credit goes to the attacker if it is still in the game (a shot can outlive its
    // shooter's stay: a computer character cleared away while its arrow flew).
    const attacker = state.characters.find((c) => c.id === hit.attackerId) ?? null;
    knockOut(target, attacker, events);
    return;
  }
  const speed = knockbackSpeed(hit.damage);
  target.stunTicks = HIT_STUN_TICKS;
  target.knockback = {
    x: noNegativeZero(Math.sin(hit.pushYaw) * speed),
    z: noNegativeZero(Math.cos(hit.pushYaw) * speed),
  };
}

/** All attacks of this tick: swings and new shots, then all swing hits, then every shot in flight. */
export function resolveAttacks(
  state: GameState,
  intents: readonly Intent[],
  ready: readonly boolean[],
  events: GameEvent[],
): void {
  const swingers = startAttacks(state, intents, ready, events);
  for (const hit of findMeleeHits(state, swingers)) applyHit(state, hit, events);
  updateProjectiles(state, events, (hits) => {
    for (const hit of hits) applyHit(state, hit, events);
  });
}

/** One tick of hit-stun: the character slides along its knock-back and cannot act. */
export function slide(state: GameState, c: Character): void {
  c.stunTicks -= 1;
  c.position.x += c.knockback.x * TICK_DT;
  c.position.z += c.knockback.z * TICK_DT;
  resolveAgainstWorld(c.position, CHARACTER_RADIUS, state.world);
  if (c.stunTicks === 0) c.knockback = { x: 0, z: 0 };
}
