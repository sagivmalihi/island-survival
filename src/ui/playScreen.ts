import type { Character } from '../sim';
import { h } from './dom';
import type { Screen } from './dom';
import { STRINGS } from './strings';

const HEART =
  '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21 C 5 15, 1 11, 1 6.5 C 1 3.4, 3.4 1, 6.5 1 C 8.6 1, 10.6 2.2, 12 4 C 13.4 2.2, 15.4 1, 17.5 1 C 20.6 1, 23 3.4, 23 6.5 C 23 11, 19 15, 12 21 Z"/></svg>';
const COIN =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffd23f" stroke="#c99400" stroke-width="2"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#c99400" stroke-width="2"/></svg>';

export type PlayScreen = Screen & {
  /** Where src/render puts the 3D canvas. */
  stage: HTMLElement;
  /** Where src/input puts the joystick and buttons. */
  controls: HTMLElement;
  /** Refreshes the HUD from the local player's character. Cheap to call every frame. */
  updateHud(player: Character): void;
};

/**
 * The play screen's DOM: a full-screen stage for the canvas, the HUD on top, and a layer
 * for touch controls. It does not know about three.js or input; src/app fills it.
 */
export function createPlayScreen(): PlayScreen {
  const stage = h('div', { className: 'stage', testId: 'stage' });
  const controls = h('div', { className: 'controls' });

  const name = h('span', { className: 'badge-name', testId: 'hud-name' });
  const hearts = h('span', {
    className: 'hearts',
    testId: 'hud-lives',
    attrs: { 'aria-label': STRINGS.hud.lives },
  });
  const coins = h('span', { className: 'coins-count', testId: 'hud-coins' });
  const coinBox = h('span', { className: 'coins', attrs: { 'aria-label': STRINGS.hud.coins } }, coins);
  coinBox.insertAdjacentHTML('afterbegin', COIN);
  const hud = h('div', { className: 'hud' }, h('div', { className: 'player-badge' }, name, hearts, coinBox));

  const element = h(
    'section',
    { className: 'screen play-screen', attrs: { 'data-screen': 'play' } },
    stage,
    hud,
    controls,
  );

  let shown = { name: '', lives: -1, coins: -1 };

  return {
    element,
    stage,
    controls,
    updateHud(player) {
      if (player.name !== shown.name) name.textContent = player.name;
      if (player.lives !== shown.lives) {
        hearts.innerHTML = HEART.repeat(Math.max(0, player.lives));
      }
      if (player.coins !== shown.coins) coins.textContent = String(player.coins);
      shown = { name: player.name, lives: player.lives, coins: player.coins };
    },
    dispose() {
      element.remove();
    },
  };
}
