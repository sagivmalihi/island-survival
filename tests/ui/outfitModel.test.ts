import { describe, expect, it } from 'vitest';
import { shopPrices } from '../../src/app/shopPrices';
import { FREE_OUTFIT_IDS, OUTFIT_IDS, OUTFITS } from '../../src/sim';
import { OUTFIT_ART } from '../../src/ui/art';
import { canWearOutfit, outfitCards } from '../../src/ui/outfitModel';

const prices = shopPrices().outfit;

describe('outfit screen cards', () => {
  it('has a card for every outfit, free ones first', () => {
    const cards = outfitCards([...FREE_OUTFIT_IDS], prices);
    expect(cards.map((c) => c.id)).toEqual([...OUTFIT_IDS]);
    expect(cards).toHaveLength(17);
    expect(cards.slice(0, FREE_OUTFIT_IDS.length).every((c) => c.price === 0)).toBe(true);
  });

  it('opens the free ones and locks the priced ones, with their price', () => {
    const cards = outfitCards([...FREE_OUTFIT_IDS], prices);
    for (const c of cards) {
      expect(c.locked).toBe(OUTFITS[c.id].price > 0);
      expect(c.price).toBe(OUTFITS[c.id].price);
      expect(c.name).toBe(OUTFITS[c.id].nameHe);
    }
  });

  it('opens an outfit once it is bought', () => {
    const cards = outfitCards([...FREE_OUTFIT_IDS, 'panda', 'princess'], prices);
    const locked = cards.filter((c) => c.locked).map((c) => c.id);
    expect(locked).not.toContain('panda');
    expect(locked).not.toContain('princess');
    expect(locked).toContain('lion');
    expect(canWearOutfit('panda', ['panda'], prices)).toBe(true);
    expect(canWearOutfit('lion', ['panda'], prices)).toBe(false);
    // A free outfit can always be worn, even if a list forgot it.
    expect(canWearOutfit('cat', [], prices)).toBe(true);
  });

  it('draws every outfit with its own card art', () => {
    const drawings = OUTFIT_IDS.map((id) => OUTFIT_ART[id]);
    expect(new Set(drawings).size).toBe(OUTFIT_IDS.length);
    for (const d of drawings) expect(d).toMatch(/^<svg[^>]*viewBox="0 0 120 120"/);
  });
});
