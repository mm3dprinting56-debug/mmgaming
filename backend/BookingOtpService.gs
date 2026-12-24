var OTP_RESEND_COOLDOWN_SECONDS = 60;
var OTP_MAX_REQUESTS_PER_EMAIL_PER_DAY = 5;

function requestBookingOtp_(payload) {
  var validated = validateOtpRequestPayload_(payload);
  if (!validated.valid) {
    return apiResult_(false, null, validated.message, validated.errorCode);
  }
  if (
    !isUuid_(payload.clientRequestId) ||
    !isUuid_(payload.requestId) ||
    !isUuid_(payload.holdId)
  ) {
    return apiResult_(false, null, 'The booking or hold request ID is invalid.', 'INVALID_REQUEST');
  }

  var requestId = payload.requestId;
  var fingerprint = fingerprintOtpSessions_(validated.sessions);
  var now = new Date();
  var result = withScriptLock_(function () {
    var hold = findSheetRecord_('BookingHolds', 'id', payload.holdId);
    if (
      !hold ||
      hold.record.clientRequestId !== payload.clientRequestId ||
      hold.record.sessionsFingerprint !== 'fp:' + fingerprint ||
      !isBookingHoldActive_(hold.record, now)
    ) {
      return { errorCode: 'HOLD_EXPIRED', message: 'Your slot hold has expired. Select the sessions again to start a new hold.' };
    }

    var records = readSheetRecords_('EmailCodes');
    var existing = records.find(function (record) {
      return record.requestId === requestId;
    });

    if (existing) {
      if (!otpRequestMatches_(existing, validated.customer, fingerprint, payload.holdId)) {
        return { errorCode: 'REQUEST_ID_REUSED', message: 'This request ID is already bound to different booking details.' };
      }
      if (existing.usedAt) {
        return { errorCode: 'OTP_ALREADY_USED', message: 'This verification request can no longer be used.' };
      }
      if (Date.parse(existing.expiresAt) <= now.getTime()) {
        return { errorCode: 'OTP_EXPIRED', message: 'This verification request has expired. Request a new code.' };
      }
      return {
        alreadySent: true,
        requestId: requestId,
        expiresAt: existing.expiresAt,
        maskedEmail: maskEmail_(validated.customer.email),
      };
    }

    var recentRecords = records.filter(function (record) {
      return (
        record.email === validated.customer.email &&
        now.getTime() - Date.parse(record.createdAt) < 24 * 60 * 60 * 1000
      );
    });
    if (recentRecords.length >= OTP_MAX_REQUESTS_PER_EMAIL_PER_DAY) {
      return { errorCode: 'OTP_RATE_LIMITED', message: 'Too many verification codes were requested for this email today.' };
    }

    var latestSend = recentRecords.reduce(function (latest, record) {
      return Math.max(latest, Date.parse(record.lastSentAt) || 0);
    }, 0);
    var secondsUntilResend = Math.ceil(
      (latestSend + OTP_RESEND_COOLDOWN_SECONDS * 1000 - now.getTime()) / 1000
    );
    if (secondsUntilResend > 0) {
      return {
        errorCode: 'OTP_RESEND_TOO_SOON',
        message: 'Please wait ' + secondsUntilResend + ' seconds before requesting another code.',
      };
    }

    var remainingQuota;
    try {
      remainingQuota = MailApp.getRemainingDailyQuota();
    } catch (error) {
      return {
        errorCode: 'EMAIL_AUTHORIZATION_REQUIRED',
        message: 'Email sending is not authorized. Run authorizeBookingOtpMail in Apps Script and approve the Mail permission.',
      };
    }
    if (remainingQuota <= OTP_DAILY_QUOTA_RESERVE) {
      return { errorCode: 'EMAIL_QUOTA_LOW', message: 'Verification emails are temporarily unavailable because the daily email reserve has been reached.' };
    }

    var code = generateBookingOtp_();
    var salt = Utilities.getUuid() + Utilities.getUuid();
    var expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();
    appendSheetRecord_('EmailCodes', {
      requestId: requestId,
      customerName: validated.customer.name,
      mobile: validated.customer.mobile,
      email: validated.customer.email,
      holdId: payload.holdId,
      sessionsFingerprint: 'fp:' + fingerprint,
      codeSalt: salt,
      codeHash: 'sha256:' + hashBookingOtp_(code, salt),
      expiresAt: expiresAt,
      attemptCount: 0,
      verifiedAt: '',
      usedAt: '',
      createdAt: now.toISOString(),
      lastSentAt: now.toISOString(),
    });

    return {
      requestId: requestId,
      expiresAt: expiresAt,
      maskedEmail: maskEmail_(validated.customer.email),
      code: code,
    };
  });

  if (result.errorCode) {
    return apiResult_(false, null, result.message, result.errorCode);
  }
  if (result.alreadySent) {
    return apiResult_(true, result, 'A verification code was already sent for this request.', '');
  }

  try {
    sendBrandedOtpEmail_(validated.customer, result.code);
  } catch (error) {
    withScriptLock_(function () {
      updateSheetRecordFields_('EmailCodes', 'requestId', requestId, {
        usedAt: 'EMAIL_FAILED',
      });
    });
    console.error('Booking OTP email delivery failed.');
    return apiResult_(
      false,
      null,
      'The verification email could not be sent. Please wait briefly and try again.',
      'EMAIL_DELIVERY_FAILED'
    );
  }

  return apiResult_(
    true,
    {
      requestId: result.requestId,
      expiresAt: result.expiresAt,
      maskedEmail: result.maskedEmail,
      alreadySent: false,
    },
    'Verification code sent.',
    ''
  );
}

function authorizeBookingOtpMail() {
  return MailApp.getRemainingDailyQuota();
}

function validateOtpRequestPayload_(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, errorCode: 'INVALID_REQUEST', message: 'Booking verification details are required.' };
  }

  var customer = payload.customer;
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
    return { valid: false, errorCode: 'INVALID_CUSTOMER', message: 'Guest details are required.' };
  }
  var name = typeof customer.name === 'string' ? customer.name.trim() : '';
  var mobile = typeof customer.mobile === 'string' ? customer.mobile.replace(/\D/g, '') : '';
  var email = typeof customer.email === 'string' ? customer.email.trim().toLowerCase() : '';
  if (name.length < 2 || name.length > 80 || /[\u0000-\u001f]/.test(name)) {
    return { valid: false, errorCode: 'INVALID_CUSTOMER', message: 'Enter a name between 2 and 80 characters.' };
  }
  if (!/^\d{10,13}$/.test(mobile)) {
    return { valid: false, errorCode: 'INVALID_CUSTOMER', message: 'Enter a valid mobile number with 10 to 13 digits.' };
  }
  if (
    email.length > 254 ||
    !/^[A-Z0-9]/i.test(email.split('@')[0] || '') ||
    !/[A-Z0-9]@gmail\.com$/i.test(email) ||
    (email.split('@')[0] || '').includes('..') ||
    !/^[A-Z0-9._%+-]+@gmail\.com$/i.test(email)
  ) {
    return { valid: false, errorCode: 'INVALID_EMAIL', message: 'Enter a valid Gmail address to receive the verification code.' };
  }
  if (typeof payload.clientRequestId === 'string' && !isUuid_(payload.clientRequestId)) {
    return { valid: false, errorCode: 'INVALID_REQUEST', message: 'The booking request ID is invalid.' };
  }
  if (typeof payload.requestId === 'string' && !isUuid_(payload.requestId)) {
    return { valid: false, errorCode: 'INVALID_REQUEST', message: 'The verification request ID is invalid.' };
  }

  var sessions = normalizeBookingSessions_(payload.sessions);
  if (!sessions) {
    return { valid: false, errorCode: 'INVALID_SESSIONS', message: 'Select at least one valid session.' };
  }
  return {
    valid: true,
    customer: { name: name, mobile: mobile, email: email },
    sessions: sessions,
  };
}

function isUuid_(value) {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function normalizeBookingSessions_(sessions) {
  var validStations = ['ps5', 'ps4', 'system', 'jcb-sand'];
  if (!Array.isArray(sessions) || sessions.length === 0) return null;

  var normalized = [];
  for (var index = 0; index < sessions.length; index += 1) {
    var session = sessions[index];
    if (
      !session ||
      typeof session !== 'object' ||
      !validStations.includes(session.stationId) ||
      typeof session.gameId !== 'string' ||
      !session.gameId.trim() ||
      session.gameId.length > 100 ||
      !isValidBookingDate_(session.date) ||
      !isValidBookingTimeRange_(session.startTime, session.endTime)
    ) {
      return null;
    }
    normalized.push({
      stationId: session.stationId,
      gameId: session.gameId.trim(),
      date: session.date,
      startTime: session.startTime,
      endTime: session.endTime,
    });
  }
  return normalized;
}

function isValidBookingDate_(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  var parts = value.split('-').map(Number);
  var date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return (
    date.getUTCFullYear() === parts[0] &&
    date.getUTCMonth() === parts[1] - 1 &&
    date.getUTCDate() === parts[2]
  );
}

function isValidBookingTimeRange_(startTime, endTime) {
  if (
    typeof startTime !== 'string' ||
    typeof endTime !== 'string' ||
    !/^(?:[01]\d|2[0-3]):00$/.test(startTime) ||
    !/^(?:[01]\d|2[0-3]):00$|^24:00$/.test(endTime)
  ) {
    return false;
  }
  var startMinutes = Number(startTime.slice(0, 2)) * 60;
  var endMinutes = endTime === '24:00' ? 1440 : Number(endTime.slice(0, 2)) * 60;
  return endMinutes > startMinutes && (endMinutes - startMinutes) % 60 === 0;
}

function otpRequestMatches_(record, customer, fingerprint, holdId) {
  return (
    sheetTextMatches_(record.customerName, customer.name) &&
    String(record.mobile).replace(/\D/g, '') === customer.mobile &&
    sheetTextMatches_(String(record.email).toLowerCase(), customer.email) &&
    record.sessionsFingerprint === 'fp:' + fingerprint &&
    record.holdId === holdId
  );
}

function getOtpRecordForBooking_(payload, customer, fingerprint, now, allowUsed) {
  var stored = findSheetRecord_('EmailCodes', 'requestId', payload.requestId);
  if (!stored) {
    return { errorCode: 'OTP_NOT_FOUND', message: 'This verification request was not found. Request a new code.' };
  }

  var record = stored.record;
  if (!otpRequestMatches_(record, customer, fingerprint, payload.holdId)) {
    return { errorCode: 'OTP_REQUEST_MISMATCH', message: 'The verification code does not match these guest details, sessions and hold.' };
  }
  if (allowUsed && !constantTimeEquals_(record.codeHash, 'sha256:' + hashBookingOtp_(payload.code, record.codeSalt))) {
    return { errorCode: 'OTP_INVALID', message: 'That verification code is incorrect.' };
  }
  if (allowUsed) return { stored: stored };
  if (record.usedAt && !(allowUsed && Number.isFinite(Date.parse(record.usedAt)))) {
    return { errorCode: 'OTP_ALREADY_USED', message: 'This verification request can no longer be used.' };
  }
  var expiresAt = Date.parse(record.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= now.getTime()) {
    updateSheetRecordAtRow_('EmailCodes', stored.rowNumber, { usedAt: 'EXPIRED' });
    return { errorCode: 'OTP_EXPIRED', message: 'This verification code has expired. Request a new code.' };
  }

  var attempts = Number(record.attemptCount) || 0;
  if (attempts >= OTP_MAX_ATTEMPTS) {
    updateSheetRecordAtRow_('EmailCodes', stored.rowNumber, { usedAt: 'ATTEMPTS_EXHAUSTED' });
    return { errorCode: 'OTP_ATTEMPTS_EXHAUSTED', message: 'The maximum verification attempts have been used. Request a new code.' };
  }
  if (!constantTimeEquals_(record.codeHash, 'sha256:' + hashBookingOtp_(payload.code, record.codeSalt))) {
    attempts += 1;
    var update = { attemptCount: attempts };
    if (attempts >= OTP_MAX_ATTEMPTS) update.usedAt = 'ATTEMPTS_EXHAUSTED';
    updateSheetRecordAtRow_('EmailCodes', stored.rowNumber, update);
    return {
      errorCode: attempts >= OTP_MAX_ATTEMPTS ? 'OTP_ATTEMPTS_EXHAUSTED' : 'OTP_INVALID',
      message: attempts >= OTP_MAX_ATTEMPTS
        ? 'The maximum verification attempts have been used. Request a new code.'
        : 'That verification code is incorrect. ' + (OTP_MAX_ATTEMPTS - attempts) + ' attempts remain.',
    };
  }
  return { stored: stored };
}

function sheetTextMatches_(stored, expected) {
  return stored === expected || stored === safeSheetValue_(expected);
}

function fingerprintOtpSessions_(sessions) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify(sessions),
    Utilities.Charset.UTF_8
  );
  return Utilities.base64EncodeWebSafe(digest);
}

function generateBookingOtp_() {
  var source = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    source,
    Utilities.Charset.UTF_8
  );
  var value = 0;
  digest.forEach(function (byte) {
    value = (value * 256 + (byte < 0 ? byte + 256 : byte)) % 1000000;
  });
  return String(value).padStart(6, '0');
}

function hashBookingOtp_(code, salt) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + code,
    Utilities.Charset.UTF_8
  );
  return Utilities.base64EncodeWebSafe(digest);
}

function constantTimeEquals_(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) {
    return false;
  }
  var difference = 0;
  for (var index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function maskEmail_(email) {
  var parts = email.split('@');
  var local = parts[0];
  return local.charAt(0) + '***@' + parts[1];
}
