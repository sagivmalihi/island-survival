import { DEFAULT_FACE_URL, ISLAND_ART } from './art';
import { art, faceImage, h, listeners } from './dom';
import type { Screen } from './dom';
import { STRINGS } from './strings';

/** Longest name a player can type, in characters. */
export const MAX_NAME_LENGTH = 12;

export type HomeScreenOptions = {
  /** The saved name ('' on a first visit): a returning player is greeted by name. */
  name: string;
  selfie: string | null;
  onStart: () => void;
};

/** The first screen: the title, a drawing and one big start button. */
export function createHomeScreen(options: HomeScreenOptions): Screen {
  const on = listeners();
  const startButton = h('button', {
    className: 'big-button start-button',
    testId: 'start-button',
    text: STRINGS.home.start,
    attrs: { type: 'button' },
  });
  on.on(startButton, 'click', () => {
    options.onStart();
  });

  const card = h(
    'div',
    { className: 'home-card' },
    art(ISLAND_ART, 'home-art-wrap'),
    h('h1', { className: 'game-title', text: STRINGS.gameTitle }),
    h('p', { className: 'home-tagline', text: STRINGS.home.tagline }),
  );
  if (options.name !== '') {
    card.append(
      h(
        'p',
        { className: 'home-hello', testId: 'home-hello' },
        faceImage(options.selfie ?? DEFAULT_FACE_URL, 'home-hello-face', ''),
        h('span', { text: STRINGS.home.hello(options.name) }),
      ),
    );
  }
  card.append(startButton);

  const element = h('section', { className: 'screen home-screen', attrs: { 'data-screen': 'home' } }, card);
  return {
    element,
    dispose() {
      on.removeAll();
      element.remove();
    },
  };
}
