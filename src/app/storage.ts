/**
 * Local storage, on this device only. Everything personal (the name, the selfie) stays here,
 * with the outfit choice and the outfits bought in the shop, and is never sent anywhere:
 * there is no network code in this game at all, and the e2e test fails on any request other
 * than same-origin static files.
 *
 * Storage can throw (Safari private mode, storage disabled, quota full), so every access is
 * guarded and the game works without it: it just forgets between visits.
 */
import { OUTFIT_IDS } from '../sim';
import type { OutfitId } from '../sim';
import { MAX_NAME_LENGTH } from '../ui';

/** The part of the Web Storage API this file uses. Tests pass a fake. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEYS = {
  name: 'island-survival:player-name',
  selfie: 'island-survival:selfie',
  outfit: 'island-survival:outfit',
  boughtOutfits: 'island-survival:bought-outfits',
} as const;

/** A 256x256 JPEG is about 20-40 kB as a data URL; anything far bigger is not ours. */
export const MAX_SELFIE_CHARS = 400_000;

const SELFIE_PREFIX = 'data:image/jpeg;base64,';
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** True for the kind of data URL the selfie screen makes (a base64 JPEG of a sane size). */
export function isSelfieDataUrl(value: string): boolean {
  if (!value.startsWith(SELFIE_PREFIX) || value.length > MAX_SELFIE_CHARS) return false;
  return BASE64.test(value.slice(SELFIE_PREFIX.length));
}

/** Trims a name and cuts it to MAX_NAME_LENGTH characters (whole characters, not UTF-16 units). */
export function cleanName(raw: string): string {
  return Array.from(raw.trim()).slice(0, MAX_NAME_LENGTH).join('').trim();
}

export type ProfileStore = {
  loadName(): string;
  saveName(name: string): void;
  /** The stored selfie as a JPEG data URL, or null if there is none (or it is damaged). */
  loadSelfie(): string | null;
  /** Stores the selfie. False if it could not be stored (quota, private mode, bad data). */
  saveSelfie(dataUrl: string): boolean;
  deleteSelfie(): void;
  loadOutfit(): OutfitId | null;
  saveOutfit(id: OutfitId): void;
  /** Outfits bought in the shop (they survive a game over). Unknown ids are dropped. */
  loadBoughtOutfits(): OutfitId[];
  saveBoughtOutfits(ids: readonly OutfitId[]): void;
};

/** The outfit ids in a stored JSON list, known ids only, once each, in order. Never throws. */
export function parseOutfitList(value: string | null): OutfitId[] {
  if (value === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const ids: OutfitId[] = [];
  for (const item of parsed as unknown[]) {
    const id = OUTFIT_IDS.find((known) => known === item);
    if (id !== undefined && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * A profile store over `getStorage()`, which may return null (no storage) or a storage that
 * throws on any call. Nothing here ever throws.
 */
export function createProfileStore(getStorage: () => StorageLike | null): ProfileStore {
  const storage = (): StorageLike | null => {
    try {
      return getStorage();
    } catch {
      return null;
    }
  };
  const read = (key: string): string | null => {
    try {
      return storage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const write = (key: string, value: string): boolean => {
    const s = storage();
    if (s === null) return false;
    try {
      s.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  };
  const remove = (key: string): void => {
    try {
      storage()?.removeItem(key);
    } catch {
      // Nothing more we can do; the value is unreadable anyway.
    }
  };

  return {
    loadName: () => cleanName(read(KEYS.name) ?? ''),
    saveName(name) {
      write(KEYS.name, cleanName(name));
    },
    loadSelfie() {
      const value = read(KEYS.selfie);
      if (value === null) return null;
      if (isSelfieDataUrl(value)) return value;
      remove(KEYS.selfie);
      return null;
    },
    saveSelfie(dataUrl) {
      if (!isSelfieDataUrl(dataUrl)) return false;
      if (write(KEYS.selfie, dataUrl)) return true;
      // A half-written or stale photo must not come back next time.
      remove(KEYS.selfie);
      return false;
    },
    deleteSelfie() {
      remove(KEYS.selfie);
    },
    loadOutfit() {
      const value = read(KEYS.outfit);
      return OUTFIT_IDS.find((id) => id === value) ?? null;
    },
    saveOutfit(id) {
      write(KEYS.outfit, id);
    },
    loadBoughtOutfits: () => parseOutfitList(read(KEYS.boughtOutfits)),
    saveBoughtOutfits(ids) {
      write(KEYS.boughtOutfits, JSON.stringify(parseOutfitList(JSON.stringify(ids))));
    },
  };
}

/** The real store, over window.localStorage (reading that property can itself throw). */
export function browserProfileStore(win: Window): ProfileStore {
  return createProfileStore(() => win.localStorage);
}
