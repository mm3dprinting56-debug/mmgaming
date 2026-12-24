import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createSeedData } from '../data/seedData';
import {
  buildConfirmedBooking,
  getComputedSlotsForStation,
  validateAllDraftSessions,
  validateSessionRequest,
} from '../services/bookingEngine';
import { calculateSessionQuote } from './priceCalculator';
import { getCafeDateString, getCafeMinutes, sessionsOverlap } from './dateTime';
import { calculateDailyReport } from './reportCalculator';

const cafeDate = (time: string) => new Date(`2026-12-08T${time}+05:30`);
const testNow = cafeDate('08:00:00');

describe('Game Centre Booking Engine — Core Rules', () => {
  it('uses the cafe timezone for server timestamps', () => {
    const now = new Date('2026-12-08T19:00:00.000Z');
    assert.equal(getCafeDateString(now), '2026-12-09');
    assert.equal(getCafeMinutes(now), 30);
  });

  it('calculates hourly block counts and session totals accurately', () => {
    const q60 = calculateSessionQuote('10:00', '11:00', 300);
    assert.equal(q60.durationMinutes, 60);
    assert.equal(q60.blockCount, 1);
    assert.equal(q60.sessionTotal, 300);

    const q120 = calculateSessionQuote('16:00', '18:00', 240);
    assert.equal(q120.durationMinutes, 120);
    assert.equal(q120.blockCount, 2);
    assert.equal(q120.sessionTotal, 480);
  });

  it('rejects bookings shorter than one hour or misaligned with hourly slots', () => {
    const store = createSeedData(cafeDate('10:00:00'));
    const today = getCafeDateString(cafeDate('10:00:00'));

    const resShort = buildConfirmedBooking(
      store,
      [{ id: 'd1', stationId: 'ps5', gameId: 'gta-6', date: today, startTime: '16:00', endTime: '16:30' }],
      { name: 'Test User', mobile: '9876543210' },
      true,
      testNow
    );
    assert.equal(resShort.ok, false);

    const resMisaligned = buildConfirmedBooking(
      store,
      [{ id: 'd2', stationId: 'ps5', gameId: 'gta-6', date: today, startTime: '16:30', endTime: '17:30' }],
      { name: 'Test User', mobile: '9876543210' },
      true,
      testNow
    );
    assert.equal(resMisaligned.ok, false);
  });

  it('hides elapsed hourly slots and keeps legacy half-hour bookings blocking their hour', () => {
    const store = createSeedData(cafeDate('10:00:00'));
    const today = getCafeDateString(cafeDate('10:00:00'));
    store.bookings.push({
      id: 'GC-LEGACY-BOOKING',
      customer: { name: 'Legacy Customer', mobile: '9876543210' },
      createdAt: '2026-12-08T09:00:00.000Z',
      status: 'Confirmed',
      disclaimerAccepted: true,
      sessions: [{
        id: 'legacy-half-hour',
        stationId: 'ps5',
        stationName: 'Screen 1 – PS5',
        gameId: 'gta-6',
        gameName: 'GTA 6',
        date: today,
        startTime: '09:30',
        endTime: '10:00',
        durationMinutes: 30,
        blockCount: 1,
        capturedRate: 150,
        total: 150,
      }],
      total: 150,
      history: [],
    });

    const slots = getComputedSlotsForStation(store, 'ps5', today, testNow);
    assert.equal(slots.length, 16);
    assert.equal(slots.find((slot) => slot.startTime === '09:00')?.status, 'booked');
    assert.equal(slots.find((slot) => slot.startTime === '10:00')?.status, 'available');
    assert.equal(slots.some((slot) => slot.startTime === '07:00'), false);
    assert.equal(validateSessionRequest(store, {
      id: 'legacy-hour-conflict',
      stationId: 'ps5',
      gameId: 'gta-6',
      date: today,
      startTime: '09:00',
      endTime: '10:00',
    }, testNow).valid, false);
  });

  it('hides slots outside the grace window and rejects invalid booking dates', () => {
    const now = cafeDate('10:30:00');
    const store = createSeedData(now);
    const today = getCafeDateString(now);
    const slots = getComputedSlotsForStation(store, 'ps5', today, now);

    assert.equal(slots.some((slot) => slot.startTime === '10:00'), false);
    assert.equal(slots.find((slot) => slot.startTime === '11:00')?.status, 'booked');
    assert.equal(slots.find((slot) => slot.startTime === '12:00')?.status, 'available');
    assert.equal(
      getComputedSlotsForStation(store, 'ps5', '2026-12-07', now).length,
      0
    );

    const expiredSession = {
      id: 'expired-session',
      stationId: 'ps5' as const,
      gameId: 'gta-6',
      date: today,
      startTime: '10:00',
      endTime: '11:00',
    };
    const invalidDateSession = { ...expiredSession, date: '2026-02-30', startTime: '12:00', endTime: '13:00' };
    const pastDateSession = { ...expiredSession, date: '2026-12-07', startTime: '12:00', endTime: '13:00' };

    assert.match(validateSessionRequest(store, expiredSession, now).error || '', /grace period/i);
    assert.match(validateSessionRequest(store, invalidDateSession, now).error || '', /date is invalid/i);
    assert.match(validateSessionRequest(store, pastDateSession, now).error || '', /already passed/i);
  });

  it('keeps a slot selectable during the first 14 minutes and 59 seconds after its start', () => {
    const now = cafeDate('12:10:00');
    const store = createSeedData(now);
    store.bookings = [];
    store.publicBookedRanges = [];
    const today = getCafeDateString(now);
    const session = {
      id: 'grace-window',
      stationId: 'ps5' as const,
      gameId: 'gta-6',
      date: today,
      startTime: '12:00',
      endTime: '13:00',
    };

    assert.equal(
      getComputedSlotsForStation(store, 'ps5', today, cafeDate('12:10:00'))
        .some((slot) => slot.startTime === '12:00' && slot.status === 'available'),
      true
    );
    assert.equal(validateSessionRequest(store, session, cafeDate('12:14:00')).valid, true);
    assert.equal(
      getComputedSlotsForStation(store, 'ps5', today, cafeDate('12:14:00'))
        .some((slot) => slot.startTime === '12:00'),
      true
    );
    assert.equal(
      getComputedSlotsForStation(store, 'ps5', today, cafeDate('12:15:00'))
        .some((slot) => slot.startTime === '12:00'),
      false
    );
    assert.equal(validateSessionRequest(store, session, cafeDate('12:15:00')).valid, false);
  });

  it('uses public booked ranges without exposing booking or customer details', () => {
    const store = createSeedData(cafeDate('10:00:00'));
    store.bookings = [];
    store.publicBookedRanges = [
      { stationId: 'ps5', date: '2026-12-09', startTime: '13:00', endTime: '14:00' },
    ];

    const slots = getComputedSlotsForStation(store, 'ps5', '2026-12-09', testNow);
    const bookedSlot = slots.find((slot) => slot.startTime === '13:00');
    assert.equal(bookedSlot?.status, 'booked');
    assert.equal(bookedSlot?.bookingId, undefined);
    assert.equal(bookedSlot?.customerName, undefined);
    assert.equal(bookedSlot?.gameName, undefined);
    assert.equal(
      validateSessionRequest(store, {
        id: 'public-range-conflict',
        stationId: 'ps5',
        gameId: 'gta-6',
        date: '2026-12-09',
        startTime: '13:00',
        endTime: '14:00',
      }, testNow).valid,
      false
    );
  });

  it('prevents overlapping bookings on the same physical station (including shared PS4 games)', () => {
    const store = createSeedData(cafeDate('10:00:00'));
    const today = getCafeDateString(cafeDate('10:00:00'));

    // PS4 already has GTA 5 booked from 14:00–15:00 in seed data.
    // Booking God of War 3 on PS4 from 14:00–15:00 MUST fail!
    const conflictCheck = validateAllDraftSessions(store, [
      {
        id: 'd-ps4-overlap',
        stationId: 'ps4',
        gameId: 'god-of-war-3',
        date: today,
        startTime: '14:00',
        endTime: '15:00',
      },
    ], testNow);
    assert.equal(conflictCheck.valid, false);
    assert.equal(conflictCheck.conflictingSessionIds.includes('d-ps4-overlap'), true);

    // Adjacent slot 15:00–16:00 does NOT overlap
    assert.equal(sessionsOverlap('14:00', '15:00', '15:00', '16:00'), false);
    const adjacentCheck = validateAllDraftSessions(store, [
      {
        id: 'd-ps4-adj',
        stationId: 'ps4',
        gameId: 'god-of-war-3',
        date: today,
        startTime: '15:00',
        endTime: '16:00',
      },
    ], testNow);
    assert.equal(adjacentCheck.valid, true);
  });

  it('allows simultaneous bookings on DIFFERENT physical stations under one unique Booking ID', () => {
    const store = createSeedData(cafeDate('10:00:00'));
    const today = getCafeDateString(cafeDate('10:00:00'));

    const res = buildConfirmedBooking(
      store,
      [
        { id: 'd1', stationId: 'ps5', gameId: 'gta-6', date: today, startTime: '17:00', endTime: '18:00' },
        { id: 'd2', stationId: 'system', gameId: 'forza-horizon', date: today, startTime: '17:00', endTime: '18:00' },
      ],
      { name: 'Vikram Rao', mobile: '9988776655' },
      true,
      testNow
    );

    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.booking.status, 'Confirmed');
      assert.equal(res.booking.sessions.length, 2);
      assert.equal(res.booking.total, 540); // 300 + 240
      assert.equal(res.booking.sessions[0].blockCount, 1);
      assert.equal(res.booking.sessions[0].capturedRate, 300);
      assert.match(res.booking.id, /^GC\d{4}$/);
    }
  });

  it('blocks multi-session checkout atomically if ANY session conflicts with another or a disabled slot', () => {
    const store = createSeedData(cafeDate('10:00:00'));
    const today = getCafeDateString(cafeDate('10:00:00'));

    // System 13:00–13:30 is disabled in seed data, so its containing hour is unavailable.
    const res = buildConfirmedBooking(
      store,
      [
        { id: 'ok-1', stationId: 'ps5', gameId: 'gta-6', date: today, startTime: '18:00', endTime: '19:00' },
        { id: 'bad-disabled', stationId: 'system', gameId: 'assetto-corsa', date: today, startTime: '13:00', endTime: '14:00' },
      ],
      { name: 'Priya Menon', mobile: '9123456789' },
      true,
      testNow
    );

    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.conflictingSessionIds.includes('bad-disabled'), true);
    }
  });

  it('requires disclaimer acceptance and valid customer details', () => {
    const store = createSeedData(cafeDate('10:00:00'));
    const today = getCafeDateString(cafeDate('10:00:00'));

    const res = buildConfirmedBooking(
      store,
      [{ id: 'd1', stationId: 'ps5', gameId: 'gta-6', date: today, startTime: '18:00', endTime: '19:00' }],
      { name: 'Priya Menon', mobile: '9123456789' },
      false,
      testNow
    );
    assert.equal(res.ok, false);
  });

  it('rejects bookings for coming-soon games but allows them after they become available', () => {
    const store = createSeedData(cafeDate('10:00:00'));
    const today = getCafeDateString(cafeDate('10:00:00'));
    const session = {
      id: 'jcb-coming-soon',
      stationId: 'jcb-sand' as const,
      gameId: 'jcb-sand-game',
      date: today,
      startTime: '18:00',
      endTime: '19:00',
    };

    const rejected = buildConfirmedBooking(
      store,
      [session],
      { name: 'Test User', mobile: '9876543210' },
      true,
      testNow
    );
    assert.equal(rejected.ok, false);
    if (!rejected.ok) {
      assert.match(rejected.errors.join(' '), /coming soon/i);
    }

    const jcb = store.games.find((game) => game.id === 'jcb-sand-game');
    assert.ok(jcb);
    jcb.comingSoon = false;
    jcb.status = 'Available';

    const allowed = buildConfirmedBooking(
      store,
      [session],
      { name: 'Test User', mobile: '9876543210' },
      true,
      testNow
    );
    assert.equal(allowed.ok, true);
  });

  it('releases cancelled booking slots back to available and excludes cancelled bookings from daily revenue', () => {
    const store = createSeedData(cafeDate('10:00:00'));
    const today = getCafeDateString(cafeDate('10:00:00'));

    // Seed has a Cancelled booking on jcb-sand 15:00–15:30 -> its hour is available.
    const jcbSlots = getComputedSlotsForStation(store, 'jcb-sand', today, testNow);
    const slot15 = jcbSlots.find((s) => s.startTime === '15:00');
    assert.equal(slot15?.status, 'available');

    // Daily report values remain based on stored historical booking totals.
    const report = calculateDailyReport(store, today);
    assert.equal(report.totalRevenue, 740);
    assert.equal(report.cancelledValue, 100);
    assert.equal(report.cancelledBookings, 1);
  });
});
