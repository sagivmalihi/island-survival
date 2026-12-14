import { describe, expect, it } from 'vitest';
import { TICK_RATE, cloneState, decideIntent, step } from '../../src/sim';
import { character, newGame, run, scriptedIntent } from './helpers';

describe('NPC brains', () => {
  it('produce a valid Intent for every NPC', () => {
    const state = newGame({ npcCount: 6 });
    for (let t = 0; t < 300; t++) {
      for (const c of state.characters) {
        const intent = decideIntent(state, c.id);
        expect(Number.isFinite(intent.moveX)).toBe(true);
        expect(Number.isFinite(intent.moveZ)).toBe(true);
        expect(Math.hypot(intent.moveX, intent.moveZ)).toBeLessThanOrEqual(1);
        expect(intent.teleportTo).toBeNull();
      }
      step(state, {});
    }
  });

  it('make NPCs wander when step() gets no intent for them', () => {
    const state = newGame({ npcCount: 4 });
    const starts = state.characters.map((c) => ({ ...c.position }));
    run(state, 3 * TICK_RATE, { p1: scriptedIntent(0) });
    state.characters.forEach((c, i) => {
      const s = starts[i];
      if (s === undefined) throw new Error('missing start');
      expect(Math.hypot(c.position.x - s.x, c.position.z - s.z)).toBeGreaterThan(1);
    });
  });

  it('also drive a player character that sent no intent (no special case for humans)', () => {
    const state = newGame({ npcCount: 0 });
    const p = character(state, 'p1');
    run(state, 3 * TICK_RATE, {});
    expect(Math.hypot(p.position.x, p.position.z)).toBeGreaterThan(1);
  });

  it('a player and an NPC given the same intents behave the same', () => {
    const base = newGame({ npcCount: 1 });
    const npc = character(base, 'npc1');
    const player = character(base, 'p1');
    // Put both in the same spot in two copies that differ only in kind.
    npc.position = { ...player.position };
    npc.facing = player.facing;
    const asNpc = cloneState(base);
    const asPlayer = cloneState(base);
    character(asPlayer, 'npc1').kind = 'player';
    for (let t = 0; t < 200; t++) {
      const intents = { p1: scriptedIntent(t), npc1: scriptedIntent(t + 7) };
      step(asNpc, intents);
      step(asPlayer, intents);
    }
    const a = character(asNpc, 'npc1');
    const b = character(asPlayer, 'npc1');
    expect({ ...b, kind: 'npc' }).toStrictEqual(a);
  });
});
