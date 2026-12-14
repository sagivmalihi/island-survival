import { describe, expect, it } from 'vitest';
import { shopPrices } from '../../src/app/shopPrices';
import { FREE_OUTFIT_IDS, OUTFIT_IDS, OUTFITS, START_LIVES, WEAPON_IDS, WEAPONS } from '../../src/sim';
import { MAX_LIVES, sameShopItem, shopItemKey, shopView } from '../../src/ui/shopModel';
import type { ShopBuyer, ShopEntry, ShopView } from '../../src/ui/shopModel';

const prices = shopPrices();

function buyer(over: Partial<ShopBuyer> = {}): ShopBuyer {
  return { coins: 0, lives: START_LIVES, inventory: ['sword'], ownedOutfits: ['cat'], ...over };
}

function find(view: ShopView, key: string): ShopEntry {
  const all = [view.life, ...view.weapons, ...view.outfits];
  const e = all.find((x) => x.key === key);
  if (e === undefined) throw new Error(`no ${key}`);
  return e;
}

describe('shop prices', () => {
  it('come from the sim tables (the life from the one adapter constant)', () => {
    for (const id of WEAPON_IDS) expect(prices.weapon[id]).toBe(WEAPONS[id].price);
    for (const id of OUTFIT_IDS) expect(prices.outfit[id]).toBe(OUTFITS[id].price);
    expect(prices.life).toBeGreaterThan(0);
  });
});

describe('shop view', () => {
  it('lists every weapon in tier order and only the outfits that cost coins', () => {
    const view = shopView(buyer(), prices);
    expect(view.weapons.map((e) => e.key)).toEqual(WEAPON_IDS.map((id) => `weapon-${id}`));
    const tiers = view.weapons.map((e) => (e.item.kind === 'weapon' ? WEAPONS[e.item.weaponId].tier : 0));
    expect(tiers).toEqual([...tiers].sort((a, b) => a - b));
    expect(view.outfits).toHaveLength(OUTFIT_IDS.length - FREE_OUTFIT_IDS.length);
    for (const e of view.outfits) expect(e.price).toBeGreaterThan(0);
    expect(view.weapons.map((e) => e.name)).toEqual(WEAPON_IDS.map((id) => WEAPONS[id].nameHe));
  });

  it('at 0 coins: nothing can be bought, and each item says how many coins are missing', () => {
    const view = shopView(buyer(), prices);
    expect(view.canBuyAny).toBe(false);
    expect(find(view, 'weapon-sword').state).toBe('owned');
    for (const id of WEAPON_IDS.filter((w) => w !== 'sword')) {
      expect(find(view, `weapon-${id}`)).toMatchObject({ state: 'poor', missing: WEAPONS[id].price });
    }
    expect(find(view, 'outfit-princess')).toMatchObject({ state: 'poor', missing: OUTFITS.princess.price });
  });

  it('can buy what the coins cover, and counts what is still missing for the rest', () => {
    const view = shopView(buyer({ coins: 30 }), prices);
    expect(find(view, 'weapon-hammer')).toMatchObject({ state: 'buy', missing: 0 });
    expect(find(view, 'weapon-bow')).toMatchObject({ state: 'buy', missing: 0 });
    expect(find(view, 'weapon-wand')).toMatchObject({ state: 'poor', missing: WEAPONS.wand.price - 30 });
    expect(find(view, 'outfit-bunny').state).toBe('buy');
    expect(find(view, 'outfit-lion')).toMatchObject({ state: 'poor', missing: OUTFITS.lion.price - 30 });
    expect(view.canBuyAny).toBe(true);
    // Exactly the price is enough.
    expect(find(shopView(buyer({ coins: WEAPONS.rifle.price }), prices), 'weapon-rifle').state).toBe('buy');
    expect(find(shopView(buyer({ coins: WEAPONS.rifle.price - 1 }), prices), 'weapon-rifle')).toMatchObject({
      state: 'poor',
      missing: 1,
    });
  });

  it('marks owned weapons and outfits as owned, however many coins there are', () => {
    const view = shopView(
      buyer({ coins: 999, inventory: ['sword', 'bow'], ownedOutfits: ['cat', 'panda'] }),
      prices,
    );
    expect(find(view, 'weapon-bow').state).toBe('owned');
    expect(find(view, 'outfit-panda').state).toBe('owned');
    expect(find(view, 'weapon-bazooka').state).toBe('buy');
  });

  it('sells a life only below 3 hearts', () => {
    expect(MAX_LIVES).toBe(3);
    const rich = 999;
    expect(shopView(buyer({ coins: rich, lives: 3 }), prices).life.state).toBe('full');
    expect(shopView(buyer({ coins: rich, lives: 4 }), prices).life.state).toBe('full');
    expect(shopView(buyer({ coins: rich, lives: 2 }), prices).life).toMatchObject({
      state: 'buy',
      price: prices.life,
    });
    expect(shopView(buyer({ coins: prices.life - 5, lives: 1 }), prices).life).toMatchObject({
      state: 'poor',
      missing: 5,
    });
  });

  it('shows a badge only when something can really be bought', () => {
    // Enough for a life, but all hearts are full and nothing else is that cheap.
    const cheapest = Math.min(
      ...WEAPON_IDS.map((id) => WEAPONS[id].price).filter((p) => p > 0),
      ...OUTFIT_IDS.map((id) => OUTFITS[id].price).filter((p) => p > 0),
    );
    expect(shopView(buyer({ coins: cheapest - 1 }), prices).canBuyAny).toBe(false);
    expect(shopView(buyer({ coins: cheapest }), prices).canBuyAny).toBe(true);
    expect(shopView(buyer({ coins: prices.life, lives: 2 }), prices).canBuyAny).toBe(true);
  });

  it('never shows negative or fractional coins', () => {
    expect(shopView(buyer({ coins: -4 }), prices).coins).toBe(0);
    expect(shopView(buyer({ coins: 7.9 }), prices).coins).toBe(7);
  });
});

describe('shop items', () => {
  it('have stable keys and compare by what they are', () => {
    expect(shopItemKey({ kind: 'life' })).toBe('life');
    expect(shopItemKey({ kind: 'weapon', weaponId: 'bow' })).toBe('weapon-bow');
    expect(shopItemKey({ kind: 'outfit', outfitId: 'fox' })).toBe('outfit-fox');
    expect(sameShopItem({ kind: 'weapon', weaponId: 'bow' }, { kind: 'weapon', weaponId: 'bow' })).toBe(true);
    expect(sameShopItem({ kind: 'weapon', weaponId: 'bow' }, { kind: 'weapon', weaponId: 'wand' })).toBe(
      false,
    );
    expect(sameShopItem({ kind: 'life' }, { kind: 'outfit', outfitId: 'fox' })).toBe(false);
  });
});
