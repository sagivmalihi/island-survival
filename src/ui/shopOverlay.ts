/**
 * The shop, over the paused game: a life, the weapons and the outfits that cost coins, each
 * with its price. What cannot be bought is greyed out and says why (owned, all hearts full,
 * or how many coins are missing).
 *
 * Buying only asks: `onBuy(item)` sends `Intent.buy` with the next tick, and the shop waits
 * (every card off, "רגע…") until src/app reports how it went with `settled()`. Coins and
 * "יש לך" always come from the state, never from the tap.
 */
import type { ShopItem } from '../sim';
import { ICONS, OUTFIT_ART, WEAPON_ICONS } from './art';
import { art, h, listeners, pop } from './dom';
import { shopView } from './shopModel';
import type { ShopBuyer, ShopEntry, ShopPrices, ShopView } from './shopModel';
import { STRINGS } from './strings';

export type ShopOverlay = {
  element: HTMLElement;
  open(player: ShopBuyer): void;
  close(): void;
  isOpen(): boolean;
  /** Refreshes the cards from the player (coins, owned, lives). Cheap when nothing changed. */
  update(player: ShopBuyer): void;
  /** The purchase asked for is over: bought (the state already shows it) or refused. */
  settled(outcome: 'bought' | 'refused'): void;
  dispose(): void;
};

export type ShopOverlayOptions = {
  prices: ShopPrices;
  /** Asks to buy `item`. False if it was not taken (another purchase is under way). */
  onBuy: (item: ShopItem) => boolean;
  onClose: () => void;
};

type Card = { entry: ShopEntry; button: HTMLButtonElement; footer: HTMLElement };

function artFor(item: ShopItem): string {
  switch (item.kind) {
    case 'life':
      return ICONS.heart;
    case 'weapon':
      return WEAPON_ICONS[item.weaponId];
    case 'outfit':
      return OUTFIT_ART[item.outfitId];
  }
}

function priceChip(price: number): HTMLElement {
  return h('span', { className: 'price-chip' }, art(ICONS.coin), h('b', { text: String(price) }));
}

export function createShopOverlay(options: ShopOverlayOptions): ShopOverlay {
  const on = listeners();
  const coins = h('b', { className: 'hud-count', testId: 'shop-coins' });
  const note = h('p', { className: 'shop-note', testId: 'shop-note', attrs: { role: 'status' } });
  note.hidden = true;
  const close = h(
    'button',
    { className: 'pill-button close-button', testId: 'shop-close', attrs: { type: 'button' } },
    art(ICONS.close),
    h('span', { className: 'button-label', text: STRINGS.shop.close }),
  );

  const cards = new Map<string, Card>();
  let waitingFor: string | null = null;
  let lastView: ShopView | null = null;
  let lastKey = '';

  const makeCard = (entry: ShopEntry, name: string, className: string): HTMLButtonElement => {
    const footer = h('span', { className: 'shop-card-footer' });
    const button = h(
      'button',
      { className: `shop-card ${className}`, testId: `shop-${entry.key}`, attrs: { type: 'button' } },
      art(artFor(entry.item), 'shop-card-art'),
      h('span', { className: 'shop-card-name', text: name }),
      footer,
    );
    on.on(button, 'click', () => {
      const card = cards.get(entry.key);
      if (card?.entry.state !== 'buy' || waitingFor !== null) return;
      if (!options.onBuy(card.entry.item)) return;
      waitingFor = entry.key;
      note.hidden = true;
      render(true);
    });
    cards.set(entry.key, { entry, button, footer });
    return button;
  };

  const section = (title: string, className: string, ...children: HTMLElement[]): HTMLElement =>
    h(
      'section',
      { className: `shop-section ${className}`, attrs: { 'aria-label': title } },
      h('h3', { className: 'shop-section-title', text: title }),
      h('div', { className: 'shop-cards' }, ...children),
    );

  // The cards are built once, from a player with nothing; render() keeps them in step.
  const blank = shopView({ coins: 0, lives: 0, inventory: [], ownedOutfits: [] }, options.prices);
  const lifeSection = section(
    STRINGS.shop.lifeSection,
    'shop-life',
    makeCard(blank.life, STRINGS.shop.lifeName, 'life-card'),
  );
  const weaponSection = section(
    STRINGS.shop.weapons,
    'shop-weapons',
    ...blank.weapons.map((e) => makeCard(e, e.name, 'weapon-card')),
  );
  const outfitSection = section(
    STRINGS.shop.outfits,
    'shop-outfits',
    ...blank.outfits.map((e) => makeCard(e, e.name, 'outfit-card')),
  );

  const header = h(
    'header',
    { className: 'shop-header' },
    h('h2', { className: 'overlay-title', text: STRINGS.shop.title, attrs: { id: 'shop-title' } }),
    h(
      'span',
      { className: 'hud-chip shop-wallet', attrs: { 'aria-label': STRINGS.shop.myCoins } },
      art(ICONS.coin),
      coins,
    ),
    note,
    close,
  );
  const panel = h(
    'div',
    {
      className: 'shop-panel',
      attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'shop-title' },
    },
    header,
    h(
      'div',
      { className: 'shop-body' },
      h('div', { className: 'shop-row' }, lifeSection, weaponSection),
      outfitSection,
    ),
  );
  const element = h('div', { className: 'dialog-backdrop shop', testId: 'shop' }, panel);
  element.hidden = true;

  on.on(close, 'click', () => {
    options.onClose();
  });
  on.on(element, 'click', (e) => {
    if (e.target === element) options.onClose();
  });

  const footerFor = (entry: ShopEntry, waiting: boolean): (Node | string)[] => {
    if (waiting) return [h('span', { className: 'shop-card-status', text: STRINGS.shop.waiting })];
    switch (entry.state) {
      case 'owned':
        return [h('span', { className: 'shop-card-status owned' }, art(ICONS.check), STRINGS.shop.owned)];
      case 'full':
        return [h('span', { className: 'shop-card-status', text: STRINGS.shop.lifeFull })];
      case 'poor':
        return [
          priceChip(entry.price),
          h('span', { className: 'shop-card-missing', text: STRINGS.shop.missing(entry.missing) }),
        ];
      case 'buy':
        return [priceChip(entry.price)];
    }
  };

  /** Draws `lastView` into the cards (forced, or only when something shown changed). */
  function render(force: boolean): void {
    const view = lastView;
    if (view === null) return;
    const all = [view.life, ...view.weapons, ...view.outfits];
    const key = `${String(view.coins)}|${waitingFor ?? ''}|${all.map((e) => `${e.state}${String(e.missing)}`).join(',')}`;
    if (!force && key === lastKey) return;
    lastKey = key;
    if (coins.textContent !== String(view.coins)) coins.textContent = String(view.coins);
    for (const entry of all) {
      const card = cards.get(entry.key);
      if (card === undefined) continue;
      card.entry = entry;
      const waiting = waitingFor === entry.key;
      card.button.dataset.state = waiting ? 'waiting' : entry.state;
      card.button.disabled = entry.state !== 'buy' || waitingFor !== null;
      card.button.setAttribute('aria-disabled', String(card.button.disabled));
      card.footer.replaceChildren(...footerFor(entry, waiting));
    }
  }

  return {
    element,
    open(player) {
      note.hidden = true;
      element.hidden = false;
      lastView = shopView(player, options.prices);
      render(true);
    },
    close() {
      element.hidden = true;
    },
    isOpen: () => !element.hidden,
    update(player) {
      lastView = shopView(player, options.prices);
      if (!element.hidden) render(false);
    },
    settled(outcome) {
      if (waitingFor === null) return;
      const card = cards.get(waitingFor);
      waitingFor = null;
      if (outcome === 'bought' && card !== undefined) pop(card.button);
      if (outcome === 'refused') {
        note.textContent = STRINGS.shop.refused;
        note.hidden = false;
      }
      render(true);
    },
    dispose() {
      on.removeAll();
      element.remove();
    },
  };
}
