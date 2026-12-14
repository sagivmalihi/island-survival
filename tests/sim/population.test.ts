import { describe, expect, it } from 'vitest';
import {
  CHARACTER_RADIUS,
  MAX_HP,
  NPC_LIVES,
  NPC_REPLACE_TICKS,
  NPC_SPAWN_PLAYER_DISTANCE,
  RESPAWN_TICKS,
  SPAWN_PROTECTION_TICKS,
  step,
} from '../../src/sim';
import type { GameEvent, GameState } from '../../src/sim';
import { isFree } from '../../src/sim/collision';
import { IDLE, character, emptyGame, eventsOf, newGame, run } from './helpers';
import { assertInvariants } from './invariants';

/** Knocks out every listed character on the spot (as a hit from nobody would). */
function knockOutNow(state: GameState, ids: string[]): void {
  for (const id of ids) {
    const c = character(state, id);
    c.hp = 0;
    c.alive = false;
    c.lives = Math.max(0, c.lives - 1);
    c.respawnTicks = RESPAWN_TICKS;
    c.protectedTicks = 0;
  }
}

/** Steps with p1 standing still; returns the events with the tick each happened on. */
function playIdle(state: GameState, ticks: number): { tick: number; event: GameEvent }[] {
  const out: { tick: number; event: GameEvent }[] = [];
  for (let i = 0; i < ticks; i++) {
    const tick = state.tick;
    for (const event of step(state, { p1: IDLE })) out.push({ tick, event });
    assertInvariants(state);
  }
  return out;
}

describe('population', () => {
  it('clears away an NPC out for good when its poof is over, and brings a fresh one later', () => {
    const state = emptyGame({ npcCount: 1 });
    knockOutNow(state, ['npc1']);
    const start = state.tick;
    const log = playIdle(state, RESPAWN_TICKS + NPC_REPLACE_TICKS + 5);

    const despawns = log.filter((l) => l.event.type === 'despawn');
    expect(despawns).toEqual([
      { tick: start + RESPAWN_TICKS - 1, event: { type: 'despawn', characterId: 'npc1' } },
    ]);
    const spawns = log.filter((l) => l.event.type === 'spawn');
    expect(spawns).toEqual([
      { tick: start + RESPAWN_TICKS - 1 + NPC_REPLACE_TICKS, event: { type: 'spawn', characterId: 'npc2' } },
    ]);

    expect(state.characters.map((c) => c.id)).toEqual(['p1', 'npc2']);
    const fresh = character(state, 'npc2');
    expect(fresh).toMatchObject({
      kind: 'npc',
      alive: true,
      hp: MAX_HP,
      lives: NPC_LIVES,
      coins: 0,
      knockouts: 0,
    });
    expect(fresh.protectedTicks).toBeGreaterThan(SPAWN_PROTECTION_TICKS - 10);
    const p1 = character(state, 'p1');
    expect(
      Math.hypot(fresh.position.x - p1.position.x, fresh.position.z - p1.position.z),
    ).toBeGreaterThanOrEqual(NPC_SPAWN_PLAYER_DISTANCE);
  });

  it('spawns a fresh NPC far from every player in a real forest, in a free spot', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const state = newGame({
        seed,
        npcCount: 4,
        players: [
          { name: 'א', outfitId: 'cat', ownedOutfits: ['cat'] },
          { name: 'ב', outfitId: 'wolf', ownedOutfits: ['wolf'] },
        ],
      });
      knockOutNow(state, ['npc2']);
      const log = playIdle(state, RESPAWN_TICKS + NPC_REPLACE_TICKS);
      const spawned = log.find((l) => l.event.type === 'spawn');
      expect(spawned?.event).toEqual({ type: 'spawn', characterId: 'npc5' });
      const fresh = character(state, 'npc5');
      expect(isFree(fresh.position, CHARACTER_RADIUS, state.world)).toBe(true);
      for (const p of state.characters.filter((c) => c.kind === 'player')) {
        const d = Math.hypot(fresh.position.x - p.position.x, fresh.position.z - p.position.z);
        expect(d).toBeGreaterThanOrEqual(NPC_SPAWN_PLAYER_DISTANCE);
      }
    }
  });

  it('replaces several missing NPCs one at a time, never above the target, never reusing an id', () => {
    const state = emptyGame({ npcCount: 3 });
    knockOutNow(state, ['npc1', 'npc2', 'npc3']);
    const log = playIdle(state, RESPAWN_TICKS + 4 * (NPC_REPLACE_TICKS + 1));
    expect(
      eventsOf(
        log.map((l) => l.event),
        'despawn',
      ).map((e) => e.characterId),
    ).toEqual(['npc1', 'npc2', 'npc3']);
    const spawns = log.filter((l) => l.event.type === 'spawn');
    expect(spawns.map((l) => l.event)).toEqual([
      { type: 'spawn', characterId: 'npc4' },
      { type: 'spawn', characterId: 'npc5' },
      { type: 'spawn', characterId: 'npc6' },
    ]);
    const gaps = spawns.slice(1).map((l, i) => l.tick - (spawns[i]?.tick ?? 0));
    for (const gap of gaps) expect(gap).toBe(NPC_REPLACE_TICKS + 1);
    expect(state.characters.filter((c) => c.kind === 'npc').length).toBe(3);
    expect(state.spawner.npcTicks).toBe(0);
  });

  it('adds nobody while the world is full', () => {
    const state = newGame({ npcCount: 2 });
    const events = run(state, 5 * NPC_REPLACE_TICKS, { p1: IDLE });
    // Whatever fights happen, the list never holds more NPCs than the target.
    expect(state.characters.filter((c) => c.kind === 'npc').length).toBeLessThanOrEqual(2);
    expect(eventsOf(events, 'spawn').length).toBeLessThanOrEqual(eventsOf(events, 'despawn').length);
  });

  it('never removes a player, even one who is out for good', () => {
    const state = emptyGame({ npcCount: 0 });
    const p1 = character(state, 'p1');
    p1.lives = 1;
    knockOutNow(state, ['p1']);
    const log = playIdle(state, RESPAWN_TICKS + 2 * NPC_REPLACE_TICKS);
    expect(log.filter((l) => l.event.type === 'despawn' || l.event.type === 'spawn')).toEqual([]);
    expect(state.characters).toEqual([p1]);
    expect(p1).toMatchObject({ alive: false, lives: 0, respawnTicks: 0 });
  });

  it('a world with npcCount 0 stays without NPCs', () => {
    const state = newGame({ npcCount: 0 });
    const events = run(state, 3 * NPC_REPLACE_TICKS, { p1: IDLE });
    expect(eventsOf(events, 'spawn')).toEqual([]);
    expect(state.characters.map((c) => c.id)).toEqual(['p1']);
  });
});
