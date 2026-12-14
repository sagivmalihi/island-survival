import { describe, expect, it } from 'vitest';
import {
  CHARACTER_RADIUS,
  KNOCKOUT_COINS,
  MAX_HP,
  NPC_LIVES,
  RESPAWN_CLEAR_DISTANCE,
  RESPAWN_TICKS,
  SPAWN_PROTECTION_TICKS,
  START_LIVES,
  WEAPONS,
  step,
} from '../../src/sim';
import type { Character, GameEvent, GameState } from '../../src/sim';
import { isFree } from '../../src/sim/collision';
import { IDLE, SWING, duel, eventsOf, newGame, place, run } from './helpers';

const DAMAGE = WEAPONS.sword.attack.damage;

/** npc1 (in front of p1, facing it) knocks p1 out with one swing. Returns that tick's events. */
function npcKnocksOutP1(state: GameState, p1: Character): GameEvent[] {
  place(state, 'p1', 0, 0, 0);
  place(state, 'npc1', 0, 1.5, Math.PI);
  p1.hp = DAMAGE;
  p1.protectedTicks = 0;
  return step(state, { p1: IDLE, npc1: SWING });
}

describe('knock-out', () => {
  it('gives the attacker the credit, +1 knock-out and coins straight into the pocket', () => {
    const { state, p1, npc1 } = duel(1.5);
    npc1.hp = DAMAGE;
    const events = step(state, { p1: SWING, npc1: IDLE });
    expect(events.filter((e) => e.type !== 'attack')).toEqual([
      { type: 'hit', attackerId: 'p1', targetId: 'npc1', damage: DAMAGE },
      { type: 'knockout', attackerId: 'p1', targetId: 'npc1' },
      { type: 'coin', characterId: 'p1', amount: KNOCKOUT_COINS },
      { type: 'gameOver', characterId: 'npc1' },
    ]);
    expect(p1.knockouts).toBe(1);
    expect(p1.coins).toBe(KNOCKOUT_COINS);
    expect(npc1).toMatchObject({ alive: false, hp: 0, lives: NPC_LIVES - 1, respawnTicks: RESPAWN_TICKS });
  });

  it('takes one life; with lives left the character waits RESPAWN_TICKS', () => {
    const { state, p1 } = duel(1.5);
    const events = npcKnocksOutP1(state, p1);
    expect(eventsOf(events, 'knockout')).toEqual([{ type: 'knockout', attackerId: 'npc1', targetId: 'p1' }]);
    expect(eventsOf(events, 'gameOver')).toEqual([]);
    expect(p1).toMatchObject({ alive: false, hp: 0, lives: START_LIVES - 1, respawnTicks: RESPAWN_TICKS });
  });

  it('a knocked-out character ignores its intent and cannot be hit', () => {
    const { state, p1, npc1 } = duel(1.5);
    npcKnocksOutP1(state, p1);
    const where = { ...p1.position };
    const events = run(state, 20, { p1: { ...SWING, moveX: 1 }, npc1: SWING });
    expect(p1.position).toEqual(where);
    expect(events.filter((e) => e.type === 'attack' && e.characterId === 'p1')).toEqual([]);
    expect(events.filter((e) => e.type === 'hit')).toEqual([]);
    expect(npc1.hp).toBe(MAX_HP);
  });

  it('a hit on someone already knocked out in the same tick does not count twice', () => {
    const state = newGame({ npcCount: 2 });
    state.world.obstacles = [];
    for (const c of state.characters) c.protectedTicks = 0;
    place(state, 'p1', 0, 0, 0);
    place(state, 'npc1', 0, 3, Math.PI);
    place(state, 'npc2', 0, 1.5, Math.PI);
    const npc2 = state.characters[2];
    if (npc2 === undefined) throw new Error('no npc2');
    npc2.hp = DAMAGE;
    const events = step(state, { p1: SWING, npc1: SWING, npc2: IDLE });
    // Both swings reach npc2; p1 comes first in character order, so p1 gets the knock-out.
    expect(eventsOf(events, 'hit')).toEqual([
      { type: 'hit', attackerId: 'p1', targetId: 'npc2', damage: DAMAGE },
    ]);
    expect(eventsOf(events, 'knockout')).toEqual([{ type: 'knockout', attackerId: 'p1', targetId: 'npc2' }]);
  });
});

describe('coming back', () => {
  it('comes back exactly RESPAWN_TICKS later with full hp, protection, away from everyone', () => {
    const { state, p1 } = duel(1.5);
    npcKnocksOutP1(state, p1);
    const before = run(state, RESPAWN_TICKS - 1, { p1: IDLE, npc1: IDLE });
    expect(eventsOf(before, 'respawn')).toEqual([]);
    expect(p1.alive).toBe(false);
    expect(p1.respawnTicks).toBe(1);

    const events = step(state, { p1: IDLE, npc1: IDLE });
    expect(eventsOf(events, 'respawn')).toEqual([{ type: 'respawn', characterId: 'p1' }]);
    expect(p1).toMatchObject({
      alive: true,
      hp: MAX_HP,
      lives: START_LIVES - 1,
      respawnTicks: 0,
      stunTicks: 0,
    });
    // Protected for SPAWN_PROTECTION_TICKS ticks, counting the one it came back in.
    expect(p1.protectedTicks).toBe(SPAWN_PROTECTION_TICKS - 1);
    const npc = state.characters.find((c) => c.id === 'npc1');
    if (npc === undefined) throw new Error('no npc1');
    expect(Math.hypot(p1.position.x - npc.position.x, p1.position.z - npc.position.z)).toBeGreaterThanOrEqual(
      RESPAWN_CLEAR_DISTANCE,
    );
    expect(isFree(p1.position, CHARACTER_RADIUS, state.world)).toBe(true);
    // Facing the nearest other character, so the camera behind it shows who is around.
    const toNpc = Math.atan2(npc.position.x - p1.position.x, npc.position.z - p1.position.z);
    expect(p1.facing).toBeCloseTo(toNpc, 9);
  });

  it('comes back in a free spot of a real forest, away from the others', () => {
    const state = newGame({ seed: 77, npcCount: 6 });
    const p1 = state.characters[0];
    if (p1 === undefined) throw new Error('no p1');
    p1.hp = 0;
    p1.alive = false;
    p1.lives = 2;
    p1.respawnTicks = 1;
    const events = step(state, { p1: IDLE });
    expect(eventsOf(events, 'respawn')).toHaveLength(1);
    expect(isFree(p1.position, CHARACTER_RADIUS, state.world)).toBe(true);
    for (const other of state.characters) {
      if (other === p1) continue;
      const d = Math.hypot(other.position.x - p1.position.x, other.position.z - p1.position.z);
      expect(d).toBeGreaterThanOrEqual(RESPAWN_CLEAR_DISTANCE - 1);
    }
  });

  it('spawn protection after coming back keeps an attacker off until it runs out', () => {
    const { state, p1 } = duel(1.5);
    npcKnocksOutP1(state, p1);
    run(state, RESPAWN_TICKS, { p1: IDLE, npc1: IDLE });
    expect(p1.alive).toBe(true);
    let firstHitTick = -1;
    for (let t = 0; t < SPAWN_PROTECTION_TICKS + 20 && firstHitTick < 0; t++) {
      // npc1 stands right in front of p1 and swings every tick (its cooldown is skipped).
      const npc = place(
        state,
        'npc1',
        p1.position.x + Math.sin(p1.facing) * 1.5,
        p1.position.z + Math.cos(p1.facing) * 1.5,
        p1.facing + Math.PI,
      );
      npc.cooldownTicks = 0;
      if (eventsOf(step(state, { p1: IDLE, npc1: SWING }), 'hit').length > 0) firstHitTick = t;
    }
    // The comeback tick was the first protected tick; SPAWN_PROTECTION_TICKS - 1 more follow.
    expect(firstHitTick).toBe(SPAWN_PROTECTION_TICKS - 1);
  });
});

describe('game over', () => {
  it('the human has 3 lives: the third knock-out is game over, and it never comes back', () => {
    expect(START_LIVES).toBe(3);
    const { state, p1 } = duel(1.5);
    for (let life = START_LIVES; life > 1; life--) {
      const events = npcKnocksOutP1(state, p1);
      expect(eventsOf(events, 'gameOver')).toEqual([]);
      run(state, RESPAWN_TICKS, { p1: IDLE, npc1: IDLE });
      expect(p1.alive).toBe(true);
    }
    const last = npcKnocksOutP1(state, p1);
    expect(eventsOf(last, 'gameOver')).toEqual([{ type: 'gameOver', characterId: 'p1' }]);
    const after = run(state, 10 * RESPAWN_TICKS, { p1: IDLE, npc1: IDLE });
    expect(eventsOf(after, 'respawn')).toEqual([]);
    // Out for good, but still in the game's list (the UI shows the final score).
    expect(state.characters).toContain(p1);
    expect(p1).toMatchObject({ alive: false, lives: 0, respawnTicks: 0, hp: 0 });
  });

  it('computer characters have NPC_LIVES (1): one knock-out is game over for them', () => {
    expect(NPC_LIVES).toBe(1);
    for (const c of newGame({ npcCount: 4 }).characters) {
      expect(c.lives).toBe(c.kind === 'npc' ? NPC_LIVES : START_LIVES);
    }
  });
});

describe('beat someone and you get their weapon (with the real table: sword only)', () => {
  it('the winner already has a sword, so nothing changes and no event is sent', () => {
    const { state, p1, npc1 } = duel(1.5);
    npc1.hp = DAMAGE;
    const events = step(state, { p1: SWING, npc1: IDLE });
    expect(eventsOf(events, 'weaponGained')).toEqual([]);
    expect(p1.inventory).toEqual(['sword']);
    expect(p1.weaponId).toBe('sword');
  });
});
