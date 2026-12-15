/**
 * Shots: the bow, wand, rifle and bazooka fire a Projectile that flies in a straight line.
 *
 * - Firing (fireProjectile): the shot leaves the shooter's centre along its facing. Aim
 *   assist: if an opponent stands within AIM_ASSIST_HALF_ANGLE of the facing, in range and
 *   in clear view, the shot goes at that opponent instead (leading it by AIM_LEAD of its
 *   movement), and the shooter turns to face it. Same rule for everyone.
 * - Flight (updateProjectiles): each tick a shot sweeps the segment it travels, so a fast
 *   bullet cannot skip through a body. It stops at the first of: another living character
 *   (event 'projectileHit' with its id, then 'hit' unless spawn protection holds), an
 *   obstacle or the edge of the world ('projectileHit' with null). It never touches its own
 *   shooter. It disappears after exactly its weapon's range.
 * - A weapon with splashRadius > 0 (the bazooka) bursts where it stops, also at the end of
 *   its range ('explosion'): full damage to the one hit directly, everyone else within the
 *   radius takes less the further out they are (SPLASH_EDGE_SHARE at the edge). Spawn
 *   protection holds as for melee, and the shooter is never hurt by its own blast.
 *
 * Nothing here looks at Character.kind.
 */
import {
  AIM_ASSIST_HALF_ANGLE,
  AIM_LEAD,
  MOVE_SPEED,
  PROJECTILE_HIT_RADIUS,
  SPLASH_EDGE_SHARE,
  TICK_DT,
} from './constants';
import { segmentCircleT, segmentLeavesBoundsT, segmentWorldT } from './collision';
import { weaponDef } from './data/weapons';
import type { ProjectileAttack } from './data/weapons';
import { distance, noNegativeZero, yawDifference, yawTo } from './geometry';
import type { Character, CharacterId, GameEvent, GameState, Intent, Projectile, Vec2 } from './types';

/** One hit a shot or a blast deals. `pushYaw`: the direction the target is pushed. */
export type ShotHit = {
  attackerId: CharacterId;
  target: Character;
  damage: number;
  pushYaw: number;
};

/** Metres a shot of this weapon travels per tick. */
function stepLength(attack: ProjectileAttack): number {
  return attack.speed * TICK_DT;
}

/** Ticks a shot of this weapon flies before it has covered its range (the last one partly). */
export function flightTicks(attack: ProjectileAttack): number {
  return Math.max(1, Math.ceil(attack.range / stepLength(attack) - 1e-9));
}

/** Share of a full step the shot travels on its last tick, so it stops at exactly its range. */
function lastStepShare(attack: ProjectileAttack): number {
  return attack.range / stepLength(attack) - (flightTicks(attack) - 1);
}

/** Velocity of a character over the coming tick, as far as this tick tells: its knock-back or its Intent. */
function velocityOf(c: Character, intent: Intent | undefined): Vec2 {
  if (c.stunTicks > 0) return c.knockback;
  if (intent === undefined) return { x: 0, z: 0 };
  return { x: intent.moveX * MOVE_SPEED, z: intent.moveZ * MOVE_SPEED };
}

/** True if nothing stands between `from` and `to`. */
function clearView(state: GameState, from: Vec2, to: Vec2): boolean {
  return segmentWorldT(from, { x: to.x - from.x, z: to.z - from.z }, state.world) === null;
}

/**
 * The yaw an assisted shot takes, or null if no opponent qualifies: alive, not protected, in
 * range, within the cone around the shooter's facing, in clear view. Of several, the one
 * best centred and nearest (each counted against the cone and the range).
 */
function assistedYaw(
  state: GameState,
  shooter: Character,
  attack: ProjectileAttack,
  intents: readonly Intent[],
): number | null {
  let best: Character | null = null;
  let bestScore = Infinity;
  for (const other of state.characters) {
    if (other === shooter || !other.alive || other.protectedTicks > 0) continue;
    const dist = distance(shooter.position, other.position);
    if (dist > attack.range) continue;
    const off =
      dist === 0 ? 0 : Math.abs(yawDifference(yawTo(shooter.position, other.position), shooter.facing));
    if (off > AIM_ASSIST_HALF_ANGLE) continue;
    const score = off / AIM_ASSIST_HALF_ANGLE + dist / attack.range;
    if (score >= bestScore || !clearView(state, shooter.position, other.position)) continue;
    best = other;
    bestScore = score;
  }
  if (best === null) return null;
  const dist = distance(shooter.position, best.position);
  if (dist === 0) return shooter.facing;
  const velocity = velocityOf(best, intents[state.characters.indexOf(best)]);
  const lead = (AIM_LEAD * dist) / attack.speed;
  const aimAt = { x: best.position.x + velocity.x * lead, z: best.position.z + velocity.z * lead };
  return yawTo(shooter.position, aimAt);
}

/**
 * Fires the shooter's projectile weapon: a new Projectile at its centre, aimed by the assist
 * if an opponent qualifies (the shooter then turns to face it), else along its facing.
 * `intents` are this tick's decided intents, by character index (for leading a target).
 */
export function fireProjectile(
  state: GameState,
  shooter: Character,
  attack: ProjectileAttack,
  intents: readonly Intent[],
): void {
  const yaw = assistedYaw(state, shooter, attack, intents) ?? shooter.facing;
  shooter.facing = noNegativeZero(yaw);
  state.projectiles.push({
    id: state.nextEntityId,
    ownerId: shooter.id,
    weaponId: shooter.weaponId,
    position: { x: shooter.position.x, z: shooter.position.z },
    velocity: {
      x: noNegativeZero(Math.sin(yaw) * attack.speed),
      z: noNegativeZero(Math.cos(yaw) * attack.speed),
    },
    ticksLeft: flightTicks(attack),
  });
  state.nextEntityId += 1;
}

/** What a shot runs into this tick: a character, or (null) an obstacle or the edge. */
type Impact = { t: number; target: Character | null };

function firstImpact(state: GameState, p: Projectile, step: Vec2): Impact | null {
  let impact: Impact | null = null;
  const wall = segmentWorldT(p.position, step, state.world);
  if (wall !== null) impact = { t: wall, target: null };
  const edge = segmentLeavesBoundsT(p.position, step, state.world.bounds);
  if (edge !== null && (impact === null || edge < impact.t)) impact = { t: edge, target: null };
  for (const c of state.characters) {
    if (c.id === p.ownerId || !c.alive) continue;
    const t = segmentCircleT(p.position, step, c.position, PROJECTILE_HIT_RADIUS);
    // A character and a wall at the same spot: the character is hit.
    if (t !== null && (impact === null || t <= impact.t)) impact = { t, target: c };
  }
  return impact;
}

/** Damage of a blast at `dist` metres from its centre, for someone not hit directly. */
export function splashDamage(attack: ProjectileAttack, dist: number): number {
  const share = 1 - (1 - SPLASH_EDGE_SHARE) * Math.min(1, dist / attack.splashRadius);
  return Math.round(attack.damage * share);
}

/** Everyone a blast at `at` hurts: within the radius, not protected, not the shooter. */
function blastHits(
  state: GameState,
  p: Projectile,
  attack: ProjectileAttack,
  at: Vec2,
  direct: Character | null,
): ShotHit[] {
  const hits: ShotHit[] = [];
  const flightYaw = yawTo({ x: 0, z: 0 }, p.velocity);
  for (const c of state.characters) {
    if (c.id === p.ownerId || !c.alive || c.protectedTicks > 0) continue;
    const dist = distance(at, c.position);
    if (c !== direct && dist > attack.splashRadius) continue;
    const damage = c === direct ? attack.damage : splashDamage(attack, dist);
    if (damage <= 0) continue;
    hits.push({
      attackerId: p.ownerId,
      target: c,
      damage,
      pushYaw: dist > 1e-9 ? yawTo(at, c.position) : flightYaw,
    });
  }
  return hits;
}

/** The hits of a shot that stopped at `at`, after its events. */
function land(
  state: GameState,
  p: Projectile,
  at: Vec2,
  target: Character | null,
  hitSomething: boolean,
  events: GameEvent[],
): ShotHit[] {
  const def = weaponDef(p.weaponId);
  const attack = def.attack;
  if (attack.kind !== 'projectile') return [];
  if (hitSomething) {
    events.push({ type: 'projectileHit', position: at, weaponId: p.weaponId, targetId: target?.id ?? null });
  }
  if (attack.splashRadius > 0) {
    events.push({
      type: 'explosion',
      position: { ...at },
      radius: attack.splashRadius,
      weaponId: p.weaponId,
    });
    return blastHits(state, p, attack, at, target);
  }
  if (target === null || target.protectedTicks > 0) return [];
  return [
    { attackerId: p.ownerId, target, damage: attack.damage, pushYaw: yawTo({ x: 0, z: 0 }, p.velocity) },
  ];
}

/**
 * Moves every shot one tick, in order, and lands those that stop. `applyHits` applies each
 * landed shot's hits at once (before the next shot moves), so a shot passes through someone
 * an earlier shot knocked out this tick.
 */
export function updateProjectiles(
  state: GameState,
  events: GameEvent[],
  applyHits: (hits: readonly ShotHit[]) => void,
): void {
  const list = state.projectiles;
  for (let i = 0; i < list.length;) {
    const p = list[i];
    if (p === undefined) break;
    const attack = weaponDef(p.weaponId).attack;
    if (attack.kind !== 'projectile') {
      list.splice(i, 1);
      continue;
    }
    const share = p.ticksLeft <= 1 ? lastStepShare(attack) : 1;
    const step = { x: p.velocity.x * TICK_DT * share, z: p.velocity.z * TICK_DT * share };
    const impact = firstImpact(state, p, step);
    const t = impact?.t ?? 1;
    const at = {
      x: noNegativeZero(p.position.x + step.x * t),
      z: noNegativeZero(p.position.z + step.z * t),
    };
    if (impact !== null) {
      list.splice(i, 1);
      applyHits(land(state, p, at, impact.target, true, events));
      continue;
    }
    p.position = at;
    p.ticksLeft -= 1;
    if (p.ticksLeft > 0) {
      i += 1;
      continue;
    }
    // Out of range: an arrow or bullet just drops; a rocket bursts.
    list.splice(i, 1);
    applyHits(land(state, p, at, null, false, events));
  }
}
