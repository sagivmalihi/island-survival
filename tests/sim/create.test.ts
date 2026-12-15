import { describe, expect, it } from 'vitest';
import {
  CHARACTER_RADIUS,
  MAX_HP,
  NPC_LIVES,
  OUTFITS,
  SPAWN_PROTECTION_TICKS,
  START_LIVES,
  STARTING_WEAPON,
  WORLD_IDS,
  createGame,
  serialize,
} from '../../src/sim';
import { isFree } from '../../src/sim/collision';
import { newGame } from './helpers';

describe('createGame', () => {
  it('creates players first, then NPCs, with stable ids', () => {
    const state = newGame({
      players: [
        { name: 'א', outfitId: 'dress', ownedOutfits: ['dress'] },
        { name: 'ב', outfitId: 'cat', ownedOutfits: ['cat'] },
      ],
      npcCount: 3,
    });
    expect(state.characters.map((c) => c.id)).toEqual(['p1', 'p2', 'npc1', 'npc2', 'npc3']);
    expect(state.characters.map((c) => c.kind)).toEqual(['player', 'player', 'npc', 'npc', 'npc']);
    expect(state.tick).toBe(0);
  });

  it('starts every character with full hp, no coins, the sword and spawn protection', () => {
    const state = newGame();
    for (const c of state.characters) {
      expect(c.hp).toBe(MAX_HP);
      expect(c.lives).toBe(c.kind === 'player' ? START_LIVES : NPC_LIVES);
      expect(c.protectedTicks).toBe(SPAWN_PROTECTION_TICKS);
      expect(c.stunTicks).toBe(0);
      expect(c.coins).toBe(0);
      expect(c.knockouts).toBe(0);
      expect(c.inventory[0]).toBe(STARTING_WEAPON);
      expect(c.alive).toBe(true);
      expect(c.hasTeleport).toBe(false);
      expect(c.teleportCooldownTicks).toBe(0);
      expect(c.outfitId in OUTFITS).toBe(true);
    }
  });

  it('players start with just the sword; an NPC with the sword, maybe a better weapon in hand', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const c of newGame({ seed, npcCount: 6 }).characters) {
        if (c.kind === 'player' || c.weaponId === STARTING_WEAPON) {
          expect(c.weaponId).toBe(STARTING_WEAPON);
          expect(c.inventory).toEqual([STARTING_WEAPON]);
        } else {
          expect(c.inventory).toEqual([STARTING_WEAPON, c.weaponId]);
        }
      }
    }
  });

  it.each(WORLD_IDS)('builds the %s world with obstacles and nobody stuck inside one', (worldId) => {
    const state = newGame({ worldId, npcCount: 6 });
    expect(state.world.id).toBe(worldId);
    expect(state.world.obstacles.length).toBeGreaterThan(3);
    for (const c of state.characters) {
      expect(isFree(c.position, CHARACTER_RADIUS, state.world)).toBe(true);
    }
  });

  it('gives different worlds for different seeds and the same world for the same seed', () => {
    const a = serialize(newGame({ seed: 1 }));
    const b = serialize(newGame({ seed: 1 }));
    const c = serialize(newGame({ seed: 2 }));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('gives more NPCs than there are names distinct names', () => {
    const state = newGame({ npcCount: 12 });
    const names = state.characters.filter((c) => c.kind === 'npc').map((c) => c.name);
    expect(new Set(names).size).toBe(12);
  });

  it('rejects a bad npcCount', () => {
    expect(() => createGame({ seed: 1, worldId: 'city', players: [], npcCount: -1 })).toThrow(/npcCount/);
  });
});

describe('createGame start view', () => {
  it('turns the player toward the nearest other character', () => {
    const state = newGame({ npcCount: 4 });
    const [p, ...others] = state.characters;
    if (p === undefined) throw new Error('no player');
    const nearest = others.reduce((a, b) =>
      Math.hypot(a.position.x - p.position.x, a.position.z - p.position.z) <=
      Math.hypot(b.position.x - p.position.x, b.position.z - p.position.z)
        ? a
        : b,
    );
    const dx = nearest.position.x - p.position.x;
    const dz = nearest.position.z - p.position.z;
    const len = Math.hypot(dx, dz);
    expect(Math.sin(p.facing)).toBeCloseTo(dx / len, 9);
    expect(Math.cos(p.facing)).toBeCloseTo(dz / len, 9);
  });
});
