/**
 * Instant actions from the Intent: buying in the shop (Intent.buy), switching weapons
 * (Intent.equip) and teleporting (Intent.teleportTo). The sim is the authority: anything it
 * refuses changes nothing and sends no event.
 */
import { describe, expect, it } from 'vitest';
import {
  CHARACTER_RADIUS,
  EQUIP_DELAY_TICKS,
  HIT_STUN_TICKS,
  LIFE_PRICE,
  OUTFITS,
  RESPAWN_TICKS,
  START_LIVES,
  TELEPORT_COOLDOWN_TICKS,
  WEAPONS,
  cloneState,
  idleIntent,
  step,
} from '../../src/sim';
import type { GameState, Intent, ShopItem, Vec2, WeaponId } from '../../src/sim';
import { isFree } from '../../src/sim/collision';
import { assertInvariants } from './invariants';
import { IDLE, SWING, character, emptyGame, eventsOf, newGame, place, run } from './helpers';

function buying(item: ShopItem): Intent {
  return { ...idleIntent(), buy: item };
}

function equipping(weaponId: WeaponId): Intent {
  return { ...idleIntent(), equip: weaponId };
}

function teleportingTo(to: Vec2): Intent {
  return { ...idleIntent(), teleportTo: to };
}

/** The game after one tick of p1 sending `intent`, and that tick's events. */
function once(state: GameState, intent: Intent) {
  const events = step(state, { p1: intent });
  assertInvariants(state);
  return events;
}

/** A refused action: nothing changes but the clock, and no event is sent. */
function expectRefused(state: GameState, intent: Intent): void {
  const control = cloneState(state);
  const events = step(state, { p1: intent });
  step(control, { p1: IDLE });
  expect(events).toEqual([]);
  expect(state).toStrictEqual(control);
}

describe('the shop: a life', () => {
  it('buys back a life when one was lost: coins down by LIFE_PRICE, one more life', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.lives = START_LIVES - 1;
    p1.coins = LIFE_PRICE + 3;
    const events = once(state, buying({ kind: 'life' }));
    expect(events).toEqual([
      { type: 'purchase', characterId: 'p1', item: { kind: 'life' }, cost: LIFE_PRICE },
    ]);
    expect(p1.lives).toBe(START_LIVES);
    expect(p1.coins).toBe(3);
  });

  it('is refused with all lives', () => {
    const state = emptyGame();
    character(state, 'p1').coins = 500;
    expectRefused(state, buying({ kind: 'life' }));
  });

  it('is refused one coin short', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.lives = 1;
    p1.coins = LIFE_PRICE - 1;
    expectRefused(state, buying({ kind: 'life' }));
  });

  it('is refused while knocked out (a knocked-out character ignores its Intent)', () => {
    const state = emptyGame();
    Object.assign(character(state, 'p1'), {
      alive: false,
      hp: 0,
      lives: 1,
      respawnTicks: RESPAWN_TICKS,
      coins: 99,
    });
    expectRefused(state, buying({ kind: 'life' }));
  });
});

describe('the shop: a weapon', () => {
  it('buys a better weapon: owned and in hand at once, purchase then weaponGained', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.coins = WEAPONS.rifle.price;
    const events = once(state, buying({ kind: 'weapon', weaponId: 'rifle' }));
    expect(events).toEqual([
      {
        type: 'purchase',
        characterId: 'p1',
        item: { kind: 'weapon', weaponId: 'rifle' },
        cost: WEAPONS.rifle.price,
      },
      { type: 'weaponGained', characterId: 'p1', weaponId: 'rifle', equipped: true },
    ]);
    expect(p1).toMatchObject({ coins: 0, weaponId: 'rifle', inventory: ['sword', 'rifle'] });
  });

  it('buys a weaker one than the one in hand: owned, the better one stays in hand', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.inventory = ['sword', 'bazooka'];
    p1.weaponId = 'bazooka';
    p1.coins = 100;
    const events = once(state, buying({ kind: 'weapon', weaponId: 'bow' }));
    expect(eventsOf(events, 'weaponGained')).toEqual([
      { type: 'weaponGained', characterId: 'p1', weaponId: 'bow', equipped: false },
    ]);
    expect(p1).toMatchObject({ coins: 100 - WEAPONS.bow.price, weaponId: 'bazooka' });
    expect(p1.inventory).toEqual(['sword', 'bazooka', 'bow']);
  });

  it('is refused when already owned', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.inventory = ['sword', 'wand'];
    p1.coins = 500;
    expectRefused(state, buying({ kind: 'weapon', weaponId: 'wand' }));
  });

  it('is refused one coin short', () => {
    const state = emptyGame();
    character(state, 'p1').coins = WEAPONS.bazooka.price - 1;
    expectRefused(state, buying({ kind: 'weapon', weaponId: 'bazooka' }));
  });

  it('never sells the sword (everyone has one)', () => {
    expect(WEAPONS.sword.price).toBe(0);
    const state = emptyGame();
    character(state, 'p1').inventory = ['sword'];
    expectRefused(state, buying({ kind: 'weapon', weaponId: 'sword' }));
  });

  it('works during hit-stun (a tap on the shop is never lost to a hit)', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.coins = 50;
    p1.stunTicks = HIT_STUN_TICKS;
    p1.knockback = { x: 1, z: 0 };
    expect(eventsOf(once(state, buying({ kind: 'weapon', weaponId: 'hammer' })), 'purchase')).toHaveLength(1);
  });
});

describe('the shop: an outfit', () => {
  it('buys an outfit: owned and worn at once', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.coins = OUTFITS.lion.price + 1;
    const events = once(state, buying({ kind: 'outfit', outfitId: 'lion' }));
    expect(events).toEqual([
      {
        type: 'purchase',
        characterId: 'p1',
        item: { kind: 'outfit', outfitId: 'lion' },
        cost: OUTFITS.lion.price,
      },
    ]);
    expect(p1).toMatchObject({ coins: 1, outfitId: 'lion', ownedOutfits: ['dress', 'lion'] });
  });

  it('is refused when already owned (even when not worn)', () => {
    const state = newGame({
      npcCount: 0,
      players: [{ name: 'א', outfitId: 'dress', ownedOutfits: ['ninja'] }],
    });
    character(state, 'p1').coins = 500;
    expectRefused(state, buying({ kind: 'outfit', outfitId: 'ninja' }));
  });

  it('is refused one coin short', () => {
    const state = emptyGame();
    character(state, 'p1').coins = OUTFITS.superhero.price - 1;
    expectRefused(state, buying({ kind: 'outfit', outfitId: 'superhero' }));
  });

  it('never sells a free outfit, owned or not: every player has the free ones', () => {
    // A player set up with only the outfit it wears (the app normally passes every free one).
    const state = emptyGame();
    const p1 = character(state, 'p1');
    expect(OUTFITS.unicorn.price).toBe(0);
    expect(p1.ownedOutfits).not.toContain('unicorn');
    p1.coins = 10;
    expectRefused(state, buying({ kind: 'outfit', outfitId: 'unicorn' }));
    // Owned already: refused as well.
    p1.ownedOutfits.push('cat');
    expectRefused(state, buying({ kind: 'outfit', outfitId: 'cat' }));
    // Even with no coins at all (a price of 0 is not a purchase).
    p1.coins = 0;
    expectRefused(state, buying({ kind: 'outfit', outfitId: 'wolf' }));
  });
});

describe('switching weapons (Intent.equip)', () => {
  it('switches to an owned weapon, with an equip event', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.inventory = ['sword', 'bow', 'rifle'];
    p1.weaponId = 'rifle';
    const events = once(state, equipping('bow'));
    expect(events).toEqual([{ type: 'equip', characterId: 'p1', weaponId: 'bow' }]);
    expect(p1.weaponId).toBe('bow');
  });

  it('the new weapon is ready after EQUIP_DELAY_TICKS, and the next attack uses it', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.inventory = ['sword', 'hammer'];
    once(state, equipping('hammer'));
    const attacks: number[] = [];
    for (let t = 1; t <= EQUIP_DELAY_TICKS; t++) {
      if (eventsOf(step(state, { p1: SWING }), 'attack').length > 0) attacks.push(t);
    }
    expect(attacks).toEqual([EQUIP_DELAY_TICKS]);
    expect(p1.cooldownTicks).toBe(WEAPONS.hammer.cooldownTicks);
  });

  it('never shortens a cooldown already running (no faster bazooka by switching)', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    p1.inventory = ['sword', 'bazooka'];
    p1.weaponId = 'bazooka';
    once(state, SWING);
    const left = p1.cooldownTicks;
    expect(left).toBeGreaterThan(EQUIP_DELAY_TICKS);
    once(state, equipping('sword'));
    once(state, equipping('bazooka'));
    expect(p1.cooldownTicks).toBe(left - 2);
  });

  it('is ignored for a weapon not owned, and for the one in hand', () => {
    const state = emptyGame();
    expectRefused(state, equipping('rifle'));
    expectRefused(state, equipping('sword'));
  });
});

describe('teleport (Intent.teleportTo)', () => {
  function withTeleport(): GameState {
    const state = emptyGame();
    character(state, 'p1').hasTeleport = true;
    return state;
  }

  it('does nothing without the teleport item', () => {
    expectRefused(emptyGame(), teleportingTo({ x: 10, z: 10 }));
  });

  it('sends the character to the point, then the cooldown starts', () => {
    const state = withTeleport();
    const p1 = character(state, 'p1');
    const events = once(state, teleportingTo({ x: 20, z: -15 }));
    expect(events).toEqual([
      { type: 'teleport', characterId: 'p1', from: { x: 0, z: 0 }, to: { x: 20, z: -15 } },
    ]);
    expect(p1.position).toEqual({ x: 20, z: -15 });
    expect(p1.teleportCooldownTicks).toBe(TELEPORT_COOLDOWN_TICKS);
    expect(p1.hasTeleport).toBe(true);
  });

  it('works again exactly TELEPORT_COOLDOWN_TICKS later, not before', () => {
    const state = withTeleport();
    once(state, teleportingTo({ x: 20, z: 0 }));
    const jumps: number[] = [];
    for (let t = 1; t <= TELEPORT_COOLDOWN_TICKS; t++) {
      if (
        eventsOf(step(state, { p1: teleportingTo({ x: t % 2 === 0 ? 5 : -5, z: 0 }) }), 'teleport').length > 0
      ) {
        jumps.push(t);
      }
    }
    expect(jumps).toEqual([TELEPORT_COOLDOWN_TICKS]);
  });

  it('keeps the point inside the world', () => {
    const state = withTeleport();
    const b = state.world.bounds;
    once(state, teleportingTo({ x: b.maxX + 30, z: b.minZ - 5 }));
    expect(character(state, 'p1').position).toEqual({
      x: b.maxX - CHARACTER_RADIUS,
      z: b.minZ + CHARACTER_RADIUS,
    });
  });

  it('a point inside an obstacle moves to the nearest free spot', () => {
    const state = withTeleport();
    state.world.obstacles = [
      { kind: 'box', x: 10, z: 10, halfWidth: 3, halfDepth: 1, height: 2, look: 'building' },
      { kind: 'circle', x: -10, z: 0, radius: 1, height: 5, look: 'tree' },
    ];
    // Inside the box, nearer its top side (z = 11).
    once(state, teleportingTo({ x: 9, z: 10.7 }));
    const p1 = character(state, 'p1');
    expect(p1.position.x).toBeCloseTo(9, 9);
    expect(p1.position.z).toBeCloseTo(11 + CHARACTER_RADIUS, 9);
    run(state, TELEPORT_COOLDOWN_TICKS, { p1: IDLE });
    // Right on the tree's centre: out along +x, deterministically.
    once(state, teleportingTo({ x: -10, z: 0 }));
    expect(p1.position.x).toBeCloseTo(-10 + 1 + CHARACTER_RADIUS, 9);
    expect(isFree(p1.position, CHARACTER_RADIUS, state.world)).toBe(true);
  });

  it('lands on a free spot in a real forest wherever the tap is', () => {
    const state = newGame({ npcCount: 0, seed: 5 });
    const p1 = character(state, 'p1');
    p1.hasTeleport = true;
    for (const o of state.world.obstacles.slice(0, 20)) {
      p1.teleportCooldownTicks = 0;
      const events = once(state, teleportingTo({ x: o.x, z: o.z }));
      expect(eventsOf(events, 'teleport')).toHaveLength(1);
      expect(isFree(p1.position, CHARACTER_RADIUS, state.world)).toBe(true);
    }
  });

  it('arriving ends any knock-back', () => {
    const state = withTeleport();
    const p1 = character(state, 'p1');
    p1.stunTicks = HIT_STUN_TICKS;
    p1.knockback = { x: 4, z: 0 };
    once(state, teleportingTo({ x: -20, z: 0 }));
    expect(p1).toMatchObject({ stunTicks: 0, knockback: { x: 0, z: 0 }, position: { x: -20, z: 0 } });
  });

  it('picking up the teleport item makes it work; a second one stays on the ground', () => {
    const state = emptyGame();
    const p1 = character(state, 'p1');
    state.pickups = [{ id: state.nextEntityId, kind: 'teleport', position: { x: 0, z: 0 } }];
    state.nextEntityId += 1;
    expect(eventsOf(once(state, teleportingTo({ x: 30, z: 30 })), 'teleport')).toEqual([]);
    expect(p1.hasTeleport).toBe(true);
    expect(eventsOf(once(state, teleportingTo({ x: 30, z: 30 })), 'teleport')).toHaveLength(1);
    const second = { id: state.nextEntityId, kind: 'teleport' as const, position: { x: 30, z: 30 } };
    state.pickups = [second];
    state.nextEntityId += 1;
    expect(eventsOf(once(state, IDLE), 'pickup')).toEqual([]);
    expect(state.pickups).toEqual([second]);
  });

  it('is kept across a lost life', () => {
    const state = withTeleport();
    place(state, 'p1', 0, 0);
    const p1 = character(state, 'p1');
    Object.assign(p1, { alive: false, hp: 0, lives: 2, respawnTicks: 1 });
    once(state, IDLE);
    expect(p1.alive).toBe(true);
    expect(p1.hasTeleport).toBe(true);
  });
});
