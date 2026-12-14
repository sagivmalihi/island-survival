import type { Character } from '../sim';
import { h } from './dom';
import type { Screen } from './dom';
import { STRINGS } from './strings';

function cardScreen(
  screenName: string,
  title: string,
  body: string,
  extra: HTMLElement[],
  button: { label: string; testId: string; onClick: () => void },
): Screen {
  const btn = h('button', {
    className: 'big-button',
    testId: button.testId,
    text: button.label,
    attrs: { type: 'button' },
  });
  btn.addEventListener('click', button.onClick);
  const element = h(
    'section',
    { className: `screen message-screen ${screenName}-screen`, attrs: { 'data-screen': screenName } },
    h('div', { className: 'message-card' }, h('h1', { text: title }), h('p', { text: body }), ...extra, btn),
  );
  return {
    element,
    dispose() {
      btn.removeEventListener('click', button.onClick);
      element.remove();
    },
  };
}

/** Shown when the local player has no lives left. */
export function createGameOverScreen(player: Character, onHome: () => void): Screen {
  const stats = h(
    'dl',
    { className: 'stats' },
    h('dt', { text: STRINGS.gameOver.coins }),
    h('dd', { text: String(player.coins) }),
    h('dt', { text: STRINGS.gameOver.knockouts }),
    h('dd', { text: String(player.knockouts) }),
  );
  return cardScreen('gameOver', STRINGS.gameOver.title, STRINGS.gameOver.body, [stats], {
    label: STRINGS.gameOver.home,
    testId: 'home-button',
    onClick: onHome,
  });
}

/** Shown instead of a blank page when the device cannot draw 3D. */
export function createNoWebglScreen(onHome: () => void): Screen {
  return cardScreen('error', STRINGS.errors.noWebglTitle, STRINGS.errors.noWebglBody, [], {
    label: STRINGS.errors.backHome,
    testId: 'home-button',
    onClick: onHome,
  });
}
