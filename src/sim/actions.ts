/**
 * Instant actions from the Intent, applied after everyone moved and before anyone attacks:
 * buying in the shop (Intent.buy), switching weapons (Intent.equip) and teleporting
 * (Intent.teleportTo), in that order. A knocked-out character does none of them; hit-stun does not stop them (they are
 * taps on a menu or the map, and must not be lost to a hit landing in the same instant).
 *
 * The sim is the authority: a purchase it refuses (not enough coins, already owned, lives
 * full, not for sale: price 0), a switch to a weapon not owned, or a teleport without the item or
 * during its cooldown changes nothing and sends no event.
 *
 * Nothing here looks at Character.kind.
 */
import {
  CHARACTER_RADIUS,
  EQUIP_DELAY_TICKS,
  LIFE_PRICE,
  START_LIVES,
  TELEPORT_COOLDOWN_TICKS,
} from './constants';
import { nearestFreeSpot } from './collision';
import { outfitDef } from './data/outfits';
import { weaponDef } from './data/weapons';
import { noNegativeZero } from './geometry';
import { gainWeapon } from './inventory';
import type { Character, GameEvent, GameState, Intent, ShopItem, Vec2, WeaponId } from './types';

/**
 * What `item` costs `c` right now, or null if `c` cannot buy it: a life only with fewer than
 * START_LIVES, a weapon or outfit only if not owned. Anything with price 0 is never sold: the
 * sword and the free outfits belong to everyone (a free outfit missing from `ownedOutfits`
 * counts as owned, not as a purchase for 0 coins).
 */
export function shopPrice(c: Character, item: ShopItem): number | null {
  switch (item.kind) {
    case 'life':
      return c.lives < START_LIVES ? LIFE_PRICE : null;
    case 'weapon': {
      const price = weaponDef(item.weaponId).price;
      return price > 0 && !c.inventory.includes(item.weaponId) ? price : null;
    }
    case 'outfit': {
      const price = outfitDef(item.outfitId).price;
      return price > 0 && !c.ownedOutfits.includes(item.outfitId) ? price : null;
    }
  }
}

/**
 * Buys `item` if `c` may and can pay: coins go down, 'purchase' is sent, then the item is
 * given: one more life; a weapon into the inventory (equipped if its tier is higher, with
 * 'weaponGained' as for any new weapon); an outfit owned and worn at once.
 */
function buy(c: Character, item: ShopItem, events: GameEvent[]): void {
  const cost = shopPrice(c, item);
  if (cost === null || c.coins < cost) return;
  c.coins -= cost;
  events.push({ type: 'purchase', characterId: c.id, item, cost });
  switch (item.kind) {
    case 'life':
      c.lives += 1;
      return;
    case 'weapon':
      gainWeapon(c, item.weaponId, events);
      return;
    case 'outfit':
      c.ownedOutfits.push(item.outfitId);
      c.outfitId = item.outfitId;
      return;
  }
}

/** Switches to an owned weapon other than the one in hand ('equip'). */
function equip(c: Character, weaponId: WeaponId, events: GameEvent[]): void {
  if (weaponId === c.weaponId || !c.inventory.includes(weaponId)) return;
  c.weaponId = weaponId;
  c.cooldownTicks = Math.max(c.cooldownTicks, EQUIP_DELAY_TICKS);
  events.push({ type: 'equip', characterId: c.id, weaponId });
}

/**
 * Sends `c` to the free spot nearest `to` (kept inside the world, out of obstacles) if it has
 * the teleport and it is ready; then the cooldown starts. Arriving ends any knock-back.
 */
function teleport(state: GameState, c: Character, to: Vec2, events: GameEvent[]): void {
  if (!c.hasTeleport || c.teleportCooldownTicks > 0) return;
  const spot = nearestFreeSpot(to, CHARACTER_RADIUS, state.world);
  if (spot === null) return;
  const from = { x: c.position.x, z: c.position.z };
  c.position = { x: noNegativeZero(spot.x), z: noNegativeZero(spot.z) };
  c.stunTicks = 0;
  c.knockback = { x: 0, z: 0 };
  c.teleportCooldownTicks = TELEPORT_COOLDOWN_TICKS;
  events.push({ type: 'teleport', characterId: c.id, from, to: { ...c.position } });
}

/**
 * Counts down every teleport cooldown, then applies each living character's buy, equip and
 * teleport, in character order. `intents[i]` belongs to state.characters[i].
 */
export function applyActions(state: GameState, intents: readonly Intent[], events: GameEvent[]): void {
  state.characters.forEach((c, i) => {
    if (c.teleportCooldownTicks > 0) c.teleportCooldownTicks -= 1;
    const intent = intents[i];
    if (intent === undefined || !c.alive) return;
    if (intent.buy !== null) buy(c, intent.buy, events);
    if (intent.equip !== null) equip(c, intent.equip, events);
    if (intent.teleportTo !== null) teleport(state, c, intent.teleportTo, events);
  });
}
