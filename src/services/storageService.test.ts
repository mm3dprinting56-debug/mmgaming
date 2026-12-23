import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSeedData, STORE_VERSION } from '../data/seedData';
import { GameCentreStore } from '../types/models';
import { updateSettings } from './catalogService';
import { loadStore, STORE_STORAGE_KEY, updateStore } from './storageService';

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const storage = new Map<string, string>();

function installMockWindow(): void {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
      },
    },
  });
}

installMockWindow();

afterEach(() => {
  storage.clear();
});

describe('store version migration', () => {
  it('migrates hourly pricing without replacing existing games, bookings, or poster edits', () => {
    installMockWindow();
    const legacy = createSeedData(new Date('2026-12-08T10:00:00')) as GameCentreStore;
    const jcb = legacy.games.find((game) => game.id === 'jcb-sand-game')!;
    const regularGame = legacy.games.find((game) => game.id === 'gta-6')!;
    const editedPoster = { ...legacy.posters[0], title: 'Admin poster edit' };
    const preservedBooking = structuredClone(legacy.bookings[0]);

    legacy.version = STORE_VERSION - 1;
    legacy.settings.defaultPricePerHour = undefined;
    legacy.settings.minBookingDurationMinutes = 30;
    jcb.comingSoon = undefined;
    jcb.status = 'Available';
    jcb.pricePerHour = undefined;
    regularGame.pricePerHour = undefined;
    regularGame.comingSoon = false;
    regularGame.name = 'Admin game edit';
    legacy.posters = [editedPoster];
    storage.set(STORE_STORAGE_KEY, JSON.stringify(legacy));

    const migrated = loadStore();

    assert.equal(migrated.version, STORE_VERSION);
    assert.equal(migrated.games.find((game) => game.id === jcb.id)?.comingSoon, true);
    assert.equal(migrated.games.find((game) => game.id === regularGame.id)?.comingSoon, false);
    assert.equal(migrated.games.find((game) => game.id === regularGame.id)?.name, 'Admin game edit');
    assert.equal(migrated.games.find((game) => game.id === regularGame.id)?.pricePerHour, 300);
    assert.equal(migrated.settings.defaultPricePerHour, 300);
    assert.equal(migrated.settings.minBookingDurationMinutes, 60);
    assert.deepEqual(migrated.bookings[0], preservedBooking);
    assert.deepEqual(migrated.posters, [editedPoster]);
  });

  it('reports a persistence failure instead of returning the unchanged store as success', () => {
    installMockWindow();
    const seed = createSeedData(new Date('2026-12-08T10:00:00'));
    storage.set(STORE_STORAGE_KEY, JSON.stringify(seed));
    const originalSetItem = globalThis.window.localStorage.setItem;
    globalThis.window.localStorage.setItem = () => {
      throw new DOMException('Storage quota exceeded.', 'QuotaExceededError');
    };

    try {
      const result = updateStore((current) => ({
        ...current,
        settings: { ...current.settings, businessName: 'Updated Cafe' },
      }));

      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.match(result.error, /quota exceeded/i);
      }
    } finally {
      globalThis.window.localStorage.setItem = originalSetItem;
    }
  });

  it('validates partial operating-hour updates against the current saved hours', () => {
    installMockWindow();
    const seed = createSeedData(new Date('2026-12-08T10:00:00'));
    storage.set(STORE_STORAGE_KEY, JSON.stringify(seed));

    const result = updateSettings({ open24Hours: false, operatingCloseTime: '08:00' });

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /closing time must be later/i);
    }
    assert.equal(loadStore().settings.open24Hours, true);
  });
});

afterEach(() => {
  if (originalWindow) {
    Object.defineProperty(globalThis, 'window', originalWindow);
  } else {
    Reflect.deleteProperty(globalThis, 'window');
  }
});
