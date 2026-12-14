import { describe, expect, it } from 'vitest';
import { MAX_HP, TICK_RATE, WEAPONS, cloneState, decideIntent, step } from '../../src/sim';
import type { GameEvent, GameState, WeaponId } from '../../src/sim';
import { IDLE, character, emptyGame, eventsOf, newGame, place, run, scriptedIntent } from './helpers';

/** p1 (driven by the test) and npc1 (driven by its brain) on an empty map. */
function arena(npcAt: { x: number; z: number }): GameState {
  const state = emptyGame({ npcCount: 1 });
  place(state, 'p1', 0, 0, 0);
  place(state, 'npc1', npcAt.x, npcAt.z, 0);
  return state;
}

function gap(state: GameState, a: string, b: string): number {
  const ca = character(state, a);
  const cb = character(state, b);
  return Math.hypot(ca.position.x - cb.position.x, ca.position.z - cb.position.z);
}

/** Steps with p1 standing still and npc1 on its brain; returns npc1's attack ticks and all events. */
function watch(state: GameState, ticks: number): { swings: number[]; events: GameEvent[] } {
  const swings: number[] = [];
  const events: GameEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    const tick = state.tick;
    const now = step(state, { p1: IDLE });
    if (now.some((e) => e.type === 'attack' && e.characterId === 'npc1')) swings.push(tick);
    events.push(...now);
  }
  return { swings, events };
}

describe('NPC brains: contract', () => {
  it('produce a valid Intent for every character', () => {
    const state = newGame({ npcCount: 6 });
    for (let t = 0; t < 600; t++) {
      for (const c of state.characters) {
        const intent = decideIntent(state, c.id);
        expect(Number.isFinite(intent.moveX)).toBe(true);
        expect(Number.isFinite(intent.moveZ)).toBe(true);
        expect(Math.hypot(intent.moveX, intent.moveZ)).toBeLessThanOrEqual(1 + 1e-12);
        // It never teleports, switches weapons or shops.
        expect(intent.teleportTo).toBeNull();
        expect(intent.equip).toBeNull();
        expect(intent.buy).toBeNull();
      }
      step(state, {});
    }
  });

  it('change nothing but their own brain memory and the RNG', () => {
    const state = newGame({ npcCount: 6 });
    const world = JSON.stringify(state.world);
    /** Everything a brain must leave alone, as text: all but its own memory, the RNG and the (static) world. */
    const untouchable = (selfId: string) =>
      JSON.stringify({
        ...state,
        world: null,
        rng: null,
        characters: state.characters.map((c) => (c.id === selfId ? { ...c, brain: null } : c)),
      });
    for (let t = 0; t < 300; t++) {
      for (const c of state.characters) {
        const before = untouchable(c.id);
        decideIntent(state, c.id);
        expect(untouchable(c.id)).toBe(before);
      }
      step(state, {});
    }
    expect(JSON.stringify(state.world)).toBe(world);
  });

  it('make NPCs move about when step() gets no intent for them', () => {
    const state = newGame({ npcCount: 4 });
    const starts = state.characters.map((c) => ({ ...c.position }));
    run(state, 5 * TICK_RATE, { p1: scriptedIntent(0) });
    const moved = state.characters.filter((c, i) => {
      const s = starts[i];
      return s !== undefined && Math.hypot(c.position.x - s.x, c.position.z - s.z) > 1;
    });
    expect(moved.length).toBeGreaterThanOrEqual(4);
  });

  it('also drive a player character that sent no intent (no special case for humans)', () => {
    const state = newGame({ npcCount: 0 });
    const p = character(state, 'p1');
    run(state, 5 * TICK_RATE, {});
    expect(Math.hypot(p.position.x, p.position.z)).toBeGreaterThan(1);
  });

  it('a player and an NPC given the same intents behave the same', () => {
    const base = newGame({ npcCount: 1 });
    const npc = character(base, 'npc1');
    const player = character(base, 'p1');
    // Put both in the same spot in two copies that differ only in kind.
    npc.position = { ...player.position };
    npc.facing = player.facing;
    // Population is the one rule that reads kind; keep it out of this comparison.
    base.spawner.npcTarget = 0;
    const asNpc = cloneState(base);
    const asPlayer = cloneState(base);
    character(asPlayer, 'npc1').kind = 'player';
    for (let t = 0; t < 400; t++) {
      const intents = { p1: scriptedIntent(t), npc1: scriptedIntent(t + 7) };
      step(asNpc, intents);
      step(asPlayer, intents);
    }
    const a = character(asNpc, 'npc1');
    const b = character(asPlayer, 'npc1');
    expect({ ...b, kind: 'npc' }).toStrictEqual(a);
  });

  it('a brain drives a player and an NPC the same way', () => {
    // A seed whose first 30 s hold a knock-out and some shots (an NPC starts with a bow).
    const base = newGame({ npcCount: 3, seed: 14 });
    base.spawner.npcTarget = 0;
    const asNpc = cloneState(base);
    const asPlayer = cloneState(base);
    for (const c of asPlayer.characters) c.kind = 'player';
    const npcEvents = run(asNpc, 900, {});
    const playerEvents = run(asPlayer, 900, {});
    // Population clears away NPCs that are out for good (and only NPCs): the one rule that
    // reads kind. Leave those out; everything else must match exactly.
    const stillIn = (s: GameState) => {
      for (const c of s.characters) c.kind = 'npc';
      s.characters = s.characters.filter((c) => c.alive || c.lives > 0);
      return s;
    };
    expect(eventsOf(npcEvents, 'knockout').length).toBeGreaterThan(0);
    expect(eventsOf(npcEvents, 'projectileHit').length).toBeGreaterThan(0);
    expect(npcEvents.filter((e) => e.type !== 'despawn')).toStrictEqual(playerEvents);
    expect(stillIn(asPlayer)).toStrictEqual(stillIn(asNpc));
  });
});

describe('NPC brains: fighting', () => {
  it('notices someone nearby, reacts after a short delay, closes in and swings', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const state = arena({ x: 0, z: 6 });
      state.rng = seed;
      // It may let someone be for a while (a coin flip each time it notices them): wait.
      let noticedAt = -1;
      for (let i = 0; i < 10 * TICK_RATE && noticedAt < 0; i++) {
        step(state, { p1: IDLE });
        if (character(state, 'npc1').brain.mode === 'chase') noticedAt = state.tick - 1;
      }
      expect(noticedAt).toBeGreaterThanOrEqual(0);
      const { swings, events } = watch(state, 4 * TICK_RATE);
      const first = swings[0] ?? Infinity;
      // Reaction time: no swing in the first 0.4 s after noticing.
      expect(first - noticedAt).toBeGreaterThanOrEqual(0.4 * TICK_RATE);
      expect(first - noticedAt).toBeLessThan(3 * TICK_RATE);
      expect(eventsOf(events, 'hit').some((h) => h.attackerId === 'npc1' && h.targetId === 'p1')).toBe(true);
    }
  });

  it('pauses between swings: much slower than the sword allows', () => {
    const state = arena({ x: 0, z: 1.4 });
    // Keep p1 alive and in place so the NPC keeps fighting the whole time.
    const swings: number[] = [];
    for (let i = 0; i < 30 * TICK_RATE; i++) {
      const p1 = character(state, 'p1');
      p1.hp = MAX_HP;
      p1.position = { x: 0, z: 0 };
      const tick = state.tick;
      if (step(state, { p1: IDLE }).some((e) => e.type === 'attack' && e.characterId === 'npc1'))
        swings.push(tick);
    }
    const gaps = swings.slice(1).map((t, i) => t - (swings[i] ?? 0));
    expect(swings.length).toBeGreaterThan(10);
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(0.9 * TICK_RATE);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    expect(mean).toBeGreaterThan(2 * WEAPONS.sword.cooldownTicks);
  });

  it('misses some swings (imperfect aim) and lands most', () => {
    const state = arena({ x: 0, z: 1.4 });
    let swings = 0;
    let hits = 0;
    for (let i = 0; i < 60 * TICK_RATE; i++) {
      const p1 = character(state, 'p1');
      p1.hp = MAX_HP;
      p1.position = { x: 0, z: 0 };
      const events = step(state, { p1: IDLE });
      swings += events.filter((e) => e.type === 'attack' && e.characterId === 'npc1').length;
      hits += events.filter((e) => e.type === 'hit' && e.attackerId === 'npc1').length;
    }
    expect(swings).toBeGreaterThan(20);
    expect(hits / swings).toBeGreaterThan(0.5);
    expect(hits / swings).toBeLessThan(0.95);
  });

  it('backs off now and then during a fight', () => {
    const state = arena({ x: 0, z: 1.4 });
    let backedOff = false;
    for (let i = 0; i < 20 * TICK_RATE && !backedOff; i++) {
      character(state, 'p1').hp = MAX_HP;
      step(state, { p1: IDLE });
      backedOff = character(state, 'npc1').brain.mode === 'retreat' && gap(state, 'p1', 'npc1') > 3;
    }
    expect(backedOff).toBe(true);
  });

  it('runs away when low on hp', () => {
    const state = arena({ x: 0, z: 1.4 });
    const npc1 = character(state, 'npc1');
    let fled = false;
    for (let i = 0; i < 20 * TICK_RATE && !fled; i++) {
      npc1.hp = 20;
      character(state, 'p1').hp = MAX_HP;
      step(state, { p1: IDLE });
      fled = gap(state, 'p1', 'npc1') > 6;
    }
    expect(fled).toBe(true);
  });

  it('gives up on a foe who runs away at full speed', () => {
    const state = arena({ x: 0, z: 5 });
    for (let i = 0; i < 10 * TICK_RATE && character(state, 'npc1').brain.mode !== 'chase'; i++) {
      step(state, { p1: IDLE });
    }
    expect(character(state, 'npc1').brain.mode).toBe('chase');
    // p1 runs straight away; the NPC chases at a lower speed and then lets it go.
    run(state, 12 * TICK_RATE, { p1: { ...IDLE, moveZ: -1 } });
    expect(gap(state, 'p1', 'npc1')).toBeGreaterThan(10);
    expect(character(state, 'npc1').brain.foeId).toBeNull();
  });

  it('leaves a protected character alone', () => {
    const state = arena({ x: 0, z: 4 });
    const p1 = character(state, 'p1');
    let hits = 0;
    for (let i = 0; i < 6 * TICK_RATE; i++) {
      p1.protectedTicks = 10;
      hits += eventsOf(step(state, { p1: IDLE }), 'hit').length;
    }
    expect(hits).toBe(0);
    expect(character(state, 'npc1').brain.mode).not.toBe('chase');
  });

  it('fetches a coin it sees when nobody is around', () => {
    const state = emptyGame({ npcCount: 1 });
    place(state, 'p1', -50, -50);
    place(state, 'npc1', 0, 0);
    state.pickups = [{ id: state.nextEntityId, kind: 'coin', position: { x: 5, z: 3 }, amount: 1 }];
    state.nextEntityId += 1;
    const events = run(state, 5 * TICK_RATE, { p1: IDLE });
    expect(eventsOf(events, 'pickup').map((e) => e.characterId)).toEqual(['npc1']);
    expect(character(state, 'npc1').coins).toBe(1);
  });

  it('NPCs fight each other too: everyone is an opponent', () => {
    const state = emptyGame({ npcCount: 2 });
    place(state, 'p1', -50, -50);
    place(state, 'npc1', 0, 0);
    place(state, 'npc2', 3, 3);
    const events = run(state, 10 * TICK_RATE, { p1: IDLE });
    const hits = eventsOf(events, 'hit');
    expect(hits.some((h) => h.attackerId === 'npc1' && h.targetId === 'npc2')).toBe(true);
    expect(hits.some((h) => h.attackerId === 'npc2' && h.targetId === 'npc1')).toBe(true);
  });
});

describe('NPC brains: weapons that shoot', () => {
  /** p1 standing still at the origin (kept at full hp), npc1 with `weaponId` on its brain. */
  function shootout(weaponId: WeaponId, npcAt: { x: number; z: number }, seconds: number) {
    const state = arena(npcAt);
    const npc1 = character(state, 'npc1');
    npc1.inventory = ['sword', weaponId];
    npc1.weaponId = weaponId;
    const shots: number[] = [];
    const gaps: number[] = [];
    let hits = 0;
    for (let i = 0; i < seconds * TICK_RATE; i++) {
      const p1 = character(state, 'p1');
      p1.hp = MAX_HP;
      p1.position = { x: 0, z: 0 };
      const tick = state.tick;
      const events = step(state, { p1: IDLE });
      if (events.some((e) => e.type === 'attack' && e.characterId === 'npc1')) shots.push(tick);
      hits += events.filter((e) => e.type === 'hit' && e.attackerId === 'npc1').length;
      if (shots.length > 0) gaps.push(gap(state, 'p1', 'npc1'));
    }
    return { state, shots, hits, distances: gaps };
  }

  it('keeps its distance and shoots, pausing far longer than the weapon needs', () => {
    const { shots, distances } = shootout('bow', { x: 0, z: 7 }, 30);
    expect(shots.length).toBeGreaterThan(10);
    const pauses = shots.slice(1).map((t, i) => t - (shots[i] ?? 0));
    for (const p of pauses) expect(p).toBeGreaterThanOrEqual(1.2 * TICK_RATE);
    expect(Math.min(...pauses)).toBeGreaterThan(WEAPONS.bow.cooldownTicks);
    // Neither walks up to sword reach nor wanders off out of range.
    expect(Math.min(...distances)).toBeGreaterThan(3);
    expect(Math.max(...distances)).toBeLessThan(WEAPONS.bow.attack.range);
  });

  it('aims imperfectly: about half its shots hit someone standing still', () => {
    const { shots, hits } = shootout('rifle', { x: 0, z: 7 }, 60);
    expect(shots.length).toBeGreaterThan(25);
    expect(hits / shots.length).toBeGreaterThan(0.3);
    expect(hits / shots.length).toBeLessThan(0.8);
  });

  it('backs off from a foe who comes close', () => {
    const { distances } = shootout('wand', { x: 0, z: 2 }, 6);
    expect(Math.max(...distances.slice(-30))).toBeGreaterThan(3.5);
  });

  it('with a bazooka it fires much less often: no one-shot nightmare', () => {
    const { shots } = shootout('bazooka', { x: 0, z: 7 }, 40);
    expect(shots.length).toBeGreaterThan(5);
    const pauses = shots.slice(1).map((t, i) => t - (shots[i] ?? 0));
    for (const p of pauses) expect(p).toBeGreaterThanOrEqual(2.5 * TICK_RATE);
  });

  it('notices someone aiming a weapon that shoots at it from beyond its usual notice radius', () => {
    let noticed = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const weaponId of ['bow', 'sword'] as const) {
        const state = arena({ x: 0, z: 13 });
        state.rng = seed;
        const p1 = character(state, 'p1');
        p1.inventory = weaponId === 'sword' ? ['sword'] : ['sword', weaponId];
        p1.weaponId = weaponId;
        // p1 faces npc1 (+z) and holds still: aiming, not shooting.
        run(state, TICK_RATE, { p1: IDLE });
        const chasing = character(state, 'npc1').brain.mode === 'chase';
        if (weaponId === 'sword') expect(chasing).toBe(false);
        else if (chasing) noticed += 1;
      }
    }
    // It goes for the one aiming at it about three times out of four (ENGAGE_CHANCE).
    expect(noticed).toBeGreaterThanOrEqual(3);
  });
});
