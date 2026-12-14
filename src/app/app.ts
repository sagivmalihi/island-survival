import { cloneState } from '../sim';
import type { Character } from '../sim';
import { createGameOverScreen, createHomeScreen, createNoWebglScreen, createPlayScreen } from '../ui';
import type { Screen } from '../ui';
import { installDebugHandle } from './debugHandle';
import { readLaunchOptions } from './launchOptions';
import { startPlaySession } from './playSession';
import type { PlaySession } from './playSession';
import { nextScreen } from './screens';
import type { ScreenEvent, ScreenName } from './screens';
import { loadPlayerName, savePlayerName } from './storage';

/** Starts the game in `root`. Owns the current screen and the running play session. */
export function startApp(root: HTMLElement, win: Window): void {
  const launch = readLaunchOptions(win.location.search);
  let screen: ScreenName = 'home';
  let mounted: Screen | null = null;
  let session: PlaySession | null = null;

  const go = (event: ScreenEvent, mount: () => Screen): void => {
    const next = nextScreen(screen, event);
    if (next === null) throw new Error(`Screen change "${event}" is not allowed from "${screen}"`);
    session?.dispose();
    session = null;
    mounted?.dispose();
    screen = next;
    mounted = mount();
    root.append(mounted.element);
    root.dataset.screen = screen;
  };

  const showHome = (event: ScreenEvent): void => {
    go(event, () => createHomeScreen({ initialName: loadPlayerName(), onStart: showPlay }));
  };

  const showGameOver = (player: Character): void => {
    go('gameOver', () =>
      createGameOverScreen(player, () => {
        showHome('home');
      }),
    );
  };

  const showNoWebgl = (): void => {
    go('fatal', () =>
      createNoWebglScreen(() => {
        showHome('home');
      }),
    );
  };

  function showPlay(name: string): void {
    savePlayerName(name);
    const playScreen = createPlayScreen();
    go('start', () => playScreen);
    const started = startPlaySession(playScreen, {
      playerName: name,
      seed: launch.seed ?? Math.floor(Math.random() * 2 ** 31),
      worldId: launch.worldId ?? 'nature',
      onGameOver: showGameOver,
    });
    if (started === null) {
      showNoWebgl();
      return;
    }
    session = started;
  }

  // Long-press menus and pinch-zoom get in the way of play on iPad.
  root.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });
  win.document.addEventListener('gesturestart', (e) => {
    e.preventDefault();
  });

  installDebugHandle(win, {
    getState: () => (session === null ? null : cloneState(session.state)),
    screen: () => screen,
  });

  mounted = createHomeScreen({ initialName: loadPlayerName(), onStart: showPlay });
  root.append(mounted.element);
  root.dataset.screen = screen;
}
