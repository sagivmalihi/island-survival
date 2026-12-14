/**
 * The big map: the whole island, large, over the paused game. Opened by tapping the corner
 * map (or M on a laptop). With the teleport ready, tapping a point on it jumps there; without
 * the item it is just for looking. Taps outside the playable area do nothing.
 */
import type { CharacterId, GameState, Vec2 } from '../sim';
import { ICONS } from './art';
import { art, h, listeners } from './dom';
import { MAP_SYMBOLS, createMinimap } from './minimap';
import { STRINGS } from './strings';

export type BigMapMode = 'look' | 'teleport';

export type BigMap = {
  element: HTMLElement;
  /** Shows the map, drawn for `state`. */
  open(mode: BigMapMode, state: GameState, localId: CharacterId): void;
  close(): void;
  isOpen(): boolean;
  /** Redraws while open (cheap: it skips work when the tick has not changed). */
  update(state: GameState, localId: CharacterId): void;
  dispose(): void;
};

export type BigMapOptions = {
  /** A point inside the playable area was tapped in teleport mode. The map closes itself. */
  onTeleport: (point: Vec2) => void;
  /** The close button or the backdrop was tapped. */
  onClose: () => void;
};

/** A tiny drawing for the legend, in the same colours as the map's marks. */
function swatch(kind: 'me' | 'opponent' | 'coin' | 'weapon' | 'teleport'): string {
  const c = MAP_SYMBOLS;
  const body: Record<typeof kind, string> = {
    me: `<path d="M10 2 L 16 16 L 10 13 L 4 16 Z" fill="${c.me}" stroke="${c.meEdge}" stroke-width="2" stroke-linejoin="round"/>`,
    opponent: `<circle cx="10" cy="10" r="6.5" fill="${c.npc}" stroke="${c.dotEdge}" stroke-width="2"/>`,
    coin: `<circle cx="10" cy="10" r="5" fill="${c.coin}" stroke="${c.coinEdge}" stroke-width="2"/>`,
    weapon: `<path d="M10 2.5 L 17.5 10 L 10 17.5 L 2.5 10 Z" fill="${c.weapon}" stroke="${c.dotEdge}" stroke-width="2" stroke-linejoin="round"/>`,
    teleport: `<circle cx="10" cy="10" r="7.5" fill="${c.teleportEdge}" stroke="${c.dotEdge}" stroke-width="1.8"/><circle cx="10" cy="10" r="4.4" fill="${c.teleport}"/>`,
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" aria-hidden="true">${body[kind]}</svg>`;
}

export function createBigMap(options: BigMapOptions): BigMap {
  const on = listeners();
  const map = createMinimap('big');
  const hint = h('p', { className: 'big-map-hint', testId: 'big-map-hint' });
  const legend = h(
    'ul',
    { className: 'big-map-legend', testId: 'big-map-legend' },
    ...(
      [
        ['me', STRINGS.bigMap.me],
        ['opponent', STRINGS.bigMap.opponents],
        ['coin', STRINGS.bigMap.coins],
        ['weapon', STRINGS.bigMap.weapons],
        ['teleport', STRINGS.bigMap.teleport],
      ] as const
    ).map(([kind, label]) => h('li', {}, art(swatch(kind), 'legend-swatch'), h('span', { text: label }))),
  );
  const close = h(
    'button',
    { className: 'pill-button close-button', testId: 'big-map-close', attrs: { type: 'button' } },
    art(ICONS.close),
    h('span', { className: 'button-label', text: STRINGS.bigMap.close }),
  );
  const side = h(
    'div',
    { className: 'big-map-side' },
    h('h2', { className: 'overlay-title', text: STRINGS.bigMap.title, attrs: { id: 'big-map-title' } }),
    hint,
    legend,
    close,
  );
  const panel = h(
    'div',
    {
      className: 'big-map-panel',
      attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'big-map-title' },
    },
    map.element,
    side,
  );
  const element = h('div', { className: 'dialog-backdrop big-map', testId: 'big-map' }, panel);
  element.hidden = true;

  let mode: BigMapMode = 'look';

  on.on(map.canvas, 'click', (e) => {
    if (mode !== 'teleport') return;
    const point = map.clientToWorld(e.clientX, e.clientY);
    if (point === null) return;
    options.onTeleport(point);
  });
  on.on(close, 'click', () => {
    options.onClose();
  });
  on.on(element, 'click', (e) => {
    if (e.target === element) options.onClose();
  });

  return {
    element,
    open(nextMode, state, localId) {
      mode = nextMode;
      element.dataset.mode = mode;
      hint.textContent = mode === 'teleport' ? STRINGS.bigMap.teleportHint : STRINGS.bigMap.lookHint;
      element.hidden = false;
      map.draw(state, localId);
    },
    close() {
      element.hidden = true;
    },
    isOpen: () => !element.hidden,
    update(state, localId) {
      if (!element.hidden) map.draw(state, localId);
    },
    dispose() {
      on.removeAll();
      map.dispose();
      element.remove();
    },
  };
}
