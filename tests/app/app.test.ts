import { describe, expect, it } from 'vitest';
import { createFixedStepper } from '../../src/app/fixedStep';
import {
  GAME_OVER_DELAY_SECONDS,
  GAME_OVER_DELAY_TICKS,
  PLAYING,
  afterTick,
  stillRunning,
  takesInput,
} from '../../src/app/gameEnd';
import type { GameEnd } from '../../src/app/gameEnd';
import { readLaunchOptions } from '../../src/app/launchOptions';
import { SCREEN_NAMES, nextScreen } from '../../src/app/screens';
import type { ScreenEvent, ScreenName } from '../../src/app/screens';
import {
  DEFAULT_OUTFIT,
  addBoughtOutfit,
  isLocalGameOver,
  outfitsBought,
  ownedOutfitsForGame,
  wearableOutfit,
} from '../../src/app/sessionRules';
import { shopPrices } from '../../src/app/shopPrices';
import { FREE_OUTFIT_IDS, OUTFIT_IDS, TICK_DT, TICK_RATE, createGame } from '../../src/sim';
import type { GameEvent } from '../../src/sim';

describe('fixed-step loop', () => {
  const make = () => createFixedStepper({ tickSeconds: TICK_DT, maxTicksPerFrame: 5, maxFrameSeconds: 0.25 });

  it('runs no tick on the first frame, then one tick per 1/30 s', () => {
    const s = make();
    expect(s.advance(1000)).toBe(0);
    let ticks = 0;
    for (let f = 1; f <= 60; f++) ticks += s.advance(1000 + (f * 1000) / 60);
    expect(ticks).toBe(30);
  });

  it('runs about 30 ticks per second at 120 Hz too, with alpha in [0, 1)', () => {
    const s = make();
    s.advance(0);
    let ticks = 0;
    for (let f = 1; f <= 240; f++) {
      ticks += s.advance((f * 1000) / 120);
      expect(s.alpha()).toBeGreaterThanOrEqual(0);
      expect(s.alpha()).toBeLessThan(1);
    }
    expect(Math.abs(ticks - 60)).toBeLessThanOrEqual(1);
  });

  it('caps a long pause instead of fast-forwarding through it', () => {
    const s = make();
    s.advance(0);
    expect(s.advance(10_000)).toBe(5);
    expect(s.frameSeconds()).toBe(0.25);
    expect(s.alpha()).toBeLessThan(1);
  });
});

/** Follows events from `start`, failing on the first one that is not allowed. */
function walk(start: ScreenName, events: ScreenEvent[]): ScreenName[] {
  const path: ScreenName[] = [start];
  let current = start;
  for (const event of events) {
    const next = nextScreen(current, event);
    if (next === null) throw new Error(`"${event}" is not allowed from "${current}"`);
    path.push(next);
    current = next;
  }
  return path;
}

describe('screen state machine', () => {
  it('follows home -> selfie -> outfit -> world -> play -> gameOver -> home', () => {
    expect(walk('home', ['start', 'next', 'next', 'play', 'gameOver', 'home'])).toEqual([
      'home',
      'selfie',
      'outfit',
      'world',
      'play',
      'gameOver',
      'home',
    ]);
  });

  it('has a back button on every setup screen, each going to the screen before', () => {
    expect(nextScreen('selfie', 'back')).toBe('home');
    expect(nextScreen('outfit', 'back')).toBe('selfie');
    expect(nextScreen('world', 'back')).toBe('outfit');
  });

  it('lets a player leave a game for home (pause -> leave)', () => {
    expect(nextScreen('play', 'home')).toBe('home');
  });

  it('refuses jumps that make no sense', () => {
    expect(nextScreen('home', 'gameOver')).toBeNull();
    expect(nextScreen('home', 'play')).toBeNull();
    expect(nextScreen('selfie', 'play')).toBeNull();
    expect(nextScreen('outfit', 'play')).toBeNull();
    expect(nextScreen('gameOver', 'start')).toBeNull();
    expect(nextScreen('gameOver', 'play')).toBeNull();
    expect(nextScreen('gameOver', 'back')).toBeNull();
    expect(nextScreen('play', 'back')).toBeNull();
    expect(nextScreen('error', 'start')).toBeNull();
  });

  it('can always get from an error back home', () => {
    expect(nextScreen('play', 'fatal')).toBe('error');
    expect(nextScreen('error', 'home')).toBe('home');
  });

  it('reaches every screen from home, and home from every screen', () => {
    const events: ScreenEvent[] = ['start', 'next', 'back', 'play', 'gameOver', 'home', 'fatal'];
    const reachable = new Set<ScreenName>(['home']);
    let grew = true;
    while (grew) {
      grew = false;
      for (const from of [...reachable]) {
        for (const e of events) {
          const to = nextScreen(from, e);
          if (to !== null && !reachable.has(to)) {
            reachable.add(to);
            grew = true;
          }
        }
      }
    }
    expect([...reachable].sort()).toEqual([...SCREEN_NAMES].sort());
    for (const name of SCREEN_NAMES) {
      const seen = new Set<ScreenName>([name]);
      const queue = [name];
      while (queue.length > 0) {
        const from = queue.shift();
        if (from === undefined) break;
        for (const e of events) {
          const to = nextScreen(from, e);
          if (to !== null && !seen.has(to)) {
            seen.add(to);
            queue.push(to);
          }
        }
      }
      expect(seen.has('home')).toBe(true);
    }
  });
});

describe('game over', () => {
  const over = (id: string): GameEvent => ({ type: 'gameOver', characterId: id });

  it('ends the game only for the player on this device', () => {
    expect(isLocalGameOver([over('p1')], 'p1')).toBe(true);
    expect(isLocalGameOver([over('npc2')], 'p1')).toBe(false);
    expect(isLocalGameOver([], 'p1')).toBe(false);
    expect(
      isLocalGameOver([{ type: 'knockout', attackerId: 'npc1', targetId: 'p1' }, over('npc1')], 'p1'),
    ).toBe(false);
  });

  it('a new game after a game over starts from zero: no coins, no knock-outs, only the sword', () => {
    // The app keeps only the profile (name, selfie, outfit) and builds the next game with
    // createGame(), so nothing from the old GameState can leak into the new one.
    const next = createGame({
      seed: 3,
      worldId: 'nature',
      players: [{ name: 'אריאל', outfitId: 'cat', ownedOutfits: ['cat'] }],
      npcCount: 3,
    });
    const me = next.characters[0];
    expect(me).toMatchObject({
      name: 'אריאל',
      outfitId: 'cat',
      coins: 0,
      knockouts: 0,
      inventory: ['sword'],
    });
    expect(me?.lives).toBe(3);
  });

  it('starts first-time players in an outfit that exists', () => {
    expect(OUTFIT_IDS).toContain(DEFAULT_OUTFIT);
  });
});

describe('the last knock-out', () => {
  /** Runs ticks until the game-over card is due; `lostAt`: the tick (from 1) that loses the last life. */
  function ticksUntilOver(lostAt: number, delay?: number): { ticks: number; inputAfter: number } {
    let end: GameEnd = PLAYING;
    let inputAfter = 0;
    for (let tick = 1; tick < 10_000; tick++) {
      end = delay === undefined ? afterTick(end, tick === lostAt) : afterTick(end, tick === lostAt, delay);
      if (!stillRunning(end)) return { ticks: tick, inputAfter };
      if (tick >= lostAt && takesInput(end)) inputAfter++;
    }
    throw new Error('the game never ended');
  }

  it('keeps the play screen up about 2.5 s of game time after the last life, then the game-over card', () => {
    expect(GAME_OVER_DELAY_SECONDS).toBeGreaterThanOrEqual(2);
    expect(GAME_OVER_DELAY_SECONDS).toBeLessThanOrEqual(3);
    expect(GAME_OVER_DELAY_TICKS).toBe(Math.round(GAME_OVER_DELAY_SECONDS * TICK_RATE));
    // Lost on tick 40: the sim runs exactly GAME_OVER_DELAY_TICKS more ticks, no input counts.
    expect(ticksUntilOver(40)).toEqual({ ticks: 40 + GAME_OVER_DELAY_TICKS, inputAfter: 0 });
  });

  it('takes input while playing, none while ending, and runs no tick once over', () => {
    expect(takesInput(PLAYING)).toBe(true);
    expect(stillRunning(PLAYING)).toBe(true);
    expect(afterTick(PLAYING, false)).toEqual(PLAYING);
    const ending = afterTick(PLAYING, true);
    expect(ending).toEqual({ phase: 'ending', ticksLeft: GAME_OVER_DELAY_TICKS });
    expect(takesInput(ending)).toBe(false);
    expect(stillRunning(ending)).toBe(true);
    // A second gameOver event while ending changes nothing (it cannot happen, but is harmless).
    expect(afterTick(ending, true)).toEqual({ phase: 'ending', ticksLeft: GAME_OVER_DELAY_TICKS - 1 });
    const over = afterTick({ phase: 'ending', ticksLeft: 1 }, false);
    expect(over).toEqual({ phase: 'over' });
    expect(stillRunning(over)).toBe(false);
    expect(takesInput(over)).toBe(false);
    expect(afterTick(over, false)).toEqual(over);
  });

  it('with no delay, ends on the very tick the last life is lost (the old behaviour)', () => {
    expect(ticksUntilOver(7, 0)).toEqual({ ticks: 7, inputAfter: 0 });
  });
});

describe('launch options', () => {
  it('reads seed and world from the URL', () => {
    expect(readLaunchOptions('?seed=42&world=city&npcs=0')).toEqual({
      seed: 42,
      worldId: 'city',
      npcCount: 0,
    });
    expect(readLaunchOptions('?npcs=99').npcCount).toBe(20);
  });

  it('ignores junk', () => {
    const none = { seed: null, worldId: null, npcCount: null };
    expect(readLaunchOptions('?seed=abc&world=moon&npcs=-3')).toEqual(none);
    expect(readLaunchOptions('')).toEqual(none);
  });
});

describe('outfits bought', () => {
  const prices = shopPrices();
  const bought = (characterId: string, outfitId: 'panda' | 'fox'): GameEvent => ({
    type: 'purchase',
    characterId,
    item: { kind: 'outfit', outfitId },
    cost: 30,
  });

  it('a new game owns every free outfit plus the ones bought, once each', () => {
    expect(ownedOutfitsForGame([])).toEqual([...FREE_OUTFIT_IDS]);
    expect(ownedOutfitsForGame(['panda', 'cat', 'panda'])).toEqual([...FREE_OUTFIT_IDS, 'panda']);
  });

  it('keeps an outfit when this player buys it, not when someone else does or buys a weapon', () => {
    expect(
      outfitsBought(
        [
          bought('npc1', 'fox'),
          { type: 'purchase', characterId: 'p1', item: { kind: 'weapon', weaponId: 'bow' }, cost: 25 },
          { type: 'purchase', characterId: 'p1', item: { kind: 'life' }, cost: 30 },
          bought('p1', 'panda'),
        ],
        'p1',
      ),
    ).toEqual(['panda']);
    expect(outfitsBought([], 'p1')).toEqual([]);
  });

  it('adds a bought outfit once, and never a free one', () => {
    expect(addBoughtOutfit([], 'panda', prices)).toEqual(['panda']);
    expect(addBoughtOutfit(['panda'], 'panda', prices)).toEqual(['panda']);
    expect(addBoughtOutfit(['panda'], 'cat', prices)).toEqual(['panda']);
  });

  it('survives a game over: the next game is created owning it, and can start in it', () => {
    const kept = addBoughtOutfit([], 'panda', prices);
    const outfit = wearableOutfit('panda', kept, prices);
    const next = createGame({
      seed: 4,
      worldId: 'nature',
      players: [{ name: 'אריאל', outfitId: outfit, ownedOutfits: ownedOutfitsForGame(kept) }],
      npcCount: 0,
    });
    expect(next.characters[0]?.outfitId).toBe('panda');
    expect(next.characters[0]?.ownedOutfits).toContain('panda');
    expect(next.characters[0]?.coins).toBe(0);
  });

  it('never starts a game in an outfit that is not owned (a damaged or old save)', () => {
    expect(wearableOutfit('lion', [], prices)).toBe(DEFAULT_OUTFIT);
    expect(wearableOutfit('lion', ['lion'], prices)).toBe('lion');
    expect(wearableOutfit('unicorn', [], prices)).toBe('unicorn');
    expect(wearableOutfit(null, [], prices)).toBe(DEFAULT_OUTFIT);
  });
});
