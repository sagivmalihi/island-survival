/**
 * Outfit picker: big drawn cards in two groups (people, animals), a preview of the chosen
 * outfit and the player's badge. Outfits are cosmetic only.
 *
 * Every outfit has a card. Free ones and ones bought in the shop can be picked; the others are
 * locked: they show their price, and tapping one previews it with a line saying it is bought
 * in the shop during a game. "Continue" always goes on with the last outfit that was picked.
 *
 * The preview box (`previewSlot`, data-testid="outfit-preview") shows a drawing until app code
 * mounts a 3D canvas into it:
 *   screen.previewSlot.append(canvas)   // the drawing hides itself (CSS :has(canvas))
 * and follows the cards through `onPreview`.
 */
import type { OutfitId } from '../sim';
import type { OutfitKind } from '../sim';
import { DEFAULT_FACE_URL, ICONS, OUTFIT_ART } from './art';
import { art, backButton, faceImage, h, listeners, nextButton, setupHeader } from './dom';
import type { Screen } from './dom';
import { outfitCards } from './outfitModel';
import type { OutfitCard } from './outfitModel';
import { STRINGS } from './strings';

export type OutfitScreenOptions = {
  name: string;
  selfie: string | null;
  /** The outfit picked so far. Must be one the player can wear. */
  selected: OutfitId;
  /** Outfits the player owns: the free ones and the ones bought. */
  owned: readonly OutfitId[];
  /** Shop price of every outfit (0 = free), from src/app/shopPrices.ts. */
  prices: Readonly<Record<OutfitId, number>>;
  /** A card was tapped (a locked one too, and the same one again): show it in the preview. */
  onPreview: (outfit: OutfitId) => void;
  /** An outfit the player can wear was picked. */
  onSelect: (outfit: OutfitId) => void;
  onBack: () => void;
  onNext: (outfit: OutfitId) => void;
};

export type OutfitScreen = Screen & {
  /** The preview box. App code may mount a 3D canvas in it. */
  previewSlot: HTMLElement;
};

const GROUPS: readonly { kind: OutfitKind; title: string }[] = [
  { kind: 'human', title: STRINGS.outfit.people },
  { kind: 'animal', title: STRINGS.outfit.animals },
];

function priceChip(price: number): HTMLElement {
  return h(
    'span',
    { className: 'price-chip', attrs: { 'aria-hidden': 'true' } },
    art(ICONS.coin),
    h('b', { text: String(price) }),
  );
}

export function createOutfitScreen(options: OutfitScreenOptions): OutfitScreen {
  const on = listeners();
  const all = outfitCards(options.owned, options.prices);
  const byId = new Map<OutfitId, OutfitCard>(all.map((c) => [c.id, c]));
  let selected = byId.get(options.selected)?.locked === false ? options.selected : null;
  /** What the preview shows: the selected outfit, or a locked one being looked at. */
  let previewed: OutfitId = options.selected;

  const fallback = art(OUTFIT_ART[previewed], 'outfit-preview-fallback');
  const previewSlot = h('div', { className: 'outfit-preview', testId: 'outfit-preview' }, fallback);
  const previewName = h('p', { className: 'outfit-preview-name', testId: 'outfit-preview-name' });
  const lockedNote = h(
    'p',
    { className: 'outfit-locked-note', testId: 'outfit-locked-note', attrs: { role: 'status' } },
    art(ICONS.lock, 'icon outfit-locked-lock'),
    h('span', { text: STRINGS.outfit.lockedNote }),
  );
  const tag = h(
    'p',
    { className: 'player-tag' },
    faceImage(options.selfie ?? DEFAULT_FACE_URL, 'player-tag-face', ''),
    h('span', { className: 'player-tag-name', text: options.name }),
  );

  const cards = new Map<OutfitId, HTMLButtonElement>();
  const groups = GROUPS.map((group) => {
    const grid = h('div', { className: 'choice-grid outfit-grid' });
    for (const card of all) {
      if (card.kind !== group.kind) continue;
      const id = card.id;
      const button = h(
        'button',
        {
          className: `choice-card outfit-card${card.locked ? ' locked' : ''}`,
          testId: `outfit-${id}`,
          attrs: { type: 'button' },
        },
        art(OUTFIT_ART[id], 'choice-art'),
        h('span', { className: 'choice-name', text: card.name }),
        art(ICONS.check, 'choice-check'),
      );
      if (card.locked) {
        button.dataset.locked = 'true';
        button.setAttribute('aria-label', `${card.name}: ${STRINGS.outfit.lockedLabel(card.price)}`);
        button.append(priceChip(card.price), art(ICONS.lock, 'choice-lock'));
      }
      on.on(button, 'click', () => {
        previewed = id;
        if (!card.locked) selected = id;
        render();
        options.onPreview(id);
        if (!card.locked) options.onSelect(id);
      });
      cards.set(id, button);
      grid.append(button);
    }
    return h(
      'section',
      { className: 'outfit-group', attrs: { 'aria-label': group.title } },
      h('h2', { className: 'group-title', text: group.title }),
      grid,
    );
  });

  const next = nextButton();
  // Under the preview (on a phone: the top corner), so the cards get the whole height.
  const stage = h(
    'div',
    { className: 'card outfit-stage' },
    previewSlot,
    previewName,
    lockedNote,
    tag,
    h('div', { className: 'next-row' }, next),
  );
  on.on(next, 'click', () => {
    if (selected !== null) options.onNext(selected);
  });
  const back = backButton();
  on.on(back, 'click', options.onBack);

  const element = h(
    'section',
    { className: 'screen setup-screen outfit-screen', attrs: { 'data-screen': 'outfit' } },
    setupHeader(STRINGS.outfit.title, back),
    h(
      'div',
      { className: 'setup-body outfit-body' },
      stage,
      h(
        'div',
        { className: 'outfit-choices' },
        h('div', { className: 'outfit-scroll', testId: 'outfit-scroll' }, ...groups),
      ),
    ),
  );

  function render(): void {
    for (const [id, card] of cards) {
      const isSelected = id === selected;
      card.classList.toggle('selected', isSelected);
      card.classList.toggle('previewing', id === previewed && !isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
    }
    const locked = byId.get(previewed)?.locked ?? false;
    // Trusted static markup from src/ui/art.ts.
    fallback.innerHTML = OUTFIT_ART[previewed];
    previewName.replaceChildren(h('span', { text: byId.get(previewed)?.name ?? '' }));
    if (locked) previewName.append(priceChip(options.prices[previewed]));
    lockedNote.hidden = !locked;
    previewSlot.dataset.outfit = previewed;
    previewSlot.classList.toggle('locked', locked);
    next.disabled = selected === null;
  }
  render();

  return {
    element,
    previewSlot,
    dispose() {
      on.removeAll();
      element.remove();
    },
  };
}
