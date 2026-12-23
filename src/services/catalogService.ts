import {
  AppSettings,
  Booking,
  BookingStatus,
  CustomerDetails,
  DraftSessionInput,
  Game,
  GameCentreStore,
  Poster,
  StationId,
} from '../types/models';
import { buildConfirmedBooking } from './bookingEngine';
import { loadStore, SaveStoreResult, tryUpdateStore, updateStore } from './storageService';
import { isPersistablePosterPath } from './posterUploadService';
import { generateRecordId } from '../utils/bookingId';
import {
  minutesToTime,
  sessionsOverlap,
  timeToMinutes,
  BLOCK_DURATION_MINUTES,
} from '../utils/dateTime';

// ---- Customer & Booking Operations ----

export function createBooking(
  draftSessions: DraftSessionInput[],
  customer: CustomerDetails,
  disclaimerAccepted: boolean
):
  | { ok: true; booking: Booking; store: GameCentreStore }
  | { ok: false; errors: string[]; conflictingSessionIds: string[] } {
  const current = loadStore();
  const result = buildConfirmedBooking(current, draftSessions, customer, disclaimerAccepted);
  if (!result.ok) {
    return result;
  }

  const saveRes = tryUpdateStore((prev) => ({
    ...prev,
    bookings: [result.booking, ...prev.bookings],
  }));

  if (!saveRes.ok) {
    return {
      ok: false,
      errors: [saveRes.error],
      conflictingSessionIds: [],
    };
  }

  return { ok: true, booking: result.booking, store: saveRes.store };
}

export function getBookingById(bookingId: string): Booking | undefined {
  const store = loadStore();
  return store.bookings.find((b) => b.id === bookingId);
}

export function updateBookingStatus(
  bookingId: string,
  status: BookingStatus,
  note?: string
): SaveStoreResult {
  const nowIso = new Date().toISOString();
  return updateStore((store) => ({
    ...store,
    bookings: store.bookings.map((b) => {
      if (b.id !== bookingId) return b;
      const updatedSessions =
        status === 'Cancelled'
          ? b.sessions.map((s) => ({
              ...s,
              released: true,
              releasedAt: nowIso,
              releaseNote: note || 'Booking cancelled by admin',
            }))
          : b.sessions;
      return {
        ...b,
        status,
        sessions: updatedSessions,
        history: [
          ...b.history,
          {
            timestamp: nowIso,
            action: `Marked ${status}`,
            note,
          },
        ],
      };
    }),
  }));
}

export function releaseBookedSlotForNoShow(
  bookingId: string,
  sessionId?: string,
  note: string = 'Released manually due to customer no-show'
): SaveStoreResult {
  const nowIso = new Date().toISOString();
  return updateStore((store) => ({
    ...store,
    bookings: store.bookings.map((b) => {
      if (b.id !== bookingId) return b;
      const nextSessions = b.sessions.map((s) => {
        if (!sessionId || s.id === sessionId) {
          return {
            ...s,
            released: true,
            releasedAt: nowIso,
            releaseNote: note,
          };
        }
        return s;
      });
      const allReleased = nextSessions.every((s) => s.released);
      return {
        ...b,
        status: allReleased ? 'Cancelled' : b.status,
        sessions: nextSessions,
        history: [
          ...b.history,
          {
            timestamp: nowIso,
            action: 'Slot Released (No-Show)',
            note,
          },
        ],
      };
    }),
  }));
}

// ---- Game & Catalog Operations ----

export function addGame(input: {
  stationId: StationId;
  name: string;
  description: string;
  pricePerHour: number;
  enabled: boolean;
  status?: 'Available' | 'Coming soon' | 'Hidden';
  comingSoon?: boolean;
  highlights?: string[];
  videoPath?: string;
  displayOrder?: number;
  posterImagePath?: string;
}): SaveStoreResult {
  const cleanName = input.name.trim();
  if (!cleanName) {
    return { ok: false, error: 'Game name is required.' };
  }
  const numericPrice = Number(input.pricePerHour);
  if (Number.isNaN(numericPrice) || numericPrice <= 0) {
    return { ok: false, error: 'Price per hour must be greater than 0.' };
  }
  const cleanPosterPath = (input.posterImagePath || '').trim();
  if (cleanPosterPath && !isPersistablePosterPath(cleanPosterPath)) {
    return { ok: false, error: 'Invalid poster image URL. Temporary preview URLs are not allowed.' };
  }

  const gameId = generateRecordId('game');
  const newGame: Game = {
    id: gameId,
    stationId: input.stationId,
    name: cleanName,
    description: input.description.trim() || `Play ${cleanName} on our dedicated gaming setup.`,
    pricePer30Min: numericPrice / 2,
    pricePerHour: Math.round(numericPrice),
    enabled: input.status === 'Hidden' ? false : input.enabled,
    status: input.status || (input.enabled ? 'Available' : 'Hidden'),
    comingSoon: input.comingSoon ?? input.status === 'Coming soon',
    archived: false,
    highlights: input.highlights || [],
    videoPath: input.videoPath?.trim() || '',
    displayOrder: input.displayOrder || 0,
    accentColor: '#e1267f',
  };

  const newPoster: Poster = {
    id: generateRecordId('poster'),
    gameId,
    stationId: input.stationId,
    title: newGame.name,
    subtitle: 'Featured Title',
    imagePath: cleanPosterPath,
    focalStyle: 'full',
    order: 1,
    enabled: true,
  };

  return tryUpdateStore((store) => ({
    ...store,
    games: [...store.games, newGame],
    posters: [...store.posters, newPoster],
  }));
}

export function updateGame(
  gameId: string,
  updates: Partial<Pick<Game, 'name' | 'description' | 'pricePer30Min' | 'pricePerHour' | 'enabled' | 'stationId' | 'status' | 'comingSoon' | 'archived' | 'highlights' | 'videoPath' | 'displayOrder'>>
): SaveStoreResult {
  if (updates.name !== undefined && !updates.name.trim()) {
    return { ok: false, error: 'Game name cannot be empty.' };
  }
  if (
    (updates.pricePerHour !== undefined &&
      (Number.isNaN(Number(updates.pricePerHour)) || Number(updates.pricePerHour) <= 0)) ||
    (updates.pricePer30Min !== undefined &&
      (Number.isNaN(Number(updates.pricePer30Min)) || Number(updates.pricePer30Min) <= 0))
  ) {
    return { ok: false, error: 'Price per hour must be greater than 0.' };
  }

  return tryUpdateStore((store) => {
    const cleanName = updates.name !== undefined ? updates.name.trim() : undefined;
    return {
      ...store,
      games: store.games.map((g) => {
        if (g.id !== gameId) return g;
        return {
          ...g,
          ...updates,
          name: cleanName !== undefined ? cleanName : g.name,
          description:
            updates.description !== undefined ? updates.description.trim() : g.description,
          pricePer30Min:
            updates.pricePerHour !== undefined
              ? Number(updates.pricePerHour) / 2
              : updates.pricePer30Min !== undefined
                ? Math.round(Number(updates.pricePer30Min))
                : g.pricePer30Min,
          pricePerHour:
            updates.pricePerHour !== undefined
              ? Math.round(Number(updates.pricePerHour))
              : updates.pricePer30Min !== undefined
                ? Math.round(Number(updates.pricePer30Min) * 2)
                : g.pricePerHour ?? g.pricePer30Min * 2,
          enabled:
            updates.status !== undefined
              ? updates.status !== 'Hidden'
              : updates.enabled !== undefined
                ? updates.enabled
                : g.enabled,
          status:
            updates.status ??
            (updates.comingSoon !== undefined && g.status !== 'Hidden'
              ? updates.comingSoon
                ? 'Coming soon'
                : 'Available'
              : g.status),
          comingSoon:
            updates.comingSoon ??
            (updates.status === 'Coming soon'
              ? true
              : updates.status === 'Available'
                ? false
                : g.comingSoon),
        };
      }),
      // Keep poster titles in sync when a game is renamed without altering unrelated fields
      posters:
        cleanName !== undefined
          ? store.posters.map((p) => (p.gameId === gameId ? { ...p, title: cleanName } : p))
          : store.posters,
    };
  });
}

export function deleteGame(gameId: string): SaveStoreResult {
  return tryUpdateStore((store) => {
    const hasBookings = store.bookings.some((b) =>
      b.sessions.some((s) => s.gameId === gameId)
    );
    if (hasBookings) {
      return {
        ...store,
        games: store.games.map((g) =>
          g.id === gameId
            ? {
                ...g,
                archived: true,
                enabled: false,
                status: 'Hidden',
              }
            : g
        ),
        posters: store.posters.map((p) =>
          p.gameId === gameId ? { ...p, enabled: false } : p
        ),
      };
    }
    return {
      ...store,
      games: store.games.filter((g) => g.id !== gameId),
      posters: store.posters.filter((p) => p.gameId !== gameId),
    };
  });
}

export function toggleGameEnabled(gameId: string): SaveStoreResult {
  return tryUpdateStore((store) => ({
    ...store,
    games: store.games.map((g) =>
      g.id === gameId
        ? {
            ...g,
            enabled: !g.enabled,
            status: g.enabled
              ? 'Hidden'
              : g.comingSoon
                ? 'Coming soon'
                : 'Available',
          }
        : g
    ),
  }));
}

// ---- Poster Management Operations ----

export function addPoster(input: {
  gameId: string;
  stationId: StationId;
  title: string;
  subtitle?: string;
  imagePath: string;
  makePrimary?: boolean;
}): SaveStoreResult {
  const cleanPath = (input.imagePath || '').trim();
  if (!isPersistablePosterPath(cleanPath)) {
    return {
      ok: false,
      error: 'Please upload a valid image or choose a preset before adding a poster.',
    };
  }

  return tryUpdateStore((store) => {
    const existingForGame = store.posters
      .filter((p) => p.gameId === input.gameId)
      .sort((a, b) => a.order - b.order);

    const makePrimary = Boolean(input.makePrimary);
    const poster: Poster = {
      id: generateRecordId('poster'),
      gameId: input.gameId,
      stationId: input.stationId,
      title: input.title.trim() || 'Game Poster',
      subtitle: input.subtitle?.trim() || '',
      imagePath: cleanPath,
      focalStyle: 'full',
      order: makePrimary
        ? 1
        : existingForGame.reduce((max, p) => Math.max(max, p.order), 0) + 1,
      enabled: true,
    };

    const nextPosters = makePrimary
      ? [
          ...store.posters.map((p) =>
            p.gameId === input.gameId ? { ...p, order: p.order + 1 } : p
          ),
          poster,
        ]
      : [...store.posters, poster];

    return {
      ...store,
      posters: nextPosters,
    };
  });
}

export function replacePoster(
  posterId: string,
  updates: Partial<Pick<Poster, 'title' | 'subtitle' | 'imagePath' | 'enabled'>>
): SaveStoreResult {
  if (updates.imagePath !== undefined && !isPersistablePosterPath(updates.imagePath)) {
    return {
      ok: false,
      error: 'Invalid poster image path. Please upload a JPG, PNG, WebP, or AVIF image.',
    };
  }

  return tryUpdateStore((store) => ({
    ...store,
    posters: store.posters.map((p) => (p.id === posterId ? { ...p, ...updates } : p)),
  }));
}

export function setPrimaryPoster(posterId: string): SaveStoreResult {
  return tryUpdateStore((store) => {
    const target = store.posters.find((p) => p.id === posterId);
    if (!target) return store;

    const siblings = store.posters
      .filter((p) => p.gameId === target.gameId)
      .sort((a, b) => a.order - b.order);

    const reordered = [target, ...siblings.filter((p) => p.id !== posterId)];
    const orderMap = new Map<string, number>();
    reordered.forEach((p, idx) => orderMap.set(p.id, idx + 1));

    return {
      ...store,
      posters: store.posters.map((p) =>
        orderMap.has(p.id) ? { ...p, order: orderMap.get(p.id)! } : p
      ),
    };
  });
}

export function removePoster(posterId: string): SaveStoreResult {
  return tryUpdateStore((store) => {
    const target = store.posters.find((p) => p.id === posterId);
    if (!target) return store;
    const remaining = store.posters.filter((p) => p.id !== posterId);
    // Re-normalize order for remaining posters of that game
    const siblings = remaining
      .filter((p) => p.gameId === target.gameId)
      .sort((a, b) => a.order - b.order);
    const orderMap = new Map<string, number>();
    siblings.forEach((p, idx) => orderMap.set(p.id, idx + 1));

    return {
      ...store,
      posters: remaining.map((p) =>
        orderMap.has(p.id) ? { ...p, order: orderMap.get(p.id)! } : p
      ),
    };
  });
}

export function reorderPoster(posterId: string, direction: 'up' | 'down'): SaveStoreResult {
  return tryUpdateStore((store) => {
    const target = store.posters.find((p) => p.id === posterId);
    if (!target) return store;

    const siblings = store.posters
      .filter((p) => p.gameId === target.gameId)
      .sort((a, b) => a.order - b.order);

    const index = siblings.findIndex((p) => p.id === posterId);
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || swapIndex < 0 || swapIndex >= siblings.length) return store;

    const swapped = [...siblings];
    const temp = swapped[index];
    swapped[index] = swapped[swapIndex];
    swapped[swapIndex] = temp;

    const newOrderMap = new Map<string, number>();
    swapped.forEach((p, i) => newOrderMap.set(p.id, i + 1));

    return {
      ...store,
      posters: store.posters.map((p) =>
        newOrderMap.has(p.id) ? { ...p, order: newOrderMap.get(p.id)! } : p
      ),
    };
  });
}

// ---- Slot Schedule Management Operations ----

export function setSlotDisabled(
  stationId: StationId,
  date: string,
  startTime: string,
  disabled: boolean,
  reason: string = 'Maintenance / Staff hold'
): SaveStoreResult {
  const endTime = minutesToTime(timeToMinutes(startTime) + BLOCK_DURATION_MINUTES);
  return updateStore((store) => {
    const filtered = store.slotOverrides.filter(
      (o) => !(
        o.stationId === stationId &&
        o.date === date &&
        o.state === 'disabled' &&
        sessionsOverlap(startTime, endTime, o.startTime, o.endTime)
      )
    );
    if (!disabled) {
      return { ...store, slotOverrides: filtered };
    }
    return {
      ...store,
      slotOverrides: [
        ...filtered,
        {
          id: generateRecordId('ov'),
          stationId,
          date,
          startTime,
          endTime,
          state: 'disabled',
          reason,
        },
      ],
    };
  });
}

export function addCustomSlot(
  stationId: StationId,
  date: string,
  startTime: string
): SaveStoreResult {
  const slotStart = minutesToTime(
    Math.floor(timeToMinutes(startTime) / BLOCK_DURATION_MINUTES) * BLOCK_DURATION_MINUTES
  );
  const endTime = minutesToTime(timeToMinutes(slotStart) + BLOCK_DURATION_MINUTES);
  return updateStore((store) => {
    const nextExtensions = store.scheduleExtensions.map((ext) =>
      ext.stationId === stationId && ext.date === date
        ? {
            ...ext,
            removedStartTimes: ext.removedStartTimes.filter((t) => {
              const time = timeToMinutes(t);
              return Number.isNaN(time) ||
                Math.floor(time / BLOCK_DURATION_MINUTES) * BLOCK_DURATION_MINUTES !== timeToMinutes(slotStart);
            }),
          }
        : ext
    );

    const exists = store.slotOverrides.some(
      (o) =>
        o.stationId === stationId &&
        o.date === date &&
        o.state === 'custom-added' &&
        Math.floor(timeToMinutes(o.startTime) / BLOCK_DURATION_MINUTES) *
          BLOCK_DURATION_MINUTES === timeToMinutes(slotStart)
    );
    if (exists) {
      return { ...store, scheduleExtensions: nextExtensions };
    }
    return {
      ...store,
      scheduleExtensions: nextExtensions,
      slotOverrides: [
        ...store.slotOverrides,
        {
          id: generateRecordId('slot'),
          stationId,
          date,
          startTime: slotStart,
          endTime,
          state: 'custom-added',
        },
      ],
    };
  });
}

export function removeUnbookedSlot(
  stationId: StationId,
  date: string,
  startTime: string
): SaveStoreResult {
  return updateStore((store) => {
    const startMinutes = timeToMinutes(startTime);
    const slotStart = Number.isNaN(startMinutes)
      ? startTime
      : minutesToTime(Math.floor(startMinutes / BLOCK_DURATION_MINUTES) * BLOCK_DURATION_MINUTES);
    const nextOverrides = store.slotOverrides.filter(
      (o) =>
        !(
          o.stationId === stationId &&
          o.date === date &&
          Math.floor(timeToMinutes(o.startTime) / BLOCK_DURATION_MINUTES) *
            BLOCK_DURATION_MINUTES === timeToMinutes(slotStart)
        )
    );

    const existingExt = store.scheduleExtensions.find(
      (ext) => ext.stationId === stationId && ext.date === date
    );
    let nextExtensions;
    if (existingExt) {
      nextExtensions = store.scheduleExtensions.map((ext) =>
        ext.stationId === stationId && ext.date === date
          ? {
              ...ext,
              removedStartTimes: Array.from(new Set([...ext.removedStartTimes, slotStart])),
            }
          : ext
      );
    } else {
      nextExtensions = [
        ...store.scheduleExtensions,
        {
          stationId,
          date,
          openTime: store.settings.operatingOpenTime,
          closeTime: store.settings.operatingCloseTime,
          removedStartTimes: [slotStart],
        },
      ];
    }

    return {
      ...store,
      slotOverrides: nextOverrides,
      scheduleExtensions: nextExtensions,
    };
  });
}

export function extendStationSchedule(
  stationId: StationId,
  date: string,
  openTime: string,
  closeTime: string
): SaveStoreResult {
  return updateStore((store) => {
    const existing = store.scheduleExtensions.find(
      (ext) => ext.stationId === stationId && ext.date === date
    );
    if (existing) {
      return {
        ...store,
        scheduleExtensions: store.scheduleExtensions.map((ext) =>
          ext.stationId === stationId && ext.date === date
            ? { ...ext, openTime, closeTime, removedStartTimes: [] }
            : ext
        ),
      };
    }
    return {
      ...store,
      scheduleExtensions: [
        ...store.scheduleExtensions,
        {
          stationId,
          date,
          openTime,
          closeTime,
          removedStartTimes: [],
        },
      ],
    };
  });
}

// ---- Settings Operations ----

export function updateSettings(partial: Partial<AppSettings>): SaveStoreResult {
  const currentSettings = loadStore().settings;
  const open24Hours = partial.open24Hours ?? currentSettings.open24Hours;
  if (!open24Hours) {
    const openMinutes = timeToMinutes(
      partial.operatingOpenTime ?? currentSettings.operatingOpenTime
    );
    const closeMinutes = timeToMinutes(
      partial.operatingCloseTime ?? currentSettings.operatingCloseTime
    );
    if (
      Number.isNaN(openMinutes) ||
      Number.isNaN(closeMinutes) ||
      closeMinutes <= openMinutes
    ) {
      return { ok: false, error: 'Closing time must be later than opening time.' };
    }
  }

  return tryUpdateStore((store) => ({
    ...store,
    settings: {
      ...store.settings,
      ...partial,
      printerPreferences: {
        ...store.settings.printerPreferences,
        ...(partial.printerPreferences || {}),
      },
    },
  }));
}
