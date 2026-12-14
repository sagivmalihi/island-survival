import { DEFAULT_FACE_URL, ICONS } from './art';
import { art, faceImage, h, listeners } from './dom';
import type { Screen } from './dom';
import { STRINGS } from './strings';

function cardScreen(
  screenName: string,
  content: HTMLElement[],
  button: { label: string; testId: string; onClick: () => void },
): Screen {
  const on = listeners();
  const btn = h('button', {
    className: 'big-button',
    testId: button.testId,
    text: button.label,
    attrs: { type: 'button' },
  });
  on.on(btn, 'click', button.onClick);
  const element = h(
    'section',
    { className: `screen message-screen ${screenName}-screen`, attrs: { 'data-screen': screenName } },
    h('div', { className: 'message-card' }, ...content, btn),
  );
  return {
    element,
    dispose() {
      on.removeAll();
      element.remove();
    },
  };
}

export type GameOverSummary = {
  name: string;
  selfie: string | null;
  coins: number;
  knockouts: number;
};

function stat(icon: string, value: number, label: string, testId: string): HTMLElement {
  return h(
    'div',
    { className: 'stat' },
    art(icon, 'stat-icon'),
    h('b', { className: 'stat-value', testId, text: String(value) }),
    h('span', { className: 'stat-label', text: label }),
  );
}

/** Shown when the local player has no lives left. */
export function createGameOverScreen(summary: GameOverSummary, onHome: () => void): Screen {
  return cardScreen(
    'gameOver',
    [
      h('h1', { text: STRINGS.gameOver.title }),
      h(
        'p',
        { className: 'player-tag' },
        faceImage(summary.selfie ?? DEFAULT_FACE_URL, 'player-tag-face', ''),
        h('span', { className: 'player-tag-name', text: summary.name }),
      ),
      h(
        'div',
        { className: 'stats' },
        stat(ICONS.star, summary.knockouts, STRINGS.gameOver.knockouts, 'gameover-knockouts'),
        stat(ICONS.coin, summary.coins, STRINGS.gameOver.coins, 'gameover-coins'),
      ),
      h('p', { text: STRINGS.gameOver.body }),
      h('p', { className: 'message-small', text: STRINGS.gameOver.keeps }),
    ],
    { label: STRINGS.gameOver.home, testId: 'home-button', onClick: onHome },
  );
}

/** Shown instead of a blank page when the device cannot draw 3D. */
export function createNoWebglScreen(onHome: () => void): Screen {
  return cardScreen(
    'error',
    [h('h1', { text: STRINGS.errors.noWebglTitle }), h('p', { text: STRINGS.errors.noWebglBody })],
    { label: STRINGS.errors.backHome, testId: 'home-button', onClick: onHome },
  );
}

/**
 * "Turn the screen" notice. Always in the page; CSS shows it only on a small screen held
 * upright, over everything else.
 */
export function createRotateOverlay(): HTMLElement {
  return h(
    'div',
    { className: 'rotate-overlay', testId: 'rotate-overlay', attrs: { 'aria-live': 'polite' } },
    art(ICONS.rotate, 'rotate-icon'),
    h('p', { className: 'rotate-title', text: STRINGS.rotate.title }),
    h('p', { className: 'rotate-body', text: STRINGS.rotate.body }),
  );
}
