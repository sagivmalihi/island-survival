import { describe, expect, it } from 'vitest';
import { createGame } from '../../src/sim';
import type { Character } from '../../src/sim';
import { mapTarget, worldToMap } from '../../src/ui/mapMath';
import type { MapLayout } from '../../src/ui/mapMath';
import { createCooldownRing, mapTapAction, teleportStatus } from '../../src/ui/teleportModel';

function player(over: Partial<Character> = {}): Character {
  const state = createGame({
    seed: 2,
    worldId: 'nature',
    players: [{ name: 'א', outfitId: 'cat', ownedOutfits: ['cat'] }],
    npcCount: 0,
  });
  const me = state.characters[0];
  if (me === undefined) throw new Error('no player');
  return { ...me, ...over };
}

describe('teleport on the map', () => {
  it('without the item: the map opens just to look', () => {
    const status = teleportStatus(player());
    expect(status).toEqual({ kind: 'none' });
    expect(mapTapAction(status)).toBe('look');
  });

  it('with the item and no cooldown: ready, the map opens to jump', () => {
    const status = teleportStatus(player({ hasTeleport: true }));
    expect(status).toEqual({ kind: 'ready' });
    expect(mapTapAction(status)).toBe('teleport');
  });

  it('while it recharges: the big map stays closed', () => {
    const status = teleportStatus(player({ hasTeleport: true, teleportCooldownTicks: 45 }));
    expect(status).toEqual({ kind: 'cooling', ticks: 45 });
    expect(mapTapAction(status)).toBe('wait');
  });

  it('a knocked-out player cannot jump until back', () => {
    const status = teleportStatus(player({ hasTeleport: true, alive: false, respawnTicks: 60 }));
    expect(mapTapAction(status)).toBe('wait');
  });
});

describe('cooldown ring', () => {
  it('shows the part of the cooldown still to go, from full to empty', () => {
    const ring = createCooldownRing();
    expect(ring.update(0)).toBe(0);
    expect(ring.update(90)).toBe(1);
    expect(ring.update(45)).toBe(0.5);
    expect(ring.update(9)).toBeCloseTo(0.1, 9);
    expect(ring.update(0)).toBe(0);
    // The next cooldown starts full again, whatever its length.
    expect(ring.update(30)).toBe(1);
    expect(ring.update(15)).toBe(0.5);
  });
});

describe('tap on the big map', () => {
  const layout: MapLayout = {
    bounds: { minX: -60, maxX: 60, minZ: -40, maxZ: 40 },
    width: 600,
    height: 500,
    padding: 14,
  };

  it('gives the world point under the tap (the inverse of drawing it)', () => {
    for (const p of [
      { x: 0, z: 0 },
      { x: -59, z: 39 },
      { x: 33.5, z: -12.25 },
    ]) {
      const target = mapTarget(layout, worldToMap(layout, p));
      expect(target?.x).toBeCloseTo(p.x, 9);
      expect(target?.z).toBeCloseTo(p.z, 9);
    }
  });

  it('gives nothing outside the playable area (frame, sea, padding)', () => {
    expect(mapTarget(layout, { x: 2, y: 2 })).toBeNull();
    expect(mapTarget(layout, { x: 300, y: 1 })).toBeNull();
    expect(mapTarget(layout, { x: 599, y: 250 })).toBeNull();
    const corner = worldToMap(layout, { x: 60, z: 40 });
    expect(mapTarget(layout, { x: corner.x + 1, y: corner.y })).toBeNull();
  });
});
