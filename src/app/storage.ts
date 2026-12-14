/**
 * Local storage, on this device only. Everything personal (the name now, the selfie later)
 * stays here and is never sent anywhere. Storage can throw (Safari private mode, quota),
 * so every access is guarded and the game works without it.
 */

const NAME_KEY = 'island-survival:player-name';

export function loadPlayerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Not saved; the player just types it again next time.
  }
}
