/**
 * Pure helpers behind the play HUD: what to show for a given character and which short
 * messages a tick's events deserve. No DOM here; unit-tested in tests/ui/hudFormat.test.ts.
 */
import { OUTFITS, WEAPONS } from '../sim';
import type { Character, CharacterId, GameEvent, ShopItem } from '../sim';
import { STRINGS } from './strings';

/** hp as 0..1. */
export function hpFraction(hp: number, maxHp: number): number {
  if (!Number.isFinite(hp) || maxHp <= 0) return 0;
  return Math.min(1, Math.max(0, hp / maxHp));
}

export type HpLevel = 'high' | 'mid' | 'low';

/** Colour band of the hp bar: green, then yellow, then red. */
export function hpLevel(fraction: number): HpLevel {
  if (fraction > 0.6) return 'high';
  if (fraction > 0.3) return 'mid';
  return 'low';
}

/**
 * One entry per heart to draw: true = full, false = lost. Always at least `startLives`
 * hearts (so a child sees how many are gone), more if extra lives were bought.
 */
export function heartSlots(lives: number, startLives: number): boolean[] {
  const have = Math.max(0, Math.floor(lives));
  const total = Math.max(have, startLives);
  return Array.from({ length: total }, (_, i) => i < have);
}

/** Whole seconds left to wait, rounded up: 3, 2, 1. Never 0 while still waiting. */
export function respawnSeconds(respawnTicks: number, tickRate: number): number {
  if (respawnTicks <= 0 || tickRate <= 0) return 0;
  return Math.ceil(respawnTicks / tickRate);
}

/**
 * The knocked-out overlay: hidden while the player is up; 'back' with the seconds until the
 * player comes back; 'last' once the last life is lost (no countdown: the game is over, and
 * the play screen stays up a moment so the child sees it before the game-over card).
 */
export type KnockedOutView = { kind: 'none' } | { kind: 'back'; seconds: number } | { kind: 'last' };

export function knockedOutView(
  player: Pick<Character, 'alive' | 'lives' | 'respawnTicks'>,
  tickRate: number,
): KnockedOutView {
  if (player.alive) return { kind: 'none' };
  if (player.lives <= 0) return { kind: 'last' };
  return { kind: 'back', seconds: respawnSeconds(player.respawnTicks, tickRate) };
}

export type HudMessage = {
  /** 'hint' stays up longer: it tells the child how to use something new. */
  tone: 'win' | 'coins' | 'info' | 'hint';
  text: string;
  /** A second, smaller line (e.g. coins earned with a knock-out), or null. */
  detail: string | null;
};

/** A message stays up at least this long (ms): an 8-year-old needs time to read two lines. */
export const TOAST_MIN_MS = 2500;
/** A hint (how to use something new) stays up at least this long (ms). */
export const HINT_MIN_MS = 4000;
/** No message stays up longer than this (ms). */
export const TOAST_MAX_MS = 6000;
/** Reading time: a start, plus this much per letter (ms), for a slow young reader. */
const TOAST_BASE_MS = 1200;
const TOAST_MS_PER_LETTER = 90;

/** Letters a reader sees: without the invisible direction marks around "+5". */
function shownLength(text: string): number {
  return text.replace(/[\u2066-\u2069]/g, '').length;
}

/** How long `message` stays up, in ms: longer for more text, between the minimum and the maximum. */
export function toastMs(message: HudMessage): number {
  const letters = shownLength(message.text) + shownLength(message.detail ?? '');
  const min = message.tone === 'hint' ? HINT_MIN_MS : TOAST_MIN_MS;
  return Math.min(TOAST_MAX_MS, Math.max(min, TOAST_BASE_MS + letters * TOAST_MS_PER_LETTER));
}

/**
 * Whether `next` takes the place of the message on screen (`shown`, or null if none): only
 * one is ever shown. A newer message replaces it, except a plain coin count, which never cuts
 * short anything more important ("you won!", a hint): the coin counter shows those coins.
 */
export function replacesToast(shown: HudMessage | null, next: HudMessage): boolean {
  return shown === null || next.tone !== 'coins' || shown.tone === 'coins';
}

function nameOf(characters: readonly Character[], id: CharacterId): string {
  return characters.find((c) => c.id === id)?.name ?? '';
}

/** What the toast says when the shop sold `item`. */
export function purchaseText(item: ShopItem): string {
  switch (item.kind) {
    case 'life':
      return STRINGS.toasts.boughtLife;
    case 'weapon':
      return STRINGS.toasts.bought(WEAPONS[item.weaponId].nameHe);
    case 'outfit':
      return STRINGS.toasts.bought(OUTFITS[item.outfitId].nameHe);
  }
}

/**
 * The message (at most one per tick, so they never stack up) that this tick's events
 * deserve for the local player `localId`, or null. When several things happen in one tick:
 * a knock-out, then a purchase, then the teleport hint, then anything else, then coins.
 */
export function messageForEvents(
  events: readonly GameEvent[],
  localId: CharacterId,
  characters: readonly Character[],
): HudMessage | null {
  let coins = 0;
  let knockedOut: string | null = null;
  let bought: string | null = null;
  let hint: HudMessage | null = null;
  let found: string | null = null;
  let info: string | null = null;
  for (const e of events) {
    switch (e.type) {
      case 'knockout':
        if (e.attackerId === localId && e.targetId !== localId) knockedOut = nameOf(characters, e.targetId);
        break;
      case 'coin':
        if (e.characterId === localId) coins += e.amount;
        break;
      case 'respawn':
        if (e.characterId === localId) info = STRINGS.toasts.respawn;
        break;
      case 'pickup':
        if (e.characterId !== localId) break;
        // Picked up from the ground: "found", even if a 'weaponGained' comes with it.
        if (e.pickup.kind === 'weapon') found = STRINGS.toasts.weapon(WEAPONS[e.pickup.weaponId].nameHe);
        else if (e.pickup.kind === 'teleport')
          hint = { tone: 'hint', text: STRINGS.toasts.teleport, detail: STRINGS.toasts.teleportHint };
        // A coin pickup also sends a 'coin' event, which is counted above.
        break;
      case 'weaponGained':
        if (e.characterId === localId) info = STRINGS.toasts.weaponGained(WEAPONS[e.weaponId].nameHe);
        break;
      case 'teleport':
        if (e.characterId === localId) info = STRINGS.toasts.teleported;
        break;
      case 'purchase':
        if (e.characterId === localId) bought = purchaseText(e.item);
        break;
      // No message: the weapon bar and the attack button show a switch, and shots and
      // blasts are drawn in 3D.
      case 'attack':
      case 'hit':
      case 'gameOver':
      case 'spawn':
      case 'despawn':
      case 'equip':
      case 'explosion':
      case 'projectileHit':
        break;
    }
  }
  const coinText = coins > 0 ? STRINGS.toasts.coins(coins) : null;
  if (knockedOut !== null)
    return { tone: 'win', text: STRINGS.toasts.knockout(knockedOut), detail: coinText };
  if (bought !== null) return { tone: 'win', text: bought, detail: null };
  if (hint !== null) return hint;
  const text = found ?? info;
  if (text !== null) return { tone: 'info', text, detail: coinText };
  if (coinText !== null) return { tone: 'coins', text: coinText, detail: null };
  return null;
}
