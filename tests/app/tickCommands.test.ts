import { describe, expect, it } from 'vitest';
import { createTickCommands } from '../../src/app/tickCommands';
import { createGame, idleIntent, sanitizeIntent, step } from '../../src/sim';
import type { GameEvent, Intent, ShopItem } from '../../src/sim';

const BOW: ShopItem = { kind: 'weapon', weaponId: 'bow' };
const purchase = (item: ShopItem, characterId = 'p1', cost = 25): GameEvent => ({
  type: 'purchase',
  characterId,
  item,
  cost,
});

/** Runs `n` ticks' worth of apply() and returns the Intents that went out. */
function ticks(commands: ReturnType<typeof createTickCommands>, n: number): Intent[] {
  return Array.from({ length: n }, () => commands.apply(idleIntent()));
}

describe('one-tick commands', () => {
  it('sends a weapon switch with the next tick only', () => {
    const c = createTickCommands();
    c.equip('bow');
    const [first, second] = ticks(c, 2);
    expect(first?.equip).toBe('bow');
    expect(second?.equip).toBeNull();
  });

  it('keeps the last switch asked for before the tick', () => {
    const c = createTickCommands();
    c.equip('bow');
    c.equip('wand');
    expect(c.apply(idleIntent()).equip).toBe('wand');
  });

  it('sends a teleport target once, as a copy', () => {
    const c = createTickCommands();
    const target = { x: 3, z: -4 };
    c.teleportTo(target);
    target.x = 99;
    const [first, second] = ticks(c, 2);
    expect(first?.teleportTo).toEqual({ x: 3, z: -4 });
    expect(second?.teleportTo).toBeNull();
  });

  it('keeps what the devices asked for (moving, attacking) and adds to it', () => {
    const c = createTickCommands();
    c.equip('hammer');
    const out = c.apply({ ...idleIntent(), moveX: 0.5, attack: true });
    expect(out).toMatchObject({ moveX: 0.5, attack: true, equip: 'hammer', buy: null, teleportTo: null });
  });
});

describe('purchase flow', () => {
  it('sends the purchase with exactly one tick', () => {
    const c = createTickCommands();
    expect(c.purchaseStatus()).toBe('idle');
    expect(c.buy(BOW)).toBe(true);
    expect(c.purchaseStatus()).toBe('queued');
    const [first, second, third] = ticks(c, 3);
    expect(first?.buy).toEqual(BOW);
    expect(second?.buy).toBeNull();
    expect(third?.buy).toBeNull();
  });

  it('waits for the sim: bought only when the purchase event comes', () => {
    const c = createTickCommands();
    c.buy(BOW);
    // Nothing is decided before the tick that carries it has run.
    expect(c.settle([purchase(BOW)], 'p1')).toBeNull();
    c.apply(idleIntent());
    expect(c.purchaseStatus()).toBe('sent');
    expect(c.settle([{ type: 'coin', characterId: 'p1', amount: 1 }, purchase(BOW)], 'p1')).toEqual({
      kind: 'bought',
      item: BOW,
      cost: 25,
    });
    expect(c.purchaseStatus()).toBe('idle');
  });

  it('is refused when the tick ends without a purchase event for this player', () => {
    const c = createTickCommands();
    c.buy(BOW);
    c.apply(idleIntent());
    // Someone else's purchase is not ours.
    expect(c.settle([purchase(BOW, 'p2')], 'p1')).toEqual({ kind: 'refused', item: BOW });
    expect(c.purchaseStatus()).toBe('idle');
    // Later ticks have nothing to settle.
    expect(c.settle([], 'p1')).toBeNull();
  });

  it('takes one purchase at a time, so a double tap never buys twice', () => {
    const c = createTickCommands();
    expect(c.buy(BOW)).toBe(true);
    expect(c.buy({ kind: 'life' })).toBe(false);
    c.apply(idleIntent());
    expect(c.buy({ kind: 'life' })).toBe(false);
    c.settle([], 'p1');
    expect(c.buy({ kind: 'life' })).toBe(true);
    expect(c.apply(idleIntent()).buy).toEqual({ kind: 'life' });
  });

  it('goes into a real step() as a valid Intent', () => {
    const state = createGame({
      seed: 1,
      worldId: 'nature',
      players: [{ name: 'א', outfitId: 'cat', ownedOutfits: ['cat'] }],
      npcCount: 0,
    });
    const c = createTickCommands();
    c.buy({ kind: 'outfit', outfitId: 'fox' });
    c.equip('sword');
    c.teleportTo({ x: 1, z: 2 });
    const intent = c.apply(idleIntent());
    // step() keeps these fields (an unknown id would become null).
    expect(sanitizeIntent(intent)).toMatchObject({
      buy: { kind: 'outfit', outfitId: 'fox' },
      equip: 'sword',
      teleportTo: { x: 1, z: 2 },
    });
    const events = step(state, { p1: intent });
    // Whatever the sim decides, the flow settles: bought if it said so, refused otherwise.
    const outcome = c.settle(events, 'p1');
    const bought = events.some((e) => e.type === 'purchase' && e.characterId === 'p1');
    expect(outcome?.kind).toBe(bought ? 'bought' : 'refused');
  });
});
