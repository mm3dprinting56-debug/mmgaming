function createBookingHold_(payload) {
  if (!payload || !isUuid_(payload.clientRequestId)) {
    return apiResult_(false, null, 'The booking request ID is invalid.', 'INVALID_REQUEST');
  }
  var sessions = normalizeBookingSessions_(payload.sessions);
  if (!sessions) {
    return apiResult_(false, null, 'Select at least one valid session.', 'INVALID_SESSIONS');
  }

  var fingerprint = fingerprintOtpSessions_(sessions);
  var now = new Date();
  var result = withScriptLock_(function () {
    var existing = findSheetRecord_('BookingHolds', 'clientRequestId', payload.clientRequestId);
    if (existing && existing.record.status === 'Converted') {
      return { errorCode: 'BOOKING_ALREADY_CREATED', message: 'This request already created a booking.' };
    }

    var activeExisting = existing && isBookingHoldActive_(existing.record, now);
    var excludedHoldId = activeExisting ? existing.record.id : '';
    if (activeExisting && existing.record.sessionsFingerprint === 'fp:' + fingerprint) {
      return {
        holdId: existing.record.id,
        clientRequestId: payload.clientRequestId,
        expiresAt: existing.record.expiresAt,
        serverTime: now.toISOString(),
      };
    }

    var context = getBackendBookingContext_();
    var validation = validateBookingSessions_(sessions, now, excludedHoldId, context);
    if (!validation.valid) {
      return { errorCode: validation.errorCode, message: validation.message };
    }

    var holdId = activeExisting ? existing.record.id : Utilities.getUuid();
    var expiresAt = new Date(now.getTime() + BOOKING_HOLD_SECONDS * 1000).toISOString();
    var holdRecord = {
      id: holdId,
      clientRequestId: payload.clientRequestId,
      createdAt: now.toISOString(),
      expiresAt: expiresAt,
      status: 'Active',
      sessionsFingerprint: 'fp:' + fingerprint,
      sessionsJson: JSON.stringify(sessions),
    };

    if (existing) {
      updateSheetRecordAtRow_('BookingHolds', existing.rowNumber, holdRecord);
    } else {
      appendSheetRecord_('BookingHolds', holdRecord);
    }

    return {
      holdId: holdId,
      clientRequestId: payload.clientRequestId,
      expiresAt: expiresAt,
      serverTime: now.toISOString(),
    };
  });

  if (result.errorCode) {
    return apiResult_(false, null, result.message, result.errorCode);
  }
  return apiResult_(true, result, 'Sessions held for three minutes.', '');
}

function releaseBookingHold_(payload) {
  if (!payload || !isUuid_(payload.clientRequestId) || !isUuid_(payload.holdId)) {
    return apiResult_(false, null, 'The booking hold request is invalid.', 'INVALID_REQUEST');
  }

  var result = withScriptLock_(function () {
    var stored = findSheetRecord_('BookingHolds', 'id', payload.holdId);
    if (!stored || stored.record.clientRequestId !== payload.clientRequestId) {
      return { errorCode: 'HOLD_NOT_FOUND', message: 'This booking hold was not found.' };
    }
    if (stored.record.status === 'Converted') {
      return { errorCode: 'HOLD_ALREADY_CONVERTED', message: 'A confirmed booking already uses this hold.' };
    }
    if (stored.record.status !== 'Released') {
      updateSheetRecordAtRow_('BookingHolds', stored.rowNumber, { status: 'Released' });
      readSheetRecords_('EmailCodes').forEach(function (record) {
        if (record.holdId === payload.holdId && !record.usedAt) {
          updateSheetRecordFields_('EmailCodes', 'requestId', record.requestId, {
            usedAt: 'HOLD_RELEASED',
          });
        }
      });
    }
    return { released: true };
  });

  if (result.errorCode) {
    return apiResult_(false, null, result.message, result.errorCode);
  }
  return apiResult_(true, result, 'Booking hold released.', '');
}

function verifyOtpAndCreateBooking_(payload) {
  var validated = validateOtpRequestPayload_(payload);
  if (!validated.valid) {
    return apiResult_(false, null, validated.message, validated.errorCode);
  }
  if (
    !isUuid_(payload.clientRequestId) ||
    !isUuid_(payload.requestId) ||
    !isUuid_(payload.holdId) ||
    typeof payload.code !== 'string' ||
    !/^\d{6}$/.test(payload.code)
  ) {
    return apiResult_(false, null, 'The booking confirmation request is invalid.', 'INVALID_REQUEST');
  }
  if (payload.disclaimerAccepted !== true) {
    return apiResult_(false, null, 'Accept the gaming disclaimer before confirming.', 'DISCLAIMER_REQUIRED');
  }

  var fingerprint = fingerprintOtpSessions_(validated.sessions);
  var now = new Date();
  var result = withScriptLock_(function () {
    var context = getBackendBookingContext_();
    var existingBooking = findSheetRecord_('Bookings', 'clientRequestId', payload.clientRequestId);

    if (existingBooking && existingBooking.record.status === 'Confirmed') {
      var existingOtp = getOtpRecordForBooking_(payload, validated.customer, fingerprint, now, true);
      if (existingOtp.errorCode) return existingOtp;
      if (
        !bookingMatchesRequest_(
          existingBooking.record,
          context.bookingSessions,
          validated.customer,
          fingerprint
        )
      ) {
        return { errorCode: 'REQUEST_ID_REUSED', message: 'This booking request ID is already bound to different details.' };
      }

      finalizeBookingHoldAndOtp_(payload, existingOtp.stored, now);
      linkGuestCustomerBooking_(
        existingBooking.record.customerId,
        validated.customer,
        existingBooking.record.id,
        now
      );
      return {
        booking: buildBookingConfirmation_(
          existingBooking.record,
          context.bookingSessions,
          context.bookingHistory
        ),
      };
    }
    if (existingBooking) {
      return { errorCode: 'BOOKING_PROCESSING', message: 'This booking is being finalized. Retry the same confirmation request shortly.' };
    }

    var hold = findSheetRecord_('BookingHolds', 'id', payload.holdId);
    if (
      !hold ||
      hold.record.clientRequestId !== payload.clientRequestId ||
      hold.record.sessionsFingerprint !== 'fp:' + fingerprint ||
      !isBookingHoldActive_(hold.record, now)
    ) {
      return { errorCode: 'HOLD_EXPIRED', message: 'Your slot hold expired. Your selections are saved; select them again to start a new hold.' };
    }

    var otpResult = getOtpRecordForBooking_(payload, validated.customer, fingerprint, now, false);
    if (otpResult.errorCode) return otpResult;

    var validation = validateBookingSessions_(validated.sessions, now, payload.holdId, context);
    if (!validation.valid) {
      return { errorCode: validation.errorCode, message: validation.message };
    }

    var bookingId = generateUniqueBookingId_(payload.clientRequestId, context.bookings);
    var customer = getOrCreateGuestCustomer_(validated.customer, context.customers, now);
    var bookingSessions = buildBookingSessions_(validated.sessions, bookingId, context);
    bookingSessions.forEach(function (session) {
      upsertBookingSession_(session);
    });

    var createdAt = now.toISOString();
    var total = bookingSessions.reduce(function (sum, session) {
      return sum + session.total;
    }, 0);
    var bookingRecord = {
      id: bookingId,
      customerId: customer.id,
      customerName: validated.customer.name,
      customerMobile: validated.customer.mobile,
      customerEmail: validated.customer.email,
      createdAt: createdAt,
      status: 'Confirmed',
      disclaimerAccepted: true,
      total: total,
      source: 'Customer Web',
      clientRequestId: payload.clientRequestId,
    };

    appendBookingHistoryOnce_(bookingId, createdAt, bookingSessions.length);
    appendSheetRecord_('Bookings', bookingRecord);
    linkGuestCustomerBooking_(customer.id, validated.customer, bookingId, now);
    finalizeBookingHoldAndOtp_(payload, otpResult.stored, now);

    var responseBooking = buildBookingConfirmation_(
      bookingRecord,
      context.bookingSessions.concat(bookingSessions.map(bookingSessionToSheetRecord_)),
      context.bookingHistory.concat([{
        bookingId: bookingId,
        timestamp: createdAt,
        action: 'Booking Confirmed',
        note: bookingSessions.length + ' session(s) booked via customer website',
        actor: 'Guest',
      }])
    );
    return { booking: responseBooking };
  });

  if (result.errorCode) {
    return apiResult_(false, null, result.message, result.errorCode);
  }
  var receiptEmail = sendBookingReceiptEmail_(result.booking, validated.customer.email);
  return apiResult_(
    true,
    {
      booking: result.booking,
      receiptEmailStatus: receiptEmail.status,
      receiptEmailMessage: receiptEmail.message || '',
    },
    receiptEmail.status === 'Failed'
      ? 'Booking confirmed. The receipt email could not be sent.'
      : 'Booking confirmed.',
    ''
  );
}

function getBackendBookingContext_(includeAdminData) {
  var context = {
    stations: readSheetRecords_('Stations'),
    games: readSheetRecords_('Games'),
    settings: readSettingsMap_(),
    slotOverrides: readSheetRecords_('SlotOverrides'),
    scheduleExtensions: readSheetRecords_('ScheduleExtensions').map(function (record) {
      return {
        stationId: record.stationId,
        date: record.date,
        openTime: record.openTime,
        closeTime: record.closeTime,
        removedStartTimes: parseJsonCell_(record.removedStartTimes, 'ScheduleExtensions.removedStartTimes'),
      };
    }),
    bookings: readSheetRecords_('Bookings'),
    bookingSessions: readSheetRecords_('BookingSessions'),
    bookingHolds: readSheetRecords_('BookingHolds'),
    bookingHistory: readSheetRecords_('BookingHistory'),
    customers: readSheetRecords_('Customers'),
  };
  if (includeAdminData) {
    context.posters = readSheetRecords_('Posters');
    context.notifications = readSheetRecords_('Notifications');
  }
  return context;
}

function validateBookingSessions_(sessions, now, excludedHoldId, context) {
  var clock = getCafeClock_(now);
  var settings = context.settings;
  var minimumMinutes = Math.max(60, Number(settings.minBookingDurationMinutes) || 60);
  var open24Hours = settings.open24Hours === true;
  var bookingRecords = {};
  context.bookings.forEach(function (booking) {
    if (booking.status === 'Confirmed' || booking.status === 'Completed') {
      bookingRecords[booking.id] = true;
    }
  });

  for (var index = 0; index < sessions.length; index += 1) {
    var session = sessions[index];
    var station = context.stations.find(function (record) { return record.id === session.stationId; });
    if (!station || !parseBooleanCell_(station.enabled, 'Stations.enabled')) {
      return { valid: false, errorCode: 'STATION_UNAVAILABLE', message: 'The selected gaming station is unavailable.' };
    }
    var game = context.games.find(function (record) {
      return record.id === session.gameId && record.stationId === session.stationId;
    });
    if (
      !game ||
      !parseBooleanCell_(game.enabled, 'Games.enabled') ||
      parseBooleanCell_(game.comingSoon, 'Games.comingSoon') ||
      parseBooleanCell_(game.archived, 'Games.archived') ||
      game.status !== 'Available'
    ) {
      return { valid: false, errorCode: 'GAME_UNAVAILABLE', message: 'The selected game is unavailable for booking.' };
    }

    var startMinutes = bookingTimeToMinutes_(session.startTime);
    var endMinutes = bookingTimeToMinutes_(session.endTime);
    var duration = endMinutes - startMinutes;
    if (
      startMinutes < 0 ||
      endMinutes <= startMinutes ||
      startMinutes % 60 !== 0 ||
      endMinutes % 60 !== 0 ||
      duration < minimumMinutes ||
      duration % 60 !== 0
    ) {
      return { valid: false, errorCode: 'INVALID_SESSION_RANGE', message: 'Sessions must use whole-hour blocks and meet the minimum duration.' };
    }
    if (session.date < clock.date) {
      return { valid: false, errorCode: 'DATE_PASSED', message: 'Cannot book a date that has already passed.' };
    }

    var extension = context.scheduleExtensions.find(function (record) {
      return record.stationId === session.stationId && record.date === session.date;
    });
    var openTime = open24Hours ? '00:00' : (extension && extension.openTime) || settings.operatingOpenTime;
    var closeTime = open24Hours ? '24:00' : (extension && extension.closeTime) || settings.operatingCloseTime;
    var openingMinutes = bookingTimeToMinutes_(openTime);
    var closingMinutes = bookingTimeToMinutes_(closeTime);
    var removedTimes = extension && Array.isArray(extension.removedStartTimes)
      ? extension.removedStartTimes
      : [];
    var dayOverrides = context.slotOverrides.filter(function (override) {
      return override.stationId === session.stationId && override.date === session.date;
    });

    for (var blockStart = startMinutes; blockStart < endMinutes; blockStart += 60) {
      var blockEnd = blockStart + 60;
      if (
        session.date === clock.date &&
        (clock.minutes >= blockStart + BOOKING_SLOT_GRACE_MINUTES || clock.minutes >= blockEnd)
      ) {
        return { valid: false, errorCode: 'SLOT_GRACE_EXPIRED', message: 'A selected session has passed its 15-minute start grace period.' };
      }

      var blockStartTime = bookingMinutesToTime_(blockStart);
      var blockEndTime = bookingMinutesToTime_(blockEnd);
      var removed = removedTimes.indexOf(blockStartTime) !== -1;
      var withinHours =
        blockStart >= openingMinutes &&
        blockEnd <= closingMinutes &&
        !removed;
      var customAdded = dayOverrides.some(function (override) {
        return override.state === 'custom-added' &&
          rangesOverlap_(blockStartTime, blockEndTime, override.startTime, override.endTime);
      });
      if (!withinHours && !customAdded) {
        return { valid: false, errorCode: 'OUTSIDE_OPERATING_HOURS', message: 'A selected session is outside the station schedule.' };
      }
      var disabled = dayOverrides.some(function (override) {
        return override.state === 'disabled' &&
          rangesOverlap_(blockStartTime, blockEndTime, override.startTime, override.endTime);
      });
      if (disabled) {
        return { valid: false, errorCode: 'SLOT_DISABLED', message: 'A selected session is disabled by cafe staff.' };
      }
    }

    var occupiedByBooking = context.bookingSessions.some(function (existing) {
      return (
        bookingRecords[existing.bookingId] === true &&
        !parseBooleanCell_(existing.released, 'BookingSessions.released') &&
        existing.stationId === session.stationId &&
        existing.date === session.date &&
        rangesOverlap_(session.startTime, session.endTime, existing.startTime, existing.endTime)
      );
    });
    if (occupiedByBooking) {
      return { valid: false, errorCode: 'SLOT_UNAVAILABLE', message: 'A selected session is already booked. Refresh availability and choose another time.' };
    }

    var occupiedByHold = context.bookingHolds.some(function (hold) {
      if (hold.id === excludedHoldId || !isBookingHoldActive_(hold, now)) return false;
      var heldSessions = parseHoldSessions_(hold.sessionsJson);
      return heldSessions.some(function (held) {
        return held.stationId === session.stationId &&
          held.date === session.date &&
          rangesOverlap_(session.startTime, session.endTime, held.startTime, held.endTime);
      });
    });
    if (occupiedByHold) {
      return { valid: false, errorCode: 'SLOT_HELD', message: 'A selected session is temporarily held by another customer.' };
    }

    for (var otherIndex = 0; otherIndex < index; otherIndex += 1) {
      var other = sessions[otherIndex];
      if (
        other.stationId === session.stationId &&
        other.date === session.date &&
        rangesOverlap_(session.startTime, session.endTime, other.startTime, other.endTime)
      ) {
        return { valid: false, errorCode: 'SESSIONS_OVERLAP', message: 'Two selected sessions overlap on the same station.' };
      }
    }
  }
  return { valid: true };
}

function getCafeClock_(date) {
  var dateText = Utilities.formatDate(date, APP_TIME_ZONE, 'yyyy-MM-dd');
  var timeText = Utilities.formatDate(date, APP_TIME_ZONE, 'HH:mm');
  return {
    date: dateText,
    minutes: bookingTimeToMinutes_(timeText),
  };
}

function bookingTimeToMinutes_(time) {
  if (time === '24:00') return 1440;
  if (typeof time !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return -1;
  var parts = time.split(':').map(Number);
  return parts[0] * 60 + parts[1];
}

function bookingMinutesToTime_(minutes) {
  if (minutes === 1440) return '24:00';
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' +
    String(minutes % 60).padStart(2, '0');
}

function rangesOverlap_(startA, endA, startB, endB) {
  var startAValue = bookingTimeToMinutes_(startA);
  var endAValue = bookingTimeToMinutes_(endA);
  var startBValue = bookingTimeToMinutes_(startB);
  var endBValue = bookingTimeToMinutes_(endB);
  return startAValue < endBValue && startBValue < endAValue;
}

function isBookingHoldActive_(hold, now) {
  var expiresAt = Date.parse(hold.expiresAt);
  return hold.status === 'Active' && Number.isFinite(expiresAt) && expiresAt > now.getTime();
}

function parseHoldSessions_(sessionsJson) {
  try {
    var sessions = JSON.parse(sessionsJson);
    if (!Array.isArray(sessions)) throw new Error('sessionsJson is not an array.');
    return sessions;
  } catch (error) {
    throw new Error('A booking hold contains invalid session data.');
  }
}

function buildBookingSessions_(sessions, bookingId, context) {
  return sessions.map(function (session, index) {
    var station = context.stations.find(function (record) { return record.id === session.stationId; });
    var game = context.games.find(function (record) {
      return record.id === session.gameId && record.stationId === session.stationId;
    });
    var durationMinutes = bookingTimeToMinutes_(session.endTime) - bookingTimeToMinutes_(session.startTime);
    var blockCount = durationMinutes / 60;
    var hourlyRate = Number(game.pricePerHour);
    if (!Number.isFinite(hourlyRate) || hourlyRate <= 0) {
      hourlyRate = Number(game.pricePer30Min) * 2;
    }
    if (!Number.isFinite(hourlyRate) || hourlyRate < 0) {
      hourlyRate = Number(context.settings.defaultPricePerHour) || 0;
    }
    var id = bookingId + '-S' + String(index + 1);
    return {
      id: id,
      bookingId: bookingId,
      stationId: session.stationId,
      stationName: station.name,
      gameId: session.gameId,
      gameName: game.name,
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
      durationMinutes: durationMinutes,
      blockCount: blockCount,
      capturedRate: hourlyRate,
      total: hourlyRate * blockCount,
      released: false,
      releasedAt: '',
      releaseNote: '',
    };
  });
}

function bookingSessionToSheetRecord_(session) {
  return {
    id: session.id,
    bookingId: session.bookingId,
    stationId: session.stationId,
    stationName: session.stationName,
    gameId: session.gameId,
    gameName: session.gameName,
    date: session.date,
    startTime: session.startTime,
    endTime: session.endTime,
    durationMinutes: session.durationMinutes,
    blockCount: session.blockCount,
    capturedRate: session.capturedRate,
    total: session.total,
    released: 'FALSE',
    releasedAt: '',
    releaseNote: '',
  };
}

function upsertBookingSession_(session) {
  var stored = findSheetRecord_('BookingSessions', 'id', session.id);
  var sheetRecord = bookingSessionToSheetRecord_(session);
  if (stored) {
    updateSheetRecordAtRow_('BookingSessions', stored.rowNumber, sheetRecord);
  } else {
    appendSheetRecord_('BookingSessions', sheetRecord);
  }
}

function generateUniqueBookingId_(clientRequestId, bookings) {
  var used = {};
  bookings.forEach(function (booking) { used[booking.id] = true; });
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    clientRequestId,
    Utilities.Charset.UTF_8
  );
  var value = 0;
  digest.forEach(function (byte) {
    value = (value * 256 + (byte < 0 ? byte + 256 : byte)) % 10000;
  });
  for (var attempt = 0; attempt < 10000; attempt += 1) {
    var candidate = 'GC' + String((value + attempt) % 10000).padStart(4, '0');
    if (!used[candidate]) return candidate;
  }
  throw new Error('Unable to allocate a unique six-character booking ID.');
}

function getOrCreateGuestCustomer_(customer, customers, now) {
  var existing = customers.find(function (record) {
    return (
      String(record.mobile).replace(/\D/g, '') === customer.mobile &&
      String(record.email).toLowerCase() === customer.email
    );
  });
  if (existing) {
    return { id: existing.id, existing: existing };
  }
  var id = Utilities.getUuid();
  appendSheetRecord_('Customers', {
    id: id,
    name: customer.name,
    mobile: customer.mobile,
    email: customer.email,
    bookingIds: '[]',
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  });
  return {
    id: id,
    existing: {
      id: id,
      name: customer.name,
      mobile: customer.mobile,
      email: customer.email,
      bookingIds: '[]',
    },
  };
}

function linkGuestCustomerBooking_(customerId, customer, bookingId, now) {
  var stored = findSheetRecord_('Customers', 'id', customerId);
  if (!stored) throw new Error('Guest customer record could not be found.');
  var bookingIds;
  try {
    bookingIds = stored.record.bookingIds ? JSON.parse(stored.record.bookingIds) : [];
  } catch (error) {
    throw new Error('Guest customer booking history is invalid.');
  }
  if (!Array.isArray(bookingIds)) throw new Error('Guest customer booking history is invalid.');
  if (bookingIds.indexOf(bookingId) === -1) bookingIds.push(bookingId);
  updateSheetRecordAtRow_('Customers', stored.rowNumber, {
    name: customer.name,
    mobile: customer.mobile,
    email: customer.email,
    bookingIds: JSON.stringify(bookingIds),
    updatedAt: now.toISOString(),
  });
}

function appendBookingHistoryOnce_(bookingId, timestamp, sessionCount) {
  var history = readSheetRecords_('BookingHistory');
  var alreadyRecorded = history.some(function (event) {
    return event.bookingId === bookingId && event.action === 'Booking Confirmed';
  });
  if (alreadyRecorded) return;
  appendSheetRecord_('BookingHistory', {
    bookingId: bookingId,
    timestamp: timestamp,
    action: 'Booking Confirmed',
    note: sessionCount + ' session(s) booked via customer website',
    actor: 'Guest',
  });
}

function bookingMatchesRequest_(booking, bookingSessions, customer, fingerprint) {
  if (
    !sheetTextMatches_(booking.customerName, customer.name) ||
    String(booking.customerMobile).replace(/\D/g, '') !== customer.mobile ||
    sheetTextMatches_(String(booking.customerEmail).toLowerCase(), customer.email) === false
  ) {
    return false;
  }
  var sessions = bookingSessions
    .filter(function (session) { return session.bookingId === booking.id; })
    .map(function (session) {
      return {
        stationId: session.stationId,
        gameId: session.gameId,
        date: session.date,
        startTime: session.startTime,
        endTime: session.endTime,
      };
    });
  return sessions.length > 0 && fingerprintOtpSessions_(sessions) === fingerprint;
}

function buildBookingConfirmation_(booking, bookingSessions, bookingHistory) {
  return {
    id: booking.id,
    customer: {
      name: booking.customerName,
      mobile: String(booking.customerMobile),
    },
    createdAt: booking.createdAt,
    status: booking.status,
    disclaimerAccepted: parseBooleanCell_(booking.disclaimerAccepted, 'Bookings.disclaimerAccepted'),
    sessions: bookingSessions
      .filter(function (session) { return session.bookingId === booking.id; })
      .map(function (session) {
        return {
          id: session.id,
          stationId: session.stationId,
          stationName: session.stationName,
          gameId: session.gameId,
          gameName: session.gameName,
          date: session.date,
          startTime: session.startTime,
          endTime: session.endTime,
          durationMinutes: Number(session.durationMinutes),
          blockCount: Number(session.blockCount),
          capturedRate: Number(session.capturedRate),
          total: Number(session.total),
          released: parseBooleanCell_(session.released, 'BookingSessions.released'),
          releasedAt: session.releasedAt || undefined,
          releaseNote: session.releaseNote || undefined,
        };
      }),
    total: Number(booking.total),
    history: bookingHistory
      .filter(function (event) { return event.bookingId === booking.id; })
      .map(function (event) {
        return {
          timestamp: event.timestamp,
          action: event.action,
          note: event.note || undefined,
        };
      }),
  };
}

function finalizeBookingHoldAndOtp_(payload, otpStored, now) {
  var holdStored = findSheetRecord_('BookingHolds', 'id', payload.holdId);
  if (!holdStored || holdStored.record.clientRequestId !== payload.clientRequestId) {
    throw new Error('The booking hold could not be finalized.');
  }
  if (holdStored.record.status !== 'Converted') {
    updateSheetRecordAtRow_('BookingHolds', holdStored.rowNumber, { status: 'Converted' });
  }
  if (!otpStored.record.usedAt) {
    updateSheetRecordAtRow_('EmailCodes', otpStored.rowNumber, {
      verifiedAt: now.toISOString(),
      usedAt: now.toISOString(),
    });
  }
}

function getAdminBookings_(token) {
  var result = withScriptLock_(function () {
    var session = getAdminSession_(token, new Date());
    if (!session) {
      return { errorCode: 'AUTH_REQUIRED', message: 'A valid admin session is required.' };
    }
    var context = getBackendBookingContext_();
    return {
      bookings: context.bookings
        .map(function (booking) {
          return buildBookingConfirmation_(
            booking,
            context.bookingSessions,
            context.bookingHistory
          );
        })
        .sort(function (left, right) {
          return Date.parse(right.createdAt) - Date.parse(left.createdAt);
        }),
    };
  });
  if (result.errorCode) {
    return apiResult_(false, null, result.message, result.errorCode);
  }
  return apiResult_(true, result, 'Admin bookings loaded.', '');
}

function createAdminBooking_(payload, token) {
  if (!payload || !isUuid_(payload.clientRequestId)) {
    return apiResult_(false, null, 'The booking request ID is invalid.', 'INVALID_REQUEST');
  }
  var customer = normalizeAdminBookingCustomer_(payload.customer);
  if (!customer.valid) {
    return apiResult_(false, null, customer.message, customer.errorCode);
  }
  var sessions = normalizeBookingSessions_(payload.sessions);
  if (!sessions) {
    return apiResult_(false, null, 'Select at least one valid session.', 'INVALID_SESSIONS');
  }
  var fingerprint = fingerprintOtpSessions_(sessions);
  var now = new Date();
  var result = withScriptLock_(function () {
    var admin = getAdminSession_(token, now);
    if (!admin) {
      return { errorCode: 'AUTH_REQUIRED', message: 'A valid admin session is required.' };
    }
    var context = getBackendBookingContext_();
    var existing = findSheetRecord_('Bookings', 'clientRequestId', payload.clientRequestId);
    if (existing) {
      if (!bookingMatchesRequest_(existing.record, context.bookingSessions, customer.customer, fingerprint)) {
        return { errorCode: 'REQUEST_ID_REUSED', message: 'This booking request ID is already bound to different details.' };
      }
      return {
        booking: buildBookingConfirmation_(
          existing.record,
          context.bookingSessions,
          context.bookingHistory
        ),
      };
    }

    var validation = validateBookingSessions_(sessions, now, '', context);
    if (!validation.valid) {
      return { errorCode: validation.errorCode, message: validation.message };
    }

    var bookingId = generateUniqueBookingId_(payload.clientRequestId, context.bookings);
    var guest = getOrCreateGuestCustomer_(customer.customer, context.customers, now);
    var bookingSessions = buildBookingSessions_(sessions, bookingId, context);
    bookingSessions.forEach(function (session) {
      upsertBookingSession_(session);
    });

    var createdAt = now.toISOString();
    var total = bookingSessions.reduce(function (sum, session) {
      return sum + session.total;
    }, 0);
    var bookingRecord = {
      id: bookingId,
      customerId: guest.id,
      customerName: customer.customer.name,
      customerMobile: customer.customer.mobile,
      customerEmail: customer.customer.email,
      createdAt: createdAt,
      status: 'Confirmed',
      disclaimerAccepted: payload.disclaimerAccepted === true,
      total: total,
      source: 'Admin Walk-in',
      clientRequestId: payload.clientRequestId,
    };

    appendSheetRecord_('Bookings', bookingRecord);
    linkGuestCustomerBooking_(guest.id, customer.customer, bookingId, now);
    appendAdminBookingHistoryOnce_(
      bookingId,
      createdAt,
      'Booking Confirmed',
      bookingSessions.length + ' session(s) booked by admin ' + admin.username,
      admin.username
    );
    appendAdminAudit_(
      admin.username,
      'CREATE_ADMIN_BOOKING',
      bookingId,
      { clientRequestId: payload.clientRequestId, source: 'Admin Walk-in' },
      createdAt
    );

    return {
      booking: buildBookingConfirmation_(
        bookingRecord,
        context.bookingSessions.concat(bookingSessions.map(bookingSessionToSheetRecord_)),
        context.bookingHistory.concat([{
          bookingId: bookingId,
          timestamp: createdAt,
          action: 'Booking Confirmed',
          note: bookingSessions.length + ' session(s) booked by admin ' + admin.username,
        }])
      ),
    };
  });
  if (result.errorCode) {
    return apiResult_(false, null, result.message, result.errorCode);
  }
  var receiptEmail = sendBookingReceiptEmail_(result.booking, result.booking.customerEmail);
  return apiResult_(
    true,
    {
      booking: result.booking,
      receiptEmailStatus: receiptEmail.status,
      receiptEmailMessage: receiptEmail.message || '',
    },
    receiptEmail.status === 'Failed'
      ? 'Admin booking confirmed. The receipt email could not be sent.'
      : 'Admin booking confirmed.',
    ''
  );
}

function updateAdminBookingStatus_(payload, token) {
  if (
    !payload ||
    typeof payload.bookingId !== 'string' ||
    !payload.bookingId.trim() ||
    (payload.status !== 'Completed' && payload.status !== 'Cancelled')
  ) {
    return apiResult_(false, null, 'The booking status update is invalid.', 'INVALID_REQUEST');
  }
  var note = typeof payload.note === 'string' ? payload.note.trim().slice(0, 200) : '';
  var now = new Date();
  var result = withScriptLock_(function () {
    var admin = getAdminSession_(token, now);
    if (!admin) {
      return { errorCode: 'AUTH_REQUIRED', message: 'A valid admin session is required.' };
    }
    var stored = findSheetRecord_('Bookings', 'id', payload.bookingId);
    if (!stored) {
      return { errorCode: 'BOOKING_NOT_FOUND', message: 'This booking was not found.' };
    }
    var booking = stored.record;
    if (payload.status === 'Completed' && booking.status !== 'Confirmed' && booking.status !== 'Completed') {
      return { errorCode: 'INVALID_STATUS_TRANSITION', message: 'Only confirmed bookings can be marked completed.' };
    }
    if (booking.status !== payload.status) {
      updateSheetRecordAtRow_('Bookings', stored.rowNumber, { status: payload.status });
    }
    if (payload.status === 'Cancelled') {
      readSheetRecords_('BookingSessions')
        .filter(function (session) { return session.bookingId === booking.id; })
        .forEach(function (session) {
          var storedSession = findSheetRecord_('BookingSessions', 'id', session.id);
          if (storedSession && !parseBooleanCell_(storedSession.record.released, 'BookingSessions.released')) {
            updateSheetRecordAtRow_('BookingSessions', storedSession.rowNumber, {
              released: 'TRUE',
              releasedAt: now.toISOString(),
              releaseNote: note || 'Booking cancelled by admin',
            });
          }
        });
    }

    var action = payload.status === 'Cancelled' ? 'Booking Cancelled' : 'Booking Completed';
    appendAdminBookingHistoryOnce_(
      booking.id,
      now.toISOString(),
      action,
      note || 'Booking marked ' + payload.status.toLowerCase() + ' by admin ' + admin.username,
      admin.username
    );
    appendAdminAudit_(
      admin.username,
      payload.status === 'Cancelled' ? 'CANCEL_BOOKING' : 'COMPLETE_BOOKING',
      booking.id,
      { note: note },
      now.toISOString()
    );

    var context = getBackendBookingContext_();
    var updatedBooking = context.bookings.find(function (record) { return record.id === booking.id; });
    return {
      booking: buildBookingConfirmation_(
        updatedBooking,
        context.bookingSessions,
        context.bookingHistory
      ),
    };
  });
  if (result.errorCode) {
    return apiResult_(false, null, result.message, result.errorCode);
  }
  return apiResult_(true, result, 'Booking status updated.', '');
}

function normalizeAdminBookingCustomer_(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, errorCode: 'INVALID_CUSTOMER', message: 'Customer details are required.' };
  }
  var name = typeof input.name === 'string' ? input.name.trim() : '';
  var mobile = typeof input.mobile === 'string' ? input.mobile.replace(/\D/g, '') : '';
  var email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (name.length < 2 || name.length > 80 || /[\u0000-\u001f]/.test(name)) {
    return { valid: false, errorCode: 'INVALID_CUSTOMER', message: 'Enter a name between 2 and 80 characters.' };
  }
  if (!/^\d{10,13}$/.test(mobile)) {
    return { valid: false, errorCode: 'INVALID_CUSTOMER', message: 'Enter a valid mobile number with 10 to 13 digits.' };
  }
  if (
    email.length > 254 ||
    (email && !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email))
  ) {
    return { valid: false, errorCode: 'INVALID_EMAIL', message: 'Enter a valid email address or leave it blank.' };
  }
  return {
    valid: true,
    customer: { name: name, mobile: mobile, email: email },
  };
}

function appendAdminBookingHistoryOnce_(bookingId, timestamp, action, note, actor) {
  var existing = readSheetRecords_('BookingHistory').some(function (event) {
    return event.bookingId === bookingId && event.action === action;
  });
  if (existing) return;
  appendSheetRecord_('BookingHistory', {
    bookingId: bookingId,
    timestamp: timestamp,
    action: action,
    note: note,
    actor: actor,
  });
}

function appendAdminAudit_(actor, action, entityId, details, timestamp) {
  var alreadyLogged = readSheetRecords_('AuditLog').some(function (entry) {
    return entry.actor === actor &&
      entry.action === action &&
      entry.entityId === entityId;
  });
  if (alreadyLogged) return;
  appendSheetRecord_('AuditLog', {
    id: Utilities.getUuid(),
    actor: actor,
    action: action,
    entityType: 'Booking',
    entityId: entityId,
    timestamp: timestamp,
    detailsJson: JSON.stringify(details),
  });
}
