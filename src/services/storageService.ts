import { GameCentreStore } from '../types/models';
import { createSeedData, STORE_VERSION } from '../data/seedData';
import { BLOCK_DURATION_MINUTES } from '../utils/dateTime';

export const STORE_STORAGE_KEY = 'vi_game_centre_store_v1';
export const ADMIN_AUTH_STORAGE_KEY = 'vi_game_centre_admin_auth_v1';

const STORE_CHANGE_EVENT = 'vi-game-centre-store-changed';
const SYNC_CHANNEL_NAME = 'vi-game-centre-sync-v1';

export type SaveStoreResult =
  | { ok: true; store: GameCentreStore }
  | { ok: false; error: string };

let sharedSyncChannel: BroadcastChannel | null = null;

function getSyncChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedSyncChannel) {
    try {
      sharedSyncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return sharedSyncChannel;
}

export function emitStoreChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(STORE_CHANGE_EVENT));
  try {
    getSyncChannel()?.postMessage({ type: 'store-updated', ts: Date.now() });
  } catch {
    // Fallback to storage + CustomEvent if BroadcastChannel is restricted
  }
}

export function subscribeStoreChange(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = () => callback();
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === STORE_STORAGE_KEY || e.key === ADMIN_AUTH_STORAGE_KEY) {
      callback();
    }
  };
  const onFocus = () => callback();
  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      callback();
    }
  };

  window.addEventListener(STORE_CHANGE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onVisibility);

  let channel: BroadcastChannel | null = null;
  const onChannelMessage = () => callback();
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channel.addEventListener('message', onChannelMessage);
    }
  } catch {
    channel = null;
  }

  return () => {
    window.removeEventListener(STORE_CHANGE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVisibility);
    if (channel) {
      channel.removeEventListener('message', onChannelMessage);
      channel.close();
    }
  };
}

export function loadStore(): GameCentreStore {
  if (typeof window === 'undefined') {
    return createSeedData();
  }

  try {
    const raw = window.localStorage.getItem(STORE_STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData();
      saveStore(seed, false);
      return seed;
    }
    const parsed = JSON.parse(raw) as GameCentreStore;
    if (
      !parsed ||
      !Array.isArray(parsed.stations) ||
      !Array.isArray(parsed.games) ||
      !Array.isArray(parsed.bookings)
    ) {
      const seed = createSeedData();
      saveStore(seed, false);
      return seed;
    }

    // Upgrade older store schemas seamlessly while preserving all bookings,
    // custom/uploaded posters, game details, slot overrides, and settings.
    if (!parsed.version || parsed.version < STORE_VERSION) {
      const freshSeed = createSeedData();
      const seedStationMap = new Map(freshSeed.stations.map((s) => [s.id, s]));
      const upgradedStations = parsed.stations.map((st) => ({
        ...st,
        posterRule: st.posterRule ?? seedStationMap.get(st.id)?.posterRule,
      }));

      const upgraded: GameCentreStore = {
        ...parsed,
        version: STORE_VERSION,
        stations: upgradedStations,
        posters: Array.isArray(parsed.posters) ? parsed.posters : freshSeed.posters,
        settings: {
          ...freshSeed.settings,
          ...parsed.settings,
          defaultPricePerHour:
            Number(parsed.settings?.defaultPricePerHour) ||
            (Number(parsed.settings?.defaultPricePer30Min) || freshSeed.settings.defaultPricePer30Min) * 2,
          minBookingDurationMinutes: Math.max(
            BLOCK_DURATION_MINUTES,
            Number(parsed.settings?.minBookingDurationMinutes) || BLOCK_DURATION_MINUTES
          ),
          open24Hours:
            typeof parsed.settings?.open24Hours === 'boolean'
              ? parsed.settings.open24Hours
              : true,
        },
        games: parsed.games.map((game) => ({
          ...game,
          pricePerHour:
            Number(game.pricePerHour) > 0
              ? Number(game.pricePerHour)
              : (Number(game.pricePer30Min) || 0) * 2,
          status: game.status || (game.enabled ? 'Available' : 'Hidden'),
          comingSoon:
            game.comingSoon === undefined
              ? game.status === 'Coming soon' || game.id === 'jcb-sand-game'
              : game.comingSoon,
          archived: game.archived === true,
          highlights: Array.isArray(game.highlights) ? game.highlights : [],
          displayOrder: typeof game.displayOrder === 'number' ? game.displayOrder : 0,
        })),
      };
      saveStore(upgraded, false);
      return upgraded;
    }

    const normalizedSettings = {
      ...parsed.settings,
      defaultPricePerHour:
        Number(parsed.settings?.defaultPricePerHour) ||
        (Number(parsed.settings?.defaultPricePer30Min) || 150) * 2,
      minBookingDurationMinutes: Math.max(
        BLOCK_DURATION_MINUTES,
        Number(parsed.settings?.minBookingDurationMinutes) || BLOCK_DURATION_MINUTES
      ),
      open24Hours:
        typeof parsed.settings?.open24Hours === 'boolean'
          ? parsed.settings.open24Hours
          : true,
    };
    const normalizedGames = parsed.games.map((game) => {
      const legacyStatus = game.status;
      return {
        ...game,
        pricePerHour:
          Number(game.pricePerHour) > 0
            ? Number(game.pricePerHour)
            : (Number(game.pricePer30Min) || 0) * 2,
        status:
          legacyStatus === 'Available' || legacyStatus === 'Coming soon' || legacyStatus === 'Hidden'
            ? legacyStatus
            : game.enabled
              ? 'Available'
              : 'Hidden',
        comingSoon:
          game.comingSoon === undefined
            ? legacyStatus === 'Coming soon' || game.id === 'jcb-sand-game'
            : game.comingSoon,
        archived: game.archived === true,
        highlights: Array.isArray(game.highlights) ? game.highlights : [],
        displayOrder:
          typeof game.displayOrder === 'number' ? game.displayOrder : 0,
      };
    });
    if (
      parsed.settings?.open24Hours === undefined ||
      parsed.settings?.defaultPricePerHour === undefined ||
      (parsed.settings?.minBookingDurationMinutes || 0) < BLOCK_DURATION_MINUTES ||
      parsed.games.some(
        (g) =>
          g.status === undefined ||
          g.pricePerHour === undefined ||
          g.archived === undefined ||
          g.comingSoon === undefined
      )
    ) {
      const normalized = {
        ...parsed,
        version: STORE_VERSION,
        settings: normalizedSettings,
        games: normalizedGames,
      } as GameCentreStore;
      saveStore(normalized, false);
      return normalized;
    }

    const isLegacyName =
      parsed.settings?.businessName === 'VI Game Centre' ||
      parsed.settings?.businessName === 'MM Game Centre';
    const isLegacyAddr =
      parsed.settings?.shopAddress === '[Add Game Centre Address in Settings]';
    const isLegacyDisclaimer =
      parsed.settings?.disclaimerText ===
      'I agree to play only the game(s) I have booked on the assigned station and follow all game centre rules.';

    if (isLegacyName || isLegacyAddr || isLegacyDisclaimer) {
      const migrated: GameCentreStore = {
        ...parsed,
        settings: {
          ...parsed.settings,
          businessName: isLegacyName ? 'MM Gaming Cafe' : parsed.settings.businessName,
          shopAddress: isLegacyAddr
            ? '[Add Gaming Cafe Address in Settings]'
            : parsed.settings.shopAddress,
          disclaimerText: isLegacyDisclaimer
            ? 'I agree to play only the game(s) I have booked on the assigned station and follow all gaming cafe rules.'
            : parsed.settings.disclaimerText,
        },
      };
      saveStore(migrated, false);
      return migrated;
    }

    return parsed;
  } catch {
    const seed = createSeedData();
    saveStore(seed, false);
    return seed;
  }
}

export function saveStore(store: GameCentreStore, notify: boolean = true): SaveStoreResult {
  if (typeof window === 'undefined') {
    return { ok: true, store };
  }
  try {
    const serialized = JSON.stringify(store);
    window.localStorage.setItem(STORE_STORAGE_KEY, serialized);
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22);
    return {
      ok: false,
      error: isQuota
        ? 'Browser storage quota exceeded. Remove an unused custom poster or upload a smaller image.'
        : 'Unable to save changes to persistent browser storage.',
    };
  }
  if (notify) {
    emitStoreChange();
  }
  return { ok: true, store };
}

export function tryUpdateStore(
  updater: (current: GameCentreStore) => GameCentreStore
): SaveStoreResult {
  const current = loadStore();
  const next = updater(current);
  return saveStore(next, true);
}

export function updateStore(
  updater: (current: GameCentreStore) => GameCentreStore
): SaveStoreResult {
  return tryUpdateStore(updater);
}

export function resetStoreToSeed(): SaveStoreResult {
  const seed = createSeedData();
  return saveStore(seed, true);
}

export function isAdminAuthenticated(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(ADMIN_AUTH_STORAGE_KEY) === 'true';
}

export function setAdminAuthenticated(loggedIn: boolean): void {
  if (typeof window === 'undefined') return;
  if (loggedIn) {
    window.localStorage.setItem(ADMIN_AUTH_STORAGE_KEY, 'true');
  } else {
    window.localStorage.removeItem(ADMIN_AUTH_STORAGE_KEY);
  }
  emitStoreChange();
}
