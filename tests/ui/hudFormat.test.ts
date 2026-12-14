import { describe, expect, it } from 'vitest';
import { MAX_HP, START_LIVES, TICK_RATE, createGame } from '../../src/sim';
import type { GameEvent } from '../../src/sim';
import { heartSlots, hpFraction, hpLevel, messageForEvents, respawnSeconds } from '../../src/ui/hudFormat';
import { STRINGS, ltr } from '../../src/ui/strings';

describe('hp bar', () => {
  it('is a 0..1 fraction, clamped', () => {
    expect(hpFraction(MAX_HP, MAX_HP)).toBe(1);
    expect(hpFraction(50, 100)).toBe(0.5);
    expect(hpFraction(-10, 100)).toBe(0);
    expect(hpFraction(150, 100)).toBe(1);
    expect(hpFraction(Number.NaN, 100)).toBe(0);
    expect(hpFraction(50, 0)).toBe(0);
  });

  it('goes green, then yellow, then red', () => {
    expect(hpLevel(1)).toBe('high');
    expect(hpLevel(0.61)).toBe('high');
    expect(hpLevel(0.6)).toBe('mid');
    expect(hpLevel(0.31)).toBe('mid');
    expect(hpLevel(0.3)).toBe('low');
    expect(hpLevel(0)).toBe('low');
  });
});

describe('hearts', () => {
  it('shows lost lives as empty hearts', () => {
    expect(heartSlots(3, START_LIVES)).toEqual([true, true, true]);
    expect(heartSlots(1, START_LIVES)).toEqual([true, false, false]);
    expect(heartSlots(0, START_LIVES)).toEqual([false, false, false]);
  });

  it('shows extra (bought) lives too', () => {
    expect(heartSlots(5, START_LIVES)).toEqual([true, true, true, true, true]);
  });

  it('never breaks on odd values', () => {
    expect(heartSlots(-2, 3)).toEqual([false, false, false]);
    expect(heartSlots(2.7, 3)).toEqual([true, true, false]);
  });
});

describe('respawn countdown', () => {
  it('counts whole seconds, rounded up, never 0 while waiting', () => {
    expect(respawnSeconds(3 * TICK_RATE, TICK_RATE)).toBe(3);
    expect(respawnSeconds(3 * TICK_RATE - 1, TICK_RATE)).toBe(3);
    expect(respawnSeconds(TICK_RATE + 1, TICK_RATE)).toBe(2);
    expect(respawnSeconds(1, TICK_RATE)).toBe(1);
    expect(respawnSeconds(0, TICK_RATE)).toBe(0);
  });
});

describe('messages', () => {
  const state = createGame({
    seed: 5,
    worldId: 'nature',
    players: [{ name: 'אריאל', outfitId: 'cat', ownedOutfits: ['cat'] }],
    npcCount: 2,
  });
  const npcName = state.characters[1]?.name ?? '';
  const msg = (events: GameEvent[]) => messageForEvents(events, 'p1', state.characters);

  it('cheers when the player knocks someone out, with the coins earned', () => {
    expect(
      msg([
        { type: 'hit', attackerId: 'p1', targetId: 'npc1', damage: 25 },
        { type: 'knockout', attackerId: 'p1', targetId: 'npc1' },
        { type: 'coin', characterId: 'p1', amount: 10 },
      ]),
    ).toEqual({ tone: 'win', text: STRINGS.toasts.knockout(npcName), detail: STRINGS.toasts.coins(10) });
  });

  it('shows coins picked up, added up over the tick', () => {
    expect(
      msg([
        { type: 'coin', characterId: 'p1', amount: 1 },
        { type: 'coin', characterId: 'p1', amount: 2 },
      ]),
    ).toEqual({ tone: 'coins', text: STRINGS.toasts.coins(3), detail: null });
  });

  it('says what was found, and welcomes the player back', () => {
    expect(
      msg([
        {
          type: 'pickup',
          characterId: 'p1',
          pickup: { id: 1, kind: 'weapon', position: { x: 0, z: 0 }, weaponId: 'sword' },
        },
      ]),
    ).toEqual({
      tone: 'info',
      text: STRINGS.toasts.weapon('חרב'),
      detail: null,
    });
    expect(
      msg([
        { type: 'pickup', characterId: 'p1', pickup: { id: 2, kind: 'teleport', position: { x: 0, z: 0 } } },
      ]),
    ).toEqual({ tone: 'hint', text: STRINGS.toasts.teleport, detail: STRINGS.toasts.teleportHint });
    expect(msg([{ type: 'respawn', characterId: 'p1' }])?.text).toBe(STRINGS.toasts.respawn);
  });

  it('says "found" for a weapon from the ground and "got" for one won in a fight', () => {
    expect(STRINGS.toasts.weaponGained('קשת')).toBe('קיבלת קשת!');
    expect(msg([{ type: 'weaponGained', characterId: 'p1', weaponId: 'bow', equipped: true }])).toEqual({
      tone: 'info',
      text: STRINGS.toasts.weaponGained('קשת'),
      detail: null,
    });
    // A pickup that also gives the weapon: one message, "found".
    expect(
      msg([
        {
          type: 'pickup',
          characterId: 'p1',
          pickup: { id: 3, kind: 'weapon', position: { x: 0, z: 0 }, weaponId: 'rifle' },
        },
        { type: 'weaponGained', characterId: 'p1', weaponId: 'rifle', equipped: true },
      ])?.text,
    ).toBe(STRINGS.toasts.weapon('רובה'));
    expect(msg([{ type: 'weaponGained', characterId: 'npc1', weaponId: 'bow', equipped: true }])).toBeNull();
  });

  it('cheers a purchase: a weapon, an outfit, a life', () => {
    const bought = (item: GameEvent & { type: 'purchase' }): ReturnType<typeof msg> => msg([item]);
    expect(
      bought({
        type: 'purchase',
        characterId: 'p1',
        item: { kind: 'weapon', weaponId: 'bazooka' },
        cost: 80,
      }),
    ).toEqual({ tone: 'win', text: STRINGS.toasts.bought('בזוקה'), detail: null });
    expect(
      bought({ type: 'purchase', characterId: 'p1', item: { kind: 'outfit', outfitId: 'panda' }, cost: 30 })
        ?.text,
    ).toBe(STRINGS.toasts.bought('פנדה'));
    expect(bought({ type: 'purchase', characterId: 'p1', item: { kind: 'life' }, cost: 30 })?.text).toBe(
      STRINGS.toasts.boughtLife,
    );
    expect(bought({ type: 'purchase', characterId: 'npc1', item: { kind: 'life' }, cost: 30 })).toBeNull();
  });

  it('says where a teleport landed the player, and nothing for a weapon switch or a shot', () => {
    expect(
      msg([{ type: 'teleport', characterId: 'p1', from: { x: 0, z: 0 }, to: { x: 5, z: 5 } }])?.text,
    ).toBe(STRINGS.toasts.teleported);
    expect(
      msg([{ type: 'teleport', characterId: 'npc1', from: { x: 0, z: 0 }, to: { x: 5, z: 5 } }]),
    ).toBeNull();
    expect(msg([{ type: 'equip', characterId: 'p1', weaponId: 'bow' }])).toBeNull();
    expect(
      msg([
        { type: 'projectileHit', position: { x: 0, z: 0 }, weaponId: 'bow', targetId: null },
        { type: 'explosion', position: { x: 0, z: 0 }, radius: 2, weaponId: 'bazooka' },
      ]),
    ).toBeNull();
  });

  it('stays quiet about other characters and about plain attacks', () => {
    expect(msg([])).toBeNull();
    expect(msg([{ type: 'attack', characterId: 'p1', weaponId: 'sword' }])).toBeNull();
    expect(msg([{ type: 'knockout', attackerId: 'npc1', targetId: 'npc2' }])).toBeNull();
    expect(msg([{ type: 'coin', characterId: 'npc1', amount: 5 }])).toBeNull();
    expect(msg([{ type: 'respawn', characterId: 'npc1' }])).toBeNull();
    // Being knocked out has its own overlay, not a message.
    expect(msg([{ type: 'knockout', attackerId: 'npc1', targetId: 'p1' }])).toBeNull();
  });
});

describe('Hebrew text', () => {
  it('keeps "+5" in one piece, left to right, inside a right-to-left sentence', () => {
    expect(ltr('+5')).toBe('⁦+5⁩');
    expect(STRINGS.toasts.coins(5)).toBe('⁦+5⁩ מטבעות');
    expect(STRINGS.toasts.coins(1)).toBe('⁦+1⁩ מטבע');
  });

  it('has no English and no Latin letters in the interface text', () => {
    const texts: string[] = [];
    const collect = (value: unknown): void => {
      if (typeof value === 'string') texts.push(value);
      else if (typeof value === 'function') texts.push(String((value as (x: unknown) => unknown)('X')));
      else if (typeof value === 'object' && value !== null) Object.values(value).forEach(collect);
    };
    collect(STRINGS);
    for (const text of texts) expect(text.replace(/X/g, '')).not.toMatch(/[A-Za-z]/);
  });
});
