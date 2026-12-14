import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, cloneState, deserialize, serialize, step } from '../../src/sim';
import type { GameState } from '../../src/sim';
import { newGame, scriptedIntent } from './helpers';

/** Plays `ticks` ticks: p1 follows the script, everyone else is driven by the AI. */
function play(state: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    step(state, { p1: scriptedIntent(state.tick) });
  }
}

describe('determinism', () => {
  it('same seed + same intents => identical state after many ticks', () => {
    const a = newGame({ seed: 42, npcCount: 5 });
    const b = newGame({ seed: 42, npcCount: 5 });
    play(a, 900);
    play(b, 900);
    expect(serialize(a)).toBe(serialize(b));
    expect(a).toStrictEqual(b);
    // Sanity: the game actually did something.
    expect(a.tick).toBe(900);
    expect(a.characters.every((c) => c.position.x !== 0 || c.position.z !== 0)).toBe(true);
  });

  it('a different seed gives a different game', () => {
    const a = newGame({ seed: 42 });
    const b = newGame({ seed: 43 });
    play(a, 100);
    play(b, 100);
    expect(serialize(a)).not.toBe(serialize(b));
  });
});

describe('serialize / deserialize', () => {
  it('round-trips a game mid-play exactly', () => {
    const state = newGame({ npcCount: 4 });
    play(state, 250);
    const copy = deserialize(serialize(state));
    expect(copy).toStrictEqual(state);
  });

  it('a restored copy keeps playing exactly like the original', () => {
    const original = newGame({ npcCount: 4 });
    play(original, 250);
    const restored = deserialize(serialize(original));
    play(original, 500);
    play(restored, 500);
    expect(restored).toStrictEqual(original);
  });

  it('state survives plain JSON (no undefined, NaN, Maps or classes inside)', () => {
    const state = newGame();
    play(state, 120);
    const viaJson: unknown = JSON.parse(JSON.stringify(state));
    expect(viaJson).toStrictEqual(state);
  });

  it('cloneState makes an independent deep copy', () => {
    const state = newGame();
    const copy = cloneState(state);
    play(copy, 30);
    expect(copy.tick).toBe(30);
    expect(state.tick).toBe(0);
  });

  it('rejects text that is not a GameState of this schema version', () => {
    expect(() => deserialize('[]')).toThrow(/not an object/);
    expect(() => deserialize('{"schemaVersion": 999}')).toThrow(/schemaVersion/);
    const broken: unknown = { ...JSON.parse(serialize(newGame())), characters: 'nope' };
    expect(() => deserialize(JSON.stringify(broken))).toThrow(/characters/);
    expect(SCHEMA_VERSION).toBe(3);
  });
});
