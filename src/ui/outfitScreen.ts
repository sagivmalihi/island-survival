/**
 * Outfit picker: big drawn cards in two groups (people, animals), a preview of the chosen
 * outfit and the player's badge. Outfits are cosmetic only.
 *
 * The preview box (`previewSlot`, data-testid="outfit-preview") shows a drawing for now.
 * To show the 3D character instead, mount a canvas into it:
 *   screen.previewSlot.append(canvas)   // the drawing hides itself (CSS :has(canvas))
 * and follow the choice through `onSelect`.
 */
import { OUTFIT_IDS, OUTFITS } from '../sim';
import type { OutfitId } from '../sim';
import type { OutfitKind } from '../sim';
import { DEFAULT_FACE_URL, ICONS, OUTFIT_ART } from './art';
import { art, backButton, faceImage, h, listeners, nextButton, setupHeader } from './dom';
import type { Screen } from './dom';
import { STRINGS } from './strings';

export type OutfitScreenOptions = {
  name: string;
  selfie: string | null;
  selected: OutfitId;
  /** Called on every tap of a card (also when the same card is tapped again). */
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

export function createOutfitScreen(options: OutfitScreenOptions): OutfitScreen {
  const on = listeners();
  let selected = options.selected;

  const fallback = art(OUTFIT_ART[selected], 'outfit-preview-fallback');
  const previewSlot = h('div', { className: 'outfit-preview', testId: 'outfit-preview' }, fallback);
  const previewName = h('p', { className: 'outfit-preview-name', testId: 'outfit-preview-name' });
  const tag = h(
    'p',
    { className: 'player-tag' },
    faceImage(options.selfie ?? DEFAULT_FACE_URL, 'player-tag-face', ''),
    h('span', { className: 'player-tag-name', text: options.name }),
  );
  const stage = h('div', { className: 'card outfit-stage' }, previewSlot, previewName, tag);

  const cards = new Map<OutfitId, HTMLButtonElement>();
  const groups = GROUPS.map((group) => {
    const grid = h('div', { className: 'choice-grid outfit-grid' });
    for (const id of OUTFIT_IDS) {
      const def = OUTFITS[id];
      if (def.kind !== group.kind) continue;
      // PHASE2-PLACEHOLDER: only the free outfits for now (UI agent: locked, priced cards).
      if (def.price > 0) continue;
      const card = h(
        'button',
        { className: 'choice-card outfit-card', testId: `outfit-${id}`, attrs: { type: 'button' } },
        art(OUTFIT_ART[id], 'choice-art'),
        h('span', { className: 'choice-name', text: def.nameHe }),
        art(ICONS.check, 'choice-check'),
      );
      on.on(card, 'click', () => {
        selected = id;
        render();
        options.onSelect(id);
      });
      cards.set(id, card);
      grid.append(card);
    }
    return h(
      'section',
      { className: 'outfit-group', attrs: { 'aria-label': group.title } },
      h('h2', { className: 'group-title', text: group.title }),
      grid,
    );
  });

  const next = nextButton();
  on.on(next, 'click', () => {
    options.onNext(selected);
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
      h('div', { className: 'outfit-choices' }, ...groups, h('div', { className: 'next-row' }, next)),
    ),
  );

  function render(): void {
    for (const [id, card] of cards) {
      const isSelected = id === selected;
      card.classList.toggle('selected', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
    }
    // Trusted static markup from src/ui/art.ts.
    fallback.innerHTML = OUTFIT_ART[selected];
    previewName.textContent = OUTFITS[selected].nameHe;
    previewSlot.dataset.outfit = selected;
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
