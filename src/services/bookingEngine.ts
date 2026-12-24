import {
  BookedSession,
  Booking,
  ComputedTimeSlot,
  CustomerDetails,
  DraftSessionInput,
  GameCentreStore,
  StationId,
} from '../types/models';
import {
  BLOCK_DURATION_MINUTES,
  getCafeDateString,
  getCafeMinutes,
  getHourlySlotsOverlapping,
  isValidDateString,
  isValidSlotAlignedRange,
  minutesToTime,
  sessionsOverlap,
  splitIntoHourlyBlocks,
  timeToMinutes,
} from '../utils/dateTime';
import {
  calculateBookingTotal,
  calculateSessionQuote,
  getGamePricePerHour,
} from '../utils/priceCalculator';
import { generateRecordId, generateUniqueBookingId } from '../utils/bookingId';
import { validateCheckoutForm } from '../utils/validators';
import { isGameComingSoon } from '../utils/gameStatus';

/**
 * Returns all active (non-cancelled, non-released) booked sessions occupying a station on a date.
 */
export function getActiveSessionsForStationDate(
  store: GameCentreStore,
  stationId: StationId,
  date: string
): Array<{ bookingId: string; customerName: string; session: BookedSession }> {
  const results: Array<{ bookingId: string; customerName: string; session: BookedSession }> = [];

  for (const booking of store.bookings) {
    if (booking.status === 'Cancelled') continue;
    for (const session of booking.sessions) {
      if (session.released) continue;
      if (session.stationId === stationId && session.date === date) {
        results.push({
          bookingId: booking.id,
          customerName: booking.customer.name,
          session,
        });
      }
    }
  }

  return results;
}

/**
 * Computes all hourly time slots for a physical station on a specific date,
 * incorporating global operating hours, station schedule extensions, custom-added slots,
 * removed unbooked slots, admin disabled slots, and active bookings.
 */
export function getComputedSlotsForStation(
  store: GameCentreStore,
  stationId: StationId,
  date: string,
  now: Date = new Date()
): ComputedTimeSlot[] {
  const extension = store.scheduleExtensions.find(
    (ext) => ext.stationId === stationId && ext.date === date
  );

  const openTime = store.settings.open24Hours
    ? '00:00'
    : extension?.openTime || store.settings.operatingOpenTime || '09:00';
  const closeTime = store.settings.open24Hours
    ? '24:00'
    : extension?.closeTime || store.settings.operatingCloseTime || '22:00';
  const removedSet = new Set(
    (extension?.removedStartTimes || []).map((time) => {
      const minutes = timeToMinutes(time);
      return Number.isNaN(minutes)
        ? time
        : minutesToTime(Math.floor(minutes / BLOCK_DURATION_MINUTES) * BLOCK_DURATION_MINUTES);
    })
  );

  const openMins = timeToMinutes(openTime);
  const closeMins = timeToMinutes(closeTime);

  // Build unique set of hourly start times.
  const slotMap = new Map<string, { startTime: string; endTime: string; isCustomAdded: boolean }>();

  if (!Number.isNaN(openMins) && !Number.isNaN(closeMins) && closeMins > openMins) {
    const firstStart = Math.ceil(openMins / BLOCK_DURATION_MINUTES) * BLOCK_DURATION_MINUTES;
    for (let t = firstStart; t + BLOCK_DURATION_MINUTES <= closeMins; t += BLOCK_DURATION_MINUTES) {
      const startTime = minutesToTime(t);
      if (removedSet.has(startTime)) continue;
      slotMap.set(startTime, {
        startTime,
        endTime: minutesToTime(t + BLOCK_DURATION_MINUTES),
        isCustomAdded: false,
      });
    }
  }

  // Merge custom-added slots for this station/date
  const overridesForDay = store.slotOverrides.filter(
    (o) => o.stationId === stationId && o.date === date
  );

  for (const ov of overridesForDay) {
    if (ov.state === 'custom-added') {
      const overrideMinutes = timeToMinutes(ov.startTime);
      if (Number.isNaN(overrideMinutes)) continue;
      const startTime = minutesToTime(
        Math.floor(overrideMinutes / BLOCK_DURATION_MINUTES) * BLOCK_DURATION_MINUTES
      );
      slotMap.set(startTime, {
        startTime,
        endTime: minutesToTime(timeToMinutes(startTime) + BLOCK_DURATION_MINUTES),
        isCustomAdded: true,
      });
    }
  }

  const disabledOverrides = overridesForDay.filter((ov) => ov.state === 'disabled');

  const activeBookings: Array<{
    bookingId?: string;
    customerName?: string;
    session: BookedSession;
  }> = [
    ...getActiveSessionsForStationDate(store, stationId, date),
    ...(store.publicBookedRanges || [])
      .filter((range) => range.stationId === stationId && range.date === date)
      .map((range) => ({
        session: {
          id: 'public-booked-range',
          stationId: range.stationId,
          stationName: '',
          gameId: '',
          gameName: '',
          date: range.date,
          startTime: range.startTime,
          endTime: range.endTime,
          durationMinutes: timeToMinutes(range.endTime) - timeToMinutes(range.startTime),
          blockCount: 0,
          capturedRate: 0,
          total: 0,
        },
      })),
  ];
  const today = getCafeDateString(now);
  const currentMinutes = getCafeMinutes(now);

  // Ensure any slot currently occupied by an active booking always appears
  for (const active of activeBookings) {
    const blocks = getHourlySlotsOverlapping(active.session.startTime, active.session.endTime);
    for (const block of blocks) {
      if (!slotMap.has(block.startTime)) {
        slotMap.set(block.startTime, {
          startTime: block.startTime,
          endTime: block.endTime,
          isCustomAdded: false,
        });
      }
    }
  }

  const sortedStarts = Array.from(slotMap.keys()).sort(
    (a, b) => timeToMinutes(a) - timeToMinutes(b)
  );

  const visibleStarts = sortedStarts.filter((startTime) => {
    if (!isValidDateString(date) || date < today) return false;
    if (date !== today) return true;
    const startMinutes = timeToMinutes(startTime);
    const endMinutes = timeToMinutes(slotMap.get(startTime)!.endTime);
    return (
      currentMinutes < startMinutes + 15 &&
      currentMinutes < endMinutes
    );
  });

  return visibleStarts.map((startTime) => {
    const base = slotMap.get(startTime)!;
    const occupying = activeBookings.find((item) =>
      sessionsOverlap(base.startTime, base.endTime, item.session.startTime, item.session.endTime)
    );

    if (occupying) {
      return {
        stationId,
        date,
        startTime: base.startTime,
        endTime: base.endTime,
        status: 'booked',
        bookingId: occupying.bookingId,
        gameName: occupying.session.gameName || undefined,
        customerName: occupying.customerName,
        isCustomAdded: base.isCustomAdded,
      };
    }

    const disabledOverride = disabledOverrides.find((override) =>
      sessionsOverlap(base.startTime, base.endTime, override.startTime, override.endTime)
    );
    if (disabledOverride) {
      return {
        stationId,
        date,
        startTime: base.startTime,
        endTime: base.endTime,
        status: 'disabled',
        reason: disabledOverride.reason || 'Unavailable',
        isCustomAdded: base.isCustomAdded,
      };
    }

    return {
      stationId,
      date,
      startTime: base.startTime,
      endTime: base.endTime,
      status: 'available',
      isCustomAdded: base.isCustomAdded,
    };
  });
}

export interface SessionValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates a single session request against station/game status, hourly rules,
 * available schedule blocks, disabled overrides, and existing active bookings.
 */
export function validateSessionRequest(
  store: GameCentreStore,
  session: DraftSessionInput,
  now: Date = new Date()
): SessionValidationResult {
  const station = store.stations.find((s) => s.id === session.stationId);
  if (!station || !station.enabled) {
    return { valid: false, error: 'Selected gaming station is currently unavailable.' };
  }

  const game = store.games.find(
    (g) => g.id === session.gameId && g.stationId === session.stationId
  );
  if (!game) {
    return { valid: false, error: 'Selected game does not belong to this gaming station.' };
  }
  if (isGameComingSoon(game)) {
    return { valid: false, error: `"${game.name}" is coming soon and cannot be booked yet.` };
  }
  if (game.status === 'Hidden' || game.archived) {
    return { valid: false, error: `"${game.name}" is hidden and cannot be booked.` };
  }
  if (!game.enabled) {
    return { valid: false, error: `"${game.name}" is currently disabled and cannot be booked.` };
  }

  const minDuration = Math.max(
    BLOCK_DURATION_MINUTES,
    store.settings.minBookingDurationMinutes || BLOCK_DURATION_MINUTES
  );
  if (!isValidSlotAlignedRange(session.startTime, session.endTime, minDuration)) {
    return {
      valid: false,
      error: `Booking must be at least ${minDuration} minutes in one-hour increments.`,
    };
  }

  if (!isValidDateString(session.date)) {
    return { valid: false, error: 'Selected date is invalid.' };
  }
  const today = getCafeDateString(now);
  if (session.date < today) {
    return { valid: false, error: 'Cannot book a date that has already passed.' };
  }
  if (
    session.date === today &&
    (
      timeToMinutes(session.startTime) + 15 <= getCafeMinutes(now) ||
      timeToMinutes(session.endTime) <= getCafeMinutes(now)
    )
  ) {
    return { valid: false, error: 'The 15-minute grace period for this session has passed.' };
  }

  const computedSlots = getComputedSlotsForStation(store, session.stationId, session.date, now);
  const slotByStart = new Map(computedSlots.map((s) => [s.startTime, s]));
  const requiredBlocks = splitIntoHourlyBlocks(session.startTime, session.endTime);

  for (const block of requiredBlocks) {
    const slot = slotByStart.get(block.startTime);
    if (!slot) {
      return {
        valid: false,
        error: `Slot ${block.startTime}–${block.endTime} is outside scheduled hours for ${station.shortName}.`,
      };
    }
    if (slot.status === 'booked') {
      return {
        valid: false,
        error: `${station.shortName} is already booked during ${block.startTime}–${block.endTime} (${slot.gameName || 'existing booking'}).`,
      };
    }
    if (slot.status === 'disabled') {
      return {
        valid: false,
        error: `${station.shortName} slot ${block.startTime}–${block.endTime} is disabled by staff.`,
      };
    }
  }

  return { valid: true };
}

export interface MultiSessionValidationResult {
  valid: boolean;
  errors: string[];
  conflictingSessionIds: string[];
}

/**
 * Validates all sessions in a single or multi-session checkout:
 * - Each session must pass station/game/slot availability validation.
 * - No two sessions in the same checkout may overlap on the same physical station & date.
 * - Different physical stations CAN overlap simultaneously.
 */
export function validateAllDraftSessions(
  store: GameCentreStore,
  sessions: DraftSessionInput[],
  now: Date = new Date()
): MultiSessionValidationResult {
  const errors: string[] = [];
  const conflictingIds = new Set<string>();

  if (sessions.length === 0) {
    return {
      valid: false,
      errors: ['Please add at least one gaming session to checkout.'],
      conflictingSessionIds: [],
    };
  }

  for (const session of sessions) {
    const check = validateSessionRequest(store, session, now);
    if (!check.valid) {
      errors.push(check.error || 'Invalid session selected.');
      conflictingIds.add(session.id);
    }
  }

  // Pairwise overlap check within the same checkout cart on the same physical station & date
  for (let i = 0; i < sessions.length; i += 1) {
    for (let j = i + 1; j < sessions.length; j += 1) {
      const a = sessions[i];
      const b = sessions[j];
      if (
        a.stationId === b.stationId &&
        a.date === b.date &&
        sessionsOverlap(a.startTime, a.endTime, b.startTime, b.endTime)
      ) {
        const station = store.stations.find((s) => s.id === a.stationId);
        const label = station?.shortName || a.stationId;
        errors.push(
          `Two sessions in your checkout overlap on ${label} (${a.startTime}–${a.endTime} and ${b.startTime}–${b.endTime}).`
        );
        conflictingIds.add(a.id);
        conflictingIds.add(b.id);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    conflictingSessionIds: Array.from(conflictingIds),
  };
}

export type CreateBookingResult =
  | { ok: true; booking: Booking }
  | { ok: false; errors: string[]; conflictingSessionIds: string[] };

/**
 * Pure atomic booking builder: validates customer form + every session, captures price snapshots,
 * generates a unique Booking ID, and returns a Confirmed Booking object.
 */
export function buildConfirmedBooking(
  store: GameCentreStore,
  draftSessions: DraftSessionInput[],
  customer: CustomerDetails,
  disclaimerAccepted: boolean,
  now: Date = new Date()
): CreateBookingResult {
  const formCheck = validateCheckoutForm({
    customer,
    disclaimerAccepted,
    sessionCount: draftSessions.length,
  });

  if (!formCheck.valid) {
    return {
      ok: false,
      errors: Object.values(formCheck.errors).filter((v): v is string => Boolean(v)),
      conflictingSessionIds: [],
    };
  }

  const sessionsCheck = validateAllDraftSessions(store, draftSessions, now);
  if (!sessionsCheck.valid) {
    return {
      ok: false,
      errors: sessionsCheck.errors,
      conflictingSessionIds: sessionsCheck.conflictingSessionIds,
    };
  }

  const bookedSessions: BookedSession[] = draftSessions.map((draft) => {
    const station = store.stations.find((s) => s.id === draft.stationId)!;
    const game = store.games.find((g) => g.id === draft.gameId)!;
    const quote = calculateSessionQuote(
      draft.startTime,
      draft.endTime,
      getGamePricePerHour(game)
    );

    return {
      id: generateRecordId('sess'),
      stationId: station.id,
      stationName: station.name,
      gameId: game.id,
      gameName: game.name,
      date: draft.date,
      startTime: draft.startTime,
      endTime: draft.endTime,
      durationMinutes: quote.durationMinutes,
      blockCount: quote.blockCount,
      capturedRate: quote.ratePerSlot,
      total: quote.sessionTotal,
    };
  });

  const existingIds = store.bookings.map((b) => b.id);
  const bookingId = generateUniqueBookingId(existingIds);
  const createdAt = now.toISOString();

  const booking: Booking = {
    id: bookingId,
    customer: {
      name: customer.name.trim(),
      mobile: customer.mobile.trim(),
    },
    createdAt,
    status: 'Confirmed',
    disclaimerAccepted: true,
    sessions: bookedSessions,
    total: calculateBookingTotal(bookedSessions.map((s) => s.total)),
    history: [
      {
        timestamp: createdAt,
        action: 'Booking Confirmed',
        note: `${bookedSessions.length} session(s) booked via customer website`,
      },
    ],
  };

  return { ok: true, booking };
}
