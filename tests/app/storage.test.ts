import { describe, expect, it } from 'vitest';
import {
  MAX_SELFIE_CHARS,
  cleanName,
  createProfileStore,
  isSelfieDataUrl,
  parseOutfitList,
} from '../../src/app/storage';
import type { StorageLike } from '../../src/app/storage';

const SELFIE = `data:image/jpeg;base64,${'/9j/4AAQSkZJRgABAQ'.repeat(100)}==`;

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

function quotaError(): Error {
  const e = new Error('The quota has been exceeded.');
  e.name = 'QuotaExceededError';
  return e;
}

describe('selfie data URLs', () => {
  it('accepts a base64 JPEG data URL', () => {
    expect(isSelfieDataUrl(SELFIE)).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isSelfieDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(false);
    expect(isSelfieDataUrl('https://example.com/me.jpg')).toBe(false);
    expect(isSelfieDataUrl('data:image/jpeg;base64,<script>')).toBe(false);
    expect(isSelfieDataUrl('data:image/jpeg;base64,')).toBe(false);
    expect(isSelfieDataUrl(`data:image/jpeg;base64,${'A'.repeat(MAX_SELFIE_CHARS)}`)).toBe(false);
  });
});

describe('names', () => {
  it('trims and cuts to the maximum length, by characters', () => {
    expect(cleanName('  אריאל  ')).toBe('אריאל');
    expect(cleanName('אבגדהוזחטיכלמנס')).toBe('אבגדהוזחטיכל');
    expect(cleanName('😀'.repeat(20))).toBe('😀'.repeat(12));
    expect(cleanName('   ')).toBe('');
  });
});

describe('profile store', () => {
  it('stores and reads back the name, the selfie and the outfit', () => {
    const storage = memoryStorage();
    const store = createProfileStore(() => storage);
    store.saveName(' אריאל ');
    expect(store.saveSelfie(SELFIE)).toBe(true);
    store.saveOutfit('unicorn');
    const again = createProfileStore(() => storage);
    expect(again.loadName()).toBe('אריאל');
    expect(again.loadSelfie()).toBe(SELFIE);
    expect(again.loadOutfit()).toBe('unicorn');
  });

  it('deletes the selfie', () => {
    const storage = memoryStorage();
    const store = createProfileStore(() => storage);
    store.saveSelfie(SELFIE);
    store.deleteSelfie();
    expect(store.loadSelfie()).toBeNull();
    expect([...storage.data.keys()].some((k) => k.includes('selfie'))).toBe(false);
  });

  it('has sane defaults on a first visit', () => {
    const store = createProfileStore(() => memoryStorage());
    expect(store.loadName()).toBe('');
    expect(store.loadSelfie()).toBeNull();
    expect(store.loadOutfit()).toBeNull();
  });

  it('refuses to store something that is not a selfie', () => {
    const storage = memoryStorage();
    const store = createProfileStore(() => storage);
    expect(store.saveSelfie('data:text/html;base64,PGgxPg==')).toBe(false);
    expect(storage.data.size).toBe(0);
  });

  it('drops a damaged stored selfie and an unknown outfit', () => {
    const storage = memoryStorage();
    storage.data.set('island-survival:selfie', 'garbage');
    storage.data.set('island-survival:outfit', 'spaceSuit');
    const store = createProfileStore(() => storage);
    expect(store.loadSelfie()).toBeNull();
    expect(storage.data.has('island-survival:selfie')).toBe(false);
    expect(store.loadOutfit()).toBeNull();
  });

  it('reports a full storage and leaves no half-stored photo behind', () => {
    const storage = memoryStorage();
    storage.data.set('island-survival:selfie', SELFIE);
    const full: StorageLike = {
      ...storage,
      setItem: () => {
        throw quotaError();
      },
    };
    const store = createProfileStore(() => full);
    const newer = SELFIE.replace('/9j/', '/9k/');
    expect(store.saveSelfie(newer)).toBe(false);
    // The old photo must not come back next time as if the new one had been saved.
    expect(store.loadSelfie()).toBeNull();
    expect(() => {
      store.saveName('אריאל');
      store.saveOutfit('cat');
    }).not.toThrow();
  });

  it('never throws when storage is missing or every call throws (Safari private mode)', () => {
    const throwing: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    for (const store of [
      createProfileStore(() => null),
      createProfileStore(() => throwing),
      createProfileStore(() => {
        throw new Error('localStorage is not available');
      }),
    ]) {
      expect(store.loadName()).toBe('');
      expect(store.loadSelfie()).toBeNull();
      expect(store.loadOutfit()).toBeNull();
      expect(store.saveSelfie(SELFIE)).toBe(false);
      expect(() => {
        store.saveName('אריאל');
        store.saveOutfit('cat');
        store.deleteSelfie();
      }).not.toThrow();
    }
  });

  it('keeps the outfits bought, across visits', () => {
    const storage = memoryStorage();
    const store = createProfileStore(() => storage);
    expect(store.loadBoughtOutfits()).toEqual([]);
    store.saveBoughtOutfits(['panda', 'princess']);
    expect(createProfileStore(() => storage).loadBoughtOutfits()).toEqual(['panda', 'princess']);
  });

  it('drops unknown, repeated or damaged bought-outfit entries', () => {
    expect(parseOutfitList(null)).toEqual([]);
    expect(parseOutfitList('not json')).toEqual([]);
    expect(parseOutfitList('{"panda":true}')).toEqual([]);
    expect(parseOutfitList('["panda","spaceSuit",3,null,"panda","lion"]')).toEqual(['panda', 'lion']);
    expect(parseOutfitList('["__proto__","toString"]')).toEqual([]);
    const storage = memoryStorage();
    storage.data.set('island-survival:bought-outfits', '["fox", "fox", "dragonfly"]');
    expect(createProfileStore(() => storage).loadBoughtOutfits()).toEqual(['fox']);
  });

  it('never throws over the bought outfits when storage fails', () => {
    for (const store of [
      createProfileStore(() => null),
      createProfileStore(() => {
        throw new Error('localStorage is not available');
      }),
    ]) {
      expect(store.loadBoughtOutfits()).toEqual([]);
      expect(() => {
        store.saveBoughtOutfits(['panda']);
      }).not.toThrow();
    }
  });
});
