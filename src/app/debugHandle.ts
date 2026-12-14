import type { GameState } from '../sim';
import type { ScreenName } from './screens';

/**
 * `window.__island`: a read-only peek into the running game for tests and debugging.
 * Shipped in production on purpose (the e2e test runs against the production build).
 *
 *   window.__island.screen()    -> 'home' | 'selfie' | 'outfit' | 'world' | 'play' | 'gameOver' | 'error'
 *   window.__island.getState()  -> a deep copy of the current GameState, or null when no
 *                                  game is running. Changing the copy changes nothing.
 *   window.__island.paused()    -> true while the pause dialog is open in a game.
 */
export type IslandDebugHandle = {
  getState(): GameState | null;
  screen(): ScreenName;
  paused(): boolean;
};

export function installDebugHandle(target: Window, handle: IslandDebugHandle): void {
  Object.defineProperty(target, '__island', { value: Object.freeze(handle), configurable: true });
}
