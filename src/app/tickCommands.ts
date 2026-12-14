/**
 * One-tick commands from the HUD (switch weapon, buy, teleport) on their way into the local
 * player's Intent. Pure logic, unit-tested in tests/app/tickCommands.test.ts.
 *
 * Each command rides on exactly one tick's Intent and is then cleared, so a tap is one
 * request. The UI never assumes a command worked: step() decides, and the UI follows the state
 * and the events. A purchase is tracked until its tick has run: the sim answers in the same
 * tick with a 'purchase' event, or not at all (not enough coins, already owned), which is a
 * refusal. With a network host in between, `settle` would wait for the host's events instead.
 */
import type { CharacterId, GameEvent, Intent, ShopItem, Vec2, WeaponId } from '../sim';

export type PurchaseOutcome =
  { kind: 'bought'; item: ShopItem; cost: number } | { kind: 'refused'; item: ShopItem };

/** idle: nothing asked. queued: goes out with the next tick. sent: that tick is running. */
export type PurchaseStatus = 'idle' | 'queued' | 'sent';

export type TickCommands = {
  /** Switch to this weapon with the next tick. A second call before then replaces the first. */
  equip(weaponId: WeaponId): void;
  /** Teleport there with the next tick. */
  teleportTo(point: Vec2): void;
  /**
   * Buy this with the next tick. Returns false, and asks for nothing, while another purchase
   * is still under way (one at a time, so a double tap never buys twice).
   */
  buy(item: ShopItem): boolean;
  purchaseStatus(): PurchaseStatus;
  /** This tick's Intent: the devices' `intent` plus the pending commands, which are now sent. */
  apply(intent: Intent): Intent;
  /**
   * Call with each tick's events. Returns how the purchase sent with that tick ended, or null
   * when no purchase was on that tick.
   */
  settle(events: readonly GameEvent[], localId: CharacterId): PurchaseOutcome | null;
};

type Purchase = { status: 'idle' } | { status: 'queued' | 'sent'; item: ShopItem };

export function createTickCommands(): TickCommands {
  let equip: WeaponId | null = null;
  let teleportTo: Vec2 | null = null;
  let purchase: Purchase = { status: 'idle' };

  return {
    equip(weaponId) {
      equip = weaponId;
    },
    teleportTo(point) {
      teleportTo = { x: point.x, z: point.z };
    },
    buy(item) {
      if (purchase.status !== 'idle') return false;
      purchase = { status: 'queued', item };
      return true;
    },
    purchaseStatus: () => purchase.status,
    apply(intent) {
      const buy = purchase.status === 'queued' ? purchase.item : null;
      if (purchase.status === 'queued') purchase = { status: 'sent', item: purchase.item };
      const out: Intent = {
        ...intent,
        equip: equip ?? intent.equip,
        teleportTo: teleportTo ?? intent.teleportTo,
        buy: buy ?? intent.buy,
      };
      equip = null;
      teleportTo = null;
      return out;
    },
    settle(events, localId) {
      if (purchase.status !== 'sent') return null;
      const item = purchase.item;
      purchase = { status: 'idle' };
      for (const e of events) {
        if (e.type === 'purchase' && e.characterId === localId)
          return { kind: 'bought', item: e.item, cost: e.cost };
      }
      return { kind: 'refused', item };
    },
  };
}
