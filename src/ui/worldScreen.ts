/**
 * World picker: one big drawn card per world. Tapping an open world starts the game there.
 * All three worlds are open. The lock ("בקרוב", dimmed) is kept for a future world that is
 * shown before it is ready: set its WORLD_OPEN line to false.
 */
import { WORLD_IDS, WORLDS } from '../sim';
import type { WorldId } from '../sim';
import { ICONS, WORLD_ART } from './art';
import { art, backButton, h, listeners, setupHeader, shake } from './dom';
import type { Screen } from './dom';
import { STRINGS } from './strings';

/**
 * Which worlds can be played. To open a world, set it to true: that is the whole change.
 * (A new world in WORLDS fails typecheck here until it gets a line.)
 */
export const WORLD_OPEN: Record<WorldId, boolean> = {
  nature: true,
  underwater: true,
  city: true,
};

export type WorldScreenOptions = {
  /** Whether a world can be picked. Normally WORLD_OPEN; the app may open more (?world=). */
  isOpen: (world: WorldId) => boolean;
  onPick: (world: WorldId) => void;
  onBack: () => void;
};

export function createWorldScreen(options: WorldScreenOptions): Screen {
  const on = listeners();
  const notice = h('p', { className: 'world-notice', testId: 'world-notice', attrs: { role: 'status' } });
  notice.hidden = true;

  const cards = WORLD_IDS.map((id) => {
    const open = options.isOpen(id);
    const card = h(
      'button',
      {
        className: `world-card${open ? '' : ' locked'}`,
        testId: `world-${id}`,
        attrs: { type: 'button' },
      },
      art(WORLD_ART[id], 'world-art-wrap'),
      h('span', { className: 'world-name', text: WORLDS[id].nameHe }),
    );
    if (!open) {
      card.append(
        h(
          'span',
          { className: 'world-lock' },
          art(ICONS.lock),
          h('span', { className: 'world-soon', text: STRINGS.world.soon }),
        ),
      );
    }
    on.on(card, 'click', () => {
      if (open) {
        options.onPick(id);
        return;
      }
      notice.hidden = false;
      notice.textContent = STRINGS.world.locked;
      shake(card);
    });
    return card;
  });

  const back = backButton();
  on.on(back, 'click', options.onBack);

  const element = h(
    'section',
    { className: 'screen setup-screen world-screen', attrs: { 'data-screen': 'world' } },
    setupHeader(STRINGS.world.title, back),
    h(
      'div',
      { className: 'setup-body world-body' },
      h('div', { className: 'world-cards' }, ...cards),
      notice,
    ),
  );

  return {
    element,
    dispose() {
      on.removeAll();
      element.remove();
    },
  };
}
