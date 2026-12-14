/**
 * Shots: the bow, wand, rifle and bazooka fire a projectile that flies straight, stops at the
 * first character, obstacle or edge in its way, and disappears after its range; aim assist
 * turns a shot toward an opponent roughly ahead; the bazooka's rocket bursts.
 */
import { describe, expect, it } from 'vitest';
import {
  AIM_ASSIST_HALF_ANGLE,
  HIT_STUN_TICKS,
  KNOCKBACK_DISTANCE,
  KNOCKBACK_REFERENCE_DAMAGE,
  MAX_HP,
  PROJECTILE_HIT_RADIUS,
  SPLASH_EDGE_SHARE,
  TICK_DT,
  WEAPONS,
  step,
} from '../../src/sim';
import type { Character, GameEvent, GameState, Intent, IntentMap, WeaponId } from '../../src/sim';
import { assertInvariants } from './invariants';
import { IDLE, SWING, character, emptyGame, eventsOf, move, place } from './helpers';

const BOW = WEAPONS.bow.attack;
const RIFLE = WEAPONS.rifle.attack;
const BAZOOKA = WEAPONS.bazooka.attack;

/** Gives `id` the weapon, owned and in hand. */
function arm(state: GameState, id: string, weaponId: WeaponId): Character {
  const c = character(state, id);
  c.inventory = weaponId === 'sword' ? ['sword'] : ['sword', weaponId];
  c.weaponId = weaponId;
  return c;
}

/** p1 at the origin facing +z with `weaponId`; npcs placed at the given spots, facing p1. */
function range(weaponId: WeaponId, npcs: { x: number; z: number }[]): GameState {
  const state = emptyGame({ npcCount: npcs.length });
  place(state, 'p1', 0, 0, 0);
  arm(state, 'p1', weaponId);
  npcs.forEach((p, i) => place(state, `npc${String(i + 1)}`, p.x, p.z, Math.PI));
  return state;
}

/** Everyone idle (or as given) but p1, who fires once; then everyone idle until the shots are gone. */
function fireAndWait(
  state: GameState,
  others: Record<string, Intent> = {},
  fire: Intent = SWING,
): GameEvent[] {
  const idle: Record<string, Intent> = {};
  for (const c of state.characters) idle[c.id] = IDLE;
  const intents: IntentMap = { ...idle, ...others };
  const events = step(state, { ...intents, p1: fire });
  for (let i = 0; i < 300 && state.projectiles.length > 0; i++) {
    events.push(...step(state, intents));
    assertInvariants(state);
  }
  expect(state.projectiles).toEqual([]);
  return events;
}

/** A point `dist` metres from the origin, `deg` degrees right of +z. */
function at(deg: number, dist: number): { x: number; z: number } {
  const yaw = (deg * Math.PI) / 180;
  return { x: Math.sin(yaw) * dist, z: Math.cos(yaw) * dist };
}

describe('firing', () => {
  it('fires a shot from the shooter along its facing, at the weapon speed, already one step out', () => {
    const state = range('bow', [{ x: 40, z: -40 }]);
    const events = step(state, { p1: SWING, npc1: IDLE });
    expect(eventsOf(events, 'attack')).toEqual([{ type: 'attack', characterId: 'p1', weaponId: 'bow' }]);
    expect(state.projectiles).toHaveLength(1);
    const shot = state.projectiles[0];
    expect(shot).toMatchObject({ ownerId: 'p1', weaponId: 'bow' });
    expect(shot?.velocity.x).toBeCloseTo(0, 9);
    expect(shot?.velocity.z).toBeCloseTo(BOW.speed, 9);
    expect(shot?.position.z).toBeCloseTo(BOW.speed * TICK_DT, 9);
    expect(character(state, 'p1').cooldownTicks).toBe(WEAPONS.bow.cooldownTicks);
    assertInvariants(state);
  });

  it('flies straight, never hits its shooter, and disappears after its range with no event', () => {
    const state = range('bow', [{ x: 40, z: -40 }]);
    let farthest = 0;
    const events = step(state, { p1: SWING, npc1: IDLE });
    while (state.projectiles.length > 0) {
      const shot = state.projectiles[0];
      expect(shot?.position.x).toBeCloseTo(0, 9);
      farthest = shot?.position.z ?? farthest;
      events.push(...step(state, { p1: IDLE, npc1: IDLE }));
    }
    // Last seen less than one step short of its range: the next step ends exactly there.
    expect(farthest).toBeGreaterThanOrEqual(BOW.range - BOW.speed * TICK_DT - 1e-9);
    expect(farthest).toBeLessThan(BOW.range);
    expect(eventsOf(events, 'hit')).toEqual([]);
    expect(eventsOf(events, 'projectileHit')).toEqual([]);
    expect(character(state, 'p1').hp).toBe(MAX_HP);
  });

  it.each([
    ['just inside its range', BOW.range + PROJECTILE_HIT_RADIUS - 0.01, 1],
    ['just beyond its range', BOW.range + PROJECTILE_HIT_RADIUS + 0.01, 0],
  ])('reaches exactly its range: a target %s', (_label, z, hits) => {
    const state = range('bow', [{ x: 0, z }]);
    expect(eventsOf(fireAndWait(state), 'hit')).toHaveLength(hits);
  });
});

describe('hitting', () => {
  it('hits the first living character in its path, not the one behind', () => {
    const state = range('bow', [
      { x: 0, z: 5 },
      { x: 0, z: 8 },
    ]);
    const events = fireAndWait(state);
    const stop = eventsOf(events, 'projectileHit');
    expect(stop).toHaveLength(1);
    expect(stop[0]).toMatchObject({ weaponId: 'bow', targetId: 'npc1' });
    expect(stop[0]?.position.z).toBeCloseTo(5 - PROJECTILE_HIT_RADIUS, 9);
    expect(eventsOf(events, 'hit')).toEqual([
      { type: 'hit', attackerId: 'p1', targetId: 'npc1', damage: BOW.damage },
    ]);
    expect(character(state, 'npc1').hp).toBe(MAX_HP - BOW.damage);
    expect(character(state, 'npc2').hp).toBe(MAX_HP);
  });

  it('a fast bullet does not skip through a body between two ticks', () => {
    // 1.33 m per tick: without sweeping, the bullet would sit at 1.33 and 2.67, both clear of
    // a body centred at 2.0.
    expect(RIFLE.speed * TICK_DT).toBeGreaterThan(2 * PROJECTILE_HIT_RADIUS);
    const state = range('rifle', [{ x: 0, z: 2 }]);
    const events = fireAndWait(state);
    expect(eventsOf(events, 'hit').map((h) => h.targetId)).toEqual(['npc1']);
  });

  it('pushes the target along its flight, in proportion to its damage', () => {
    const state = range('bow', [{ x: 0, z: 3 }]);
    let events = step(state, { p1: SWING, npc1: IDLE });
    while (eventsOf(events, 'hit').length === 0) events = step(state, { p1: IDLE, npc1: IDLE });
    const npc1 = character(state, 'npc1');
    expect(npc1.stunTicks).toBe(HIT_STUN_TICKS);
    const speed = (KNOCKBACK_DISTANCE * BOW.damage) / KNOCKBACK_REFERENCE_DAMAGE / (HIT_STUN_TICKS * TICK_DT);
    expect(npc1.knockback.x).toBeCloseTo(0, 9);
    expect(npc1.knockback.z).toBeCloseTo(speed, 9);
  });

  it.each([
    [
      'a rock',
      { kind: 'box', x: 0, z: 5, halfWidth: 1, halfDepth: 0.5, height: 1, look: 'rock' } as const,
      4.5,
    ],
    ['a tree', { kind: 'circle', x: 0, z: 5, radius: 0.5, height: 5, look: 'tree' } as const, 4.5],
  ])('%s stops it, and the one behind it is safe', (_label, obstacle, surface) => {
    const state = range('bow', [{ x: 0, z: 8 }]);
    state.world.obstacles = [obstacle];
    const events = fireAndWait(state);
    const stop = eventsOf(events, 'projectileHit');
    expect(stop).toHaveLength(1);
    expect(stop[0]?.targetId).toBeNull();
    expect(stop[0]?.position.z).toBeCloseTo(surface, 9);
    expect(eventsOf(events, 'hit')).toEqual([]);
    expect(character(state, 'npc1').hp).toBe(MAX_HP);
  });

  it('the edge of the world stops it', () => {
    const state = range('rifle', [{ x: 40, z: -40 }]);
    const maxZ = state.world.bounds.maxZ;
    place(state, 'p1', 0, maxZ - 3, 0);
    const stop = eventsOf(fireAndWait(state), 'projectileHit');
    expect(stop).toHaveLength(1);
    expect(stop[0]?.targetId).toBeNull();
    expect(stop[0]?.position.z).toBeCloseTo(maxZ, 9);
  });

  it('stops on a protected character but does it no harm', () => {
    const state = range('bow', [{ x: 0, z: 5 }]);
    character(state, 'npc1').protectedTicks = 60;
    const events = fireAndWait(state);
    expect(eventsOf(events, 'projectileHit').map((e) => e.targetId)).toEqual(['npc1']);
    expect(eventsOf(events, 'hit')).toEqual([]);
    expect(character(state, 'npc1').hp).toBe(MAX_HP);
  });

  it('flies through someone knocked out', () => {
    const state = range('bow', [
      { x: 0, z: 4 },
      { x: 0, z: 8 },
    ]);
    Object.assign(character(state, 'npc1'), { alive: false, hp: 0, lives: 0, respawnTicks: 80 });
    const events = fireAndWait(state);
    expect(eventsOf(events, 'hit').map((h) => h.targetId)).toEqual(['npc2']);
  });

  it('a shot fired by someone knocked out in the same tick still lands', () => {
    const state = range('sword', [{ x: 0, z: 1.5 }]);
    arm(state, 'npc1', 'bow');
    character(state, 'npc1').hp = 1;
    const events = step(state, { p1: SWING, npc1: SWING });
    expect(eventsOf(events, 'knockout').map((e) => e.targetId)).toEqual(['npc1']);
    expect(state.projectiles.map((p) => p.ownerId)).toEqual(['npc1']);
    for (let i = 0; i < 5; i++) events.push(...step(state, { p1: IDLE, npc1: IDLE }));
    expect(eventsOf(events, 'hit').map((h) => h.targetId)).toEqual(['npc1', 'p1']);
    expect(character(state, 'p1').hp).toBe(MAX_HP - BOW.damage);
  });
});

describe('aim assist', () => {
  it('a shot goes at an opponent within the cone, and the shooter turns to face it', () => {
    const deg = (AIM_ASSIST_HALF_ANGLE * 180) / Math.PI - 3;
    const target = at(deg, 8);
    const state = range('bow', [target]);
    const events = fireAndWait(state);
    expect(eventsOf(events, 'hit').map((h) => h.targetId)).toEqual(['npc1']);
    expect(character(state, 'p1').facing).toBeCloseTo(Math.atan2(target.x, target.z), 9);
  });

  it('an opponent outside the cone is not helped: the shot flies straight on', () => {
    const deg = (AIM_ASSIST_HALF_ANGLE * 180) / Math.PI + 3;
    const state = range('bow', [at(deg, 8)]);
    step(state, { p1: SWING, npc1: IDLE });
    expect(state.projectiles[0]?.velocity.x).toBeCloseTo(0, 9);
    expect(character(state, 'p1').facing).toBe(0);
  });

  it('an opponent out of range is not helped', () => {
    const state = range('bow', [at(10, BOW.range + 2)]);
    step(state, { p1: SWING, npc1: IDLE });
    expect(state.projectiles[0]?.velocity.x).toBeCloseTo(0, 9);
  });

  it('an opponent hidden behind an obstacle is not helped', () => {
    const target = at(20, 8);
    const state = range('bow', [target]);
    // A rock on the line to the target, clear of the straight line ahead.
    state.world.obstacles = [
      {
        kind: 'box',
        x: target.x / 2,
        z: target.z / 2,
        halfWidth: 0.5,
        halfDepth: 0.5,
        height: 1,
        look: 'rock',
      },
    ];
    step(state, { p1: SWING, npc1: IDLE });
    expect(state.projectiles[0]?.velocity.x).toBeCloseTo(0, 9);
  });

  it('of two opponents in the cone, it picks the better-centred, nearer one', () => {
    const state = range('bow', [at(30, 5), at(3, 6)]);
    const events = fireAndWait(state);
    expect(eventsOf(events, 'hit').map((h) => h.targetId)).toEqual(['npc2']);
  });

  it('leads a walking target enough to hit it; a child running flat out can dodge', () => {
    for (const [speed, hits] of [
      [0.5, 1],
      [1, 0],
    ] as const) {
      const state = range('bow', [{ x: 0, z: 8 }]);
      const events = fireAndWait(state, { npc1: move(speed, 0) });
      expect(eventsOf(events, 'hit')).toHaveLength(hits);
    }
  });

  it('works the same for a computer character shooting at a player', () => {
    const state = range('sword', [{ x: 0, z: 8 }]);
    const shooter = arm(state, 'npc1', 'bow');
    // npc1 faces 25 degrees off p1: assisted.
    shooter.facing = Math.PI + (25 * Math.PI) / 180;
    const events = step(state, { p1: IDLE, npc1: SWING });
    for (let i = 0; i < 30; i++) events.push(...step(state, { p1: IDLE, npc1: IDLE }));
    expect(eventsOf(events, 'hit')).toEqual([
      { type: 'hit', attackerId: 'npc1', targetId: 'p1', damage: BOW.damage },
    ]);
  });
});

describe('the bazooka', () => {
  it('bursts where it hits: full damage to the one hit, less further out, none past the radius', () => {
    const state = range('bazooka', [
      { x: 0, z: 6 },
      { x: 1.2, z: 6.5 },
      { x: -2, z: 4 },
      { x: 0, z: 9.5 },
    ]);
    const events = fireAndWait(state);
    const stop = eventsOf(events, 'projectileHit');
    expect(stop.map((e) => e.targetId)).toEqual(['npc1']);
    const blast = eventsOf(events, 'explosion');
    expect(blast).toEqual([
      { type: 'explosion', position: stop[0]?.position, radius: BAZOOKA.splashRadius, weaponId: 'bazooka' },
    ]);
    const centre = blast[0]?.position ?? { x: 0, z: 0 };
    const damageAt = (id: string): number => {
      const c = character(state, id);
      const d = Math.hypot(c.position.x - centre.x, c.position.z - centre.z);
      return Math.round(BAZOOKA.damage * (1 - (1 - SPLASH_EDGE_SHARE) * (d / BAZOOKA.splashRadius)));
    };
    const hits = eventsOf(events, 'hit');
    expect(hits.map((h) => [h.targetId, h.damage])).toEqual([
      ['npc1', BAZOOKA.damage],
      ['npc2', damageAt('npc2')],
      ['npc3', damageAt('npc3')],
    ]);
    // Further out, less damage; the one past the radius takes none.
    expect(damageAt('npc2')).toBeGreaterThan(damageAt('npc3'));
    expect(damageAt('npc3')).toBeGreaterThanOrEqual(Math.round(BAZOOKA.damage * SPLASH_EDGE_SHARE));
    expect(character(state, 'npc4').hp).toBe(MAX_HP);
  });

  it('never hurts its shooter, even at point blank; a protected one nearby is safe too', () => {
    const state = range('bazooka', [
      { x: 1, z: 0.5 },
      { x: -1, z: 0.5 },
    ]);
    state.world.obstacles = [
      { kind: 'box', x: 0, z: 2, halfWidth: 2, halfDepth: 0.5, height: 1, look: 'rock' },
    ];
    character(state, 'npc2').protectedTicks = 60;
    // Facing the rock; npc1 and npc2 stand beside p1, outside the aim cone.
    const events = fireAndWait(state);
    expect(eventsOf(events, 'explosion')).toHaveLength(1);
    expect(eventsOf(events, 'hit').map((h) => h.targetId)).toEqual(['npc1']);
    expect(character(state, 'p1').hp).toBe(MAX_HP);
    expect(character(state, 'npc2').hp).toBe(MAX_HP);
  });

  it('bursts at the end of its range too (no projectileHit then)', () => {
    const state = range('bazooka', [{ x: 1.5, z: BAZOOKA.range + 1 }]);
    const events = fireAndWait(state);
    expect(eventsOf(events, 'projectileHit')).toEqual([]);
    const blast = eventsOf(events, 'explosion');
    expect(blast).toHaveLength(1);
    expect(blast[0]?.position.x).toBeCloseTo(0, 9);
    expect(blast[0]?.position.z).toBeCloseTo(BAZOOKA.range, 9);
    // npc1 stood 1.8 m from the burst: hurt, though the rocket missed it.
    expect(eventsOf(events, 'hit').map((h) => h.targetId)).toEqual(['npc1']);
  });

  it("a knock-out by the blast is the shooter's: coins and the weapon", () => {
    const state = range('bazooka', [
      { x: 0, z: 6 },
      { x: 1.5, z: 6 },
    ]);
    const npc2 = arm(state, 'npc2', 'wand');
    npc2.hp = 5;
    const events = fireAndWait(state);
    expect(eventsOf(events, 'knockout')).toEqual([{ type: 'knockout', attackerId: 'p1', targetId: 'npc2' }]);
    expect(character(state, 'p1').inventory).toContain('wand');
    // The bazooka (tier 6) stays in hand.
    expect(character(state, 'p1').weaponId).toBe('bazooka');
  });
});
