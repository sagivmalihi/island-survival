/**
 * Getting weapons: "Beat someone and you get their weapon" (the brief), and weapon pickups.
 *
 * The winner gets a copy: the one who was knocked out keeps its weapons (losing a life is
 * enough of a loss). A new weapon goes into the inventory and is equipped automatically only
 * if it is better, by `tier` in the weapon table, so a child holding a bazooka never finds
 * herself with a sword after beating someone who had one.
 */
import { weaponDef } from './data/weapons';
import type { Character, GameEvent, WeaponId } from './types';

export function gainWeapon(c: Character, weaponId: WeaponId, events: GameEvent[]): void {
  if (c.inventory.includes(weaponId)) return;
  c.inventory.push(weaponId);
  const equipped = weaponDef(weaponId).tier > weaponDef(c.weaponId).tier;
  if (equipped) c.weaponId = weaponId;
  events.push({ type: 'weaponGained', characterId: c.id, weaponId, equipped });
}
