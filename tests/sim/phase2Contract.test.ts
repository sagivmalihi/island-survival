/**
 * The Phase 2 contract (docs/ARCHITECTURE.md, "Phase 2 contract"): the ids, fields and
 * Intent parts the sim, render and UI agents build on. Rules come later; this pins the shape.
 */
import { describe, expect, it } from 'vitest';
import {
  FREE_OUTFIT_IDS,
  OUTFITS,
  OUTFIT_IDS,
  WEAPONS,
  WEAPON_IDS,
  idleIntent,
  sanitizeIntent,
} from '../../src/sim';
import type { OutfitId, ShopItem, WeaponId } from '../../src/sim';
import { newGame } from './helpers';

describe('Phase 2 contract', () => {
  it('has the six weapons in ascending tier order, the bazooka with splash', () => {
    expect(WEAPON_IDS).toEqual(['sword', 'hammer', 'bow', 'wand', 'rifle', 'bazooka']);
    expect(WEAPON_IDS.map((id) => WEAPONS[id].tier)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(WEAPONS.hammer.attack.kind).toBe('melee');
    for (const id of ['bow', 'wand', 'rifle', 'bazooka'] as const) {
      expect(WEAPONS[id].attack.kind).toBe('projectile');
      expect(WEAPONS[id].price).toBeGreaterThan(0);
    }
    expect(WEAPONS.bazooka.attack.splashRadius).toBeGreaterThan(0);
  });

  it('keeps the seven free outfits and sells ten more', () => {
    expect(FREE_OUTFIT_IDS).toEqual(['dress', 'pantsShirt', 'knight', 'wolf', 'cat', 'dragon', 'unicorn']);
    const sold = OUTFIT_IDS.filter((id) => !FREE_OUTFIT_IDS.includes(id));
    expect(sold).toHaveLength(10);
    for (const id of sold) expect(OUTFITS[id].price).toBeGreaterThan(0);
  });

  it('gives a player the outfits it owns (plus the one it wears), an NPC only what it wears', () => {
    const state = newGame({
      players: [{ name: 'א', outfitId: 'fox', ownedOutfits: ['dress', 'cat', 'dress'] }],
      npcCount: 3,
    });
    const [player, ...npcs] = state.characters;
    expect(player?.ownedOutfits).toEqual(['fox', 'dress', 'cat']);
    expect(player?.teleportCooldownTicks).toBe(0);
    for (const npc of npcs) expect(npc.ownedOutfits).toEqual([npc.outfitId]);
  });

  it('sanitizeIntent keeps equip and buy, and drops unknown ids', () => {
    const buy: ShopItem = { kind: 'outfit', outfitId: 'lion' };
    expect(sanitizeIntent({ ...idleIntent(), equip: 'bow', buy })).toMatchObject({ equip: 'bow', buy });
    expect(sanitizeIntent({ ...idleIntent(), buy: { kind: 'life' } }).buy).toEqual({ kind: 'life' });
    const bad = sanitizeIntent({
      ...idleIntent(),
      equip: 'laser' as WeaponId,
      buy: { kind: 'outfit', outfitId: 'robot' as OutfitId },
    });
    expect(bad.equip).toBeNull();
    expect(bad.buy).toBeNull();
  });
});
