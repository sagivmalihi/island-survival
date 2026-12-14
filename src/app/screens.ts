/**
 * The screen state machine. Every screen change goes through nextScreen(), so an illegal
 * jump (e.g. gameOver -> play) is a bug that throws instead of a half-drawn screen.
 *
 * To add a screen (the shop, for example): add its name to ScreenName, its exits to
 * TRANSITIONS, any new event to ScreenEvent, and a show…() in app.ts.
 *
 * The flow: home -> selfie -> outfit -> world -> play -> gameOver -> home.
 * Every setup screen (selfie, outfit, world) has a back button to the screen before it.
 */

export type ScreenName = 'home' | 'selfie' | 'outfit' | 'world' | 'play' | 'gameOver' | 'error';

export type ScreenEvent =
  /** The big start button on home. */
  | 'start'
  /** "Continue" on a setup screen. */
  | 'next'
  /** The back button on a setup screen. */
  | 'back'
  /** A world was picked: the game starts. */
  | 'play'
  /** The local player lost the last life. */
  | 'gameOver'
  /** Back to the home screen (from a game, game over or an error). */
  | 'home'
  /** Something the game cannot recover from (no WebGL). */
  | 'fatal';

const TRANSITIONS: Record<ScreenName, Partial<Record<ScreenEvent, ScreenName>>> = {
  home: { start: 'selfie' },
  selfie: { next: 'outfit', back: 'home' },
  outfit: { next: 'world', back: 'selfie' },
  world: { play: 'play', back: 'outfit' },
  play: { gameOver: 'gameOver', home: 'home', fatal: 'error' },
  gameOver: { home: 'home' },
  error: { home: 'home' },
};

/** The screen that `event` leads to from `current`, or null if that event is not allowed there. */
export function nextScreen(current: ScreenName, event: ScreenEvent): ScreenName | null {
  return TRANSITIONS[current][event] ?? null;
}

/** Every screen name, for tests. */
export const SCREEN_NAMES = Object.keys(TRANSITIONS) as readonly ScreenName[];
