/**
 * How a game ends on this device: when the local player loses the last life, the play screen
 * stays up for GAME_OVER_DELAY_TICKS more ticks (the sim keeps running, the player's input is
 * ignored) so the child sees the last poof, the empty hearts and "נגמרו החיים!", and only then
 * comes the game-over card. Pure, unit-tested in tests/app/app.test.ts.
 */
import { TICK_RATE } from '../sim';

/** Seconds of game time between losing the last life and the game-over card. */
export const GAME_OVER_DELAY_SECONDS = 2.5;

/** The same delay, in sim ticks (counted in ticks, so it follows the game, not the wall clock). */
export const GAME_OVER_DELAY_TICKS = Math.round(GAME_OVER_DELAY_SECONDS * TICK_RATE);

/**
 * - `playing`: the game goes on, input counts.
 * - `ending`: the last life is gone; `ticksLeft` more ticks run, with no input.
 * - `over`: time for the game-over card; no more ticks.
 */
export type GameEnd = { phase: 'playing' } | { phase: 'ending'; ticksLeft: number } | { phase: 'over' };

export const PLAYING: GameEnd = { phase: 'playing' };

/** The phase after one more tick ran; `lostLastLife`: that tick ended the game for this player. */
export function afterTick(end: GameEnd, lostLastLife: boolean, delayTicks = GAME_OVER_DELAY_TICKS): GameEnd {
  switch (end.phase) {
    case 'playing':
      if (!lostLastLife) return end;
      return delayTicks > 0 ? { phase: 'ending', ticksLeft: delayTicks } : { phase: 'over' };
    case 'ending':
      return end.ticksLeft > 1 ? { phase: 'ending', ticksLeft: end.ticksLeft - 1 } : { phase: 'over' };
    case 'over':
      return end;
  }
}

/** True while the player's input (stick, attack, shop, weapon bar, teleport) still counts. */
export function takesInput(end: GameEnd): boolean {
  return end.phase === 'playing';
}

/** True while ticks should still run. */
export function stillRunning(end: GameEnd): boolean {
  return end.phase !== 'over';
}
