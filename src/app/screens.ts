/**
 * The screen state machine. Every screen change goes through nextScreen(), so an illegal
 * jump (e.g. gameOver -> play) is a bug that throws instead of a half-drawn screen.
 *
 * To add a screen (selfie, outfit, world picker, shop): add its name to ScreenName, its
 * exits to TRANSITIONS, any new event to ScreenEvent, and a show…() in app.ts.
 * Planned flow: home -> selfie -> outfit -> world -> play -> gameOver -> home.
 */

export type ScreenName = 'home' | 'play' | 'gameOver' | 'error';

export type ScreenEvent = 'start' | 'gameOver' | 'home' | 'fatal';

const TRANSITIONS: Record<ScreenName, Partial<Record<ScreenEvent, ScreenName>>> = {
  home: { start: 'play' },
  play: { gameOver: 'gameOver', home: 'home', fatal: 'error' },
  gameOver: { home: 'home' },
  error: { home: 'home' },
};

/** The screen that `event` leads to from `current`, or null if that event is not allowed there. */
export function nextScreen(current: ScreenName, event: ScreenEvent): ScreenName | null {
  return TRANSITIONS[current][event] ?? null;
}
