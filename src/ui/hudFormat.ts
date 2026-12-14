/**
 * Pure helpers behind the play HUD: what to show for a given character and which short
 * messages a tick's events deserve. No DOM here; unit-tested in tests/ui/hudFormat.test.ts.
 */
import { WEAPONS } from '../sim';
import type { Character, CharacterId, GameEvent } from '../sim';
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

export type HudMessage = {
  tone: 'win' | 'coins' | 'info';
  text: string;
  /** A second, smaller line (e.g. coins earned with a knock-out), or null. */
  detail: string | null;
};

function nameOf(characters: readonly Character[], id: CharacterId): string {
  return characters.find((c) => c.id === id)?.name ?? '';
}

/**
 * The message (at most one per tick, so they never stack up) that this tick's events
 * deserve for the local player `localId`, or null.
 */
export function messageForEvents(
  events: readonly GameEvent[],
  localId: CharacterId,
  characters: readonly Character[],
): HudMessage | null {
  let coins = 0;
  let knockedOut: string | null = null;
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
        if (e.pickup.kind === 'weapon') info = STRINGS.toasts.weapon(WEAPONS[e.pickup.weaponId].nameHe);
        else if (e.pickup.kind === 'teleport') info = STRINGS.toasts.teleport;
        // A coin pickup also sends a 'coin' event, which is counted above.
        break;
      case 'weaponGained':
        if (e.characterId === localId) info = STRINGS.toasts.weapon(WEAPONS[e.weaponId].nameHe);
        break;
      case 'attack':
      case 'hit':
      case 'teleport':
      case 'gameOver':
      case 'spawn':
      case 'despawn':
        break;
      case 'purchase':
      case 'equip':
      case 'explosion':
      case 'projectileHit':
        // PHASE2-PLACEHOLDER: no toast yet (UI agent: a toast for a purchase, maybe a switch).
        break;
    }
  }
  const coinText = coins > 0 ? STRINGS.toasts.coins(coins) : null;
  if (knockedOut !== null)
    return { tone: 'win', text: STRINGS.toasts.knockout(knockedOut), detail: coinText };
  if (info !== null) return { tone: 'info', text: info, detail: coinText };
  if (coinText !== null) return { tone: 'coins', text: coinText, detail: null };
  return null;
}
