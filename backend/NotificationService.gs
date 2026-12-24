var REVIEW_URL = 'https://g.page/r/CTfRpBX8vcNmEAE/review';

function sendNotification_(to, subject, body, htmlBody, inlineImages) {
  MailApp.sendEmail({
    to: to,
    subject: subject,
    body: body,
    htmlBody: htmlBody,
    name: 'MM Gaming Cafe',
    inlineImages: inlineImages || getEmailInlineImages_(),
  });
}

function sendBrandedOtpEmail_(customer, code) {
  var escapedName = escapeEmailHtml_(customer.name);
  var safeCode = escapeEmailHtml_(code);
  var subject = 'Your MM Gaming Cafe verification code';
  var body = 'Hello ' + customer.name + ',\n\nYour MM Gaming Cafe verification code is ' + code +
    '. It expires in ' + OTP_EXPIRY_MINUTES + ' minutes. Do not share this code with anyone.';
  var htmlBody =
    '<div style="margin:0;background:#090909;padding:28px 12px;color:#f6ead0;font-family:Arial,sans-serif">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;margin:0 auto;border:1px solid #a92724;background:#101010">' +
    '<tr><td style="padding:24px;text-align:center;border-bottom:3px solid #c82b27">' +
    '<img src="cid:logo" width="110" height="110" alt="MM Gaming Cafe" style="display:block;margin:0 auto 12px;object-fit:contain">' +
    '<div style="color:#dfb755;font-size:12px;font-weight:bold;letter-spacing:4px">GAME PASS</div>' +
    '<h1 style="margin:14px 0 0;color:#fff4df;font-size:22px">Verify your email</h1></td></tr>' +
    '<tr><td style="padding:26px 28px;color:#2a2119;background:#f2ead8">' +
    '<p style="margin:0 0 18px;font-size:15px">Hello ' + escapedName + ',</p>' +
    '<p style="margin:0 0 10px;font-size:14px">Use this verification code to confirm your booking:</p>' +
    '<div style="margin:18px auto;padding:16px;border:1px dashed #b42322;background:#fff9ed;color:#15110c;text-align:center;font-family:monospace;font-size:30px;font-weight:bold;letter-spacing:8px">' +
    safeCode + '</div>' +
    '<p style="margin:0;font-size:13px">This code expires in ' + OTP_EXPIRY_MINUTES +
    ' minutes. Never share it with anyone.</p></td></tr>' +
    '<tr><td style="padding:14px;text-align:center;color:#dfb755;font-size:11px;letter-spacing:1px">MM GAMING CAFE · GAME ON</td></tr>' +
    '</table></div>';
  sendNotification_(customer.email, subject, body, htmlBody, {
    logo: getEmailLogoInlineImage_(),
  });
}

function sendBookingReceiptEmail_(booking, recipient) {
  var email = typeof recipient === 'string' ? recipient.trim().toLowerCase() : '';
  if (!email) return { status: 'Skipped', message: 'No customer email was provided.' };
  if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
    return { status: 'Skipped', message: 'The customer email address is invalid.' };
  }

  var requestKey = 'booking-receipt:' + booking.id;
  var now = new Date();
  var prepared;
  try {
    prepared = withScriptLock_(function () {
      var existing = findSheetRecord_('Notifications', 'requestKey', requestKey);
      if (existing && (existing.record.status === 'Sent' || existing.record.status === 'Pending')) {
        return { shouldSend: false, status: existing.record.status };
      }

      var quota;
      var quotaError = '';
      try {
        quota = MailApp.getRemainingDailyQuota();
      } catch (error) {
        quota = 0;
        quotaError = 'Email authorization is unavailable.';
      }
      if (quotaError || quota <= OTP_DAILY_QUOTA_RESERVE) {
        var failureMessage = quotaError || 'Daily email reserve protected.';
        if (existing) {
          updateSheetRecordAtRow_('Notifications', existing.rowNumber, {
            status: 'Failed',
            attemptCount: Number(existing.record.attemptCount || 0) + 1,
            lastError: failureMessage,
          });
        } else {
          appendSheetRecord_('Notifications', {
            id: Utilities.getUuid(),
            bookingId: booking.id,
            type: 'Booking Receipt',
            recipient: email,
            status: 'Failed',
            attemptCount: 1,
            createdAt: now.toISOString(),
            sentAt: '',
            lastError: failureMessage,
            requestKey: requestKey,
          });
        }
        return { shouldSend: false, status: 'Failed', message: failureMessage };
      }

      var notificationId = existing ? existing.record.id : Utilities.getUuid();
      if (existing) {
        updateSheetRecordAtRow_('Notifications', existing.rowNumber, {
          recipient: email,
          status: 'Pending',
          attemptCount: Number(existing.record.attemptCount || 0) + 1,
          lastError: '',
        });
      } else {
        appendSheetRecord_('Notifications', {
          id: notificationId,
          bookingId: booking.id,
          type: 'Booking Receipt',
          recipient: email,
          status: 'Pending',
          attemptCount: 1,
          createdAt: now.toISOString(),
          sentAt: '',
          lastError: '',
          requestKey: requestKey,
        });
      }
      return { shouldSend: true, notificationId: notificationId };
    });
  } catch (error) {
    var preparationError = error instanceof Error ? error.message.slice(0, 240) : 'Email preparation failed.';
    console.error('Booking receipt email could not be prepared: ' + preparationError);
    return { status: 'Failed', message: 'Booking confirmed, but the receipt email could not be prepared.' };
  }

  if (!prepared.shouldSend) {
    return { status: prepared.status, message: prepared.message || '' };
  }

  try {
    var settings = getSettings_();
    sendNotification_(
      email,
      'Your MM Gaming Cafe booking receipt · ' + booking.id,
      buildBookingReceiptText_(booking, settings),
      buildBookingReceiptHtml_(booking, settings)
    );
  } catch (error) {
    var message = error instanceof Error ? error.message.slice(0, 240) : 'Email delivery failed.';
    try {
      withScriptLock_(function () {
        updateSheetRecordFields_('Notifications', 'id', prepared.notificationId, {
          status: 'Failed',
          lastError: message,
        });
      });
    } catch (logError) {
      console.error('Booking receipt email failure could not be written to Notifications.');
    }
    console.error('Booking receipt email delivery failed: ' + message);
    return { status: 'Failed', message: 'Booking confirmed, but the receipt email could not be sent.' };
  }
  try {
    withScriptLock_(function () {
      updateSheetRecordFields_('Notifications', 'id', prepared.notificationId, {
        status: 'Sent',
        sentAt: new Date().toISOString(),
        lastError: '',
      });
    });
  } catch (error) {
    console.error('Receipt email was delivered, but its notification status could not be updated.');
  }
  return { status: 'Sent', message: '' };
}

function buildBookingReceiptText_(booking, settings) {
  var lines = [
    settings.businessName,
    'GAME PASS · BOOKING RECEIPT',
    'Booking ID: ' + booking.id,
    'Player: ' + booking.customer.name,
    'Mobile: ' + booking.customer.mobile,
    'Booked on: ' + new Date(booking.createdAt).toLocaleString('en-IN', { timeZone: APP_TIME_ZONE }),
    '',
  ];
  booking.sessions.forEach(function (session, index) {
    lines.push(
      (index + 1) + '. ' + session.gameName + ' · ' + session.stationName,
      '   ' + formatEmailDate_(session.date) + ' · ' +
        formatEmailTime_(session.startTime) + ' - ' + formatEmailTime_(session.endTime),
      '   ' + session.durationMinutes + ' minutes · ' + settings.currencySymbol +
        session.total.toLocaleString('en-IN')
    );
  });
  lines.push(
    '',
    'TOTAL: ' + settings.currencySymbol + booking.total.toLocaleString('en-IN'),
    'Payment: Pay at counter',
    '',
    'Show this receipt at the counter. Please arrive 5 minutes before your booked time.',
    'Review us: ' + REVIEW_URL
  );
  return lines.join('\n');
}

function buildBookingReceiptHtml_(booking, settings) {
  var sessionRows = booking.sessions.map(function (session) {
    return '<tr><td colspan="2" style="padding:14px 0;border-top:1px dashed #b8aa91">' +
      '<div style="font-size:16px;font-weight:bold;color:#1b1712">' + escapeEmailHtml_(session.gameName) + '</div>' +
      '<div style="margin-top:4px;color:#65594b;font-size:12px">' + escapeEmailHtml_(session.stationName) + '</div>' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;font-size:12px;color:#352d24">' +
      '<tr><td style="padding:3px 0;color:#766a5a">DATE</td><td style="padding:3px 0;text-align:right">' + escapeEmailHtml_(formatEmailDate_(session.date)) + '</td></tr>' +
      '<tr><td style="padding:3px 0;color:#766a5a">TIME</td><td style="padding:3px 0;text-align:right;font-family:monospace">' +
      escapeEmailHtml_(formatEmailTime_(session.startTime) + ' – ' + formatEmailTime_(session.endTime)) + '</td></tr>' +
      '<tr><td style="padding:3px 0;color:#766a5a">DURATION</td><td style="padding:3px 0;text-align:right">' +
      session.durationMinutes + ' minutes</td></tr>' +
      '<tr><td colspan="2" style="padding-top:9px;font-weight:bold;color:#211b14">' +
      session.blockCount + ' × ' + escapeEmailHtml_(settings.currencySymbol) + ' ' +
      Number(session.capturedRate).toLocaleString('en-IN') + ' / HOUR' +
      '<span style="float:right">' + escapeEmailHtml_(settings.currencySymbol) + ' ' +
      Number(session.total).toLocaleString('en-IN') + '</span></td></tr></table></td></tr>';
  }).join('');
  var bookedOn = new Date(booking.createdAt).toLocaleString('en-IN', {
    timeZone: APP_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  var disclaimer = settings.printerPreferences.includeDisclaimerOnReceipt
    ? '<tr><td colspan="2" style="padding:12px 0;border-top:1px dashed #b8aa91;font-size:11px;line-height:1.5;color:#514638"><strong>RULES:</strong> ' +
      escapeEmailHtml_(settings.disclaimerText) + '</td></tr>'
    : '';
  return '<div style="margin:0;background:#090909;padding:28px 12px;color:#f6ead0;font-family:Arial,sans-serif">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;margin:0 auto;border:1px solid #a92724;background:#12100e">' +
    '<tr><td style="padding:22px 18px;text-align:center;border-bottom:3px solid #c82b27">' +
    '<img src="cid:logo" width="132" height="132" alt="MM Gaming Cafe" style="display:block;margin:0 auto 10px;object-fit:contain">' +
    '<div style="color:#dfb755;font-size:13px;font-weight:bold;letter-spacing:5px">GAME PASS</div>' +
    '<div style="margin-top:8px;color:#fff3dd;font-size:12px;font-weight:bold;letter-spacing:2px">BOOKING RECEIPT</div>' +
    '<div style="margin-top:15px;color:#f4dfb6;font-size:12px;font-weight:bold">SHOW THIS AT THE COUNTER</div>' +
    '<div style="margin-top:5px;color:#c4b397;font-size:11px">Arrive 5 minutes before your booked time.</div></td></tr>' +
    '<tr><td style="padding:22px 26px;background:#f2ead8;color:#211b14">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:12px">' +
    '<tr><td colspan="2" style="padding-bottom:12px"><div style="color:#8f201c;font-size:10px;font-weight:bold;letter-spacing:2px">BOOKING ID</div>' +
    '<div style="margin-top:3px;color:#14110d;font-family:monospace;font-size:24px;font-weight:bold;letter-spacing:3px">' +
    escapeEmailHtml_(booking.id) + '</div></td></tr>' +
    '<tr><td style="padding:5px 0;color:#766a5a">PLAYER</td><td style="padding:5px 0;text-align:right;font-weight:bold">' +
    escapeEmailHtml_(booking.customer.name) + '</td></tr>' +
    '<tr><td style="padding:5px 0;color:#766a5a">MOBILE</td><td style="padding:5px 0;text-align:right;font-family:monospace">' +
    escapeEmailHtml_(booking.customer.mobile) + '</td></tr>' +
    '<tr><td colspan="2" style="padding:5px 0 15px;color:#766a5a">BOOKED ON · ' +
    escapeEmailHtml_(bookedOn) + '</td></tr>' +
    '<tr><td colspan="2" style="padding:12px 0;border-top:1px dashed #b8aa91;text-align:center;color:#8f201c;font-size:11px;font-weight:bold;letter-spacing:2px">YOUR GAME</td></tr>' +
    sessionRows + disclaimer +
    '<tr><td colspan="2" style="padding:16px 0 4px;border-top:2px solid #1d1710;text-align:center;color:#211b14;font-size:13px;font-weight:bold;letter-spacing:2px">TOTAL</td></tr>' +
    '<tr><td style="padding:5px 0;color:#514638;font-size:12px;font-weight:bold">PAY AT COUNTER</td><td style="padding:5px 0;text-align:right;color:#8f201c;font-size:20px;font-weight:bold">' +
    escapeEmailHtml_(settings.currencySymbol) + ' ' + Number(booking.total).toLocaleString('en-IN') +
    '</td></tr></table></td></tr>' +
    '<tr><td style="padding:20px;text-align:center;border-top:3px solid #c82b27">' +
    '<a href="' + REVIEW_URL + '" style="color:#fff3dd;text-decoration:none">' +
    '<img src="cid:reviewQr" width="150" height="150" alt="Scan to review MM Gaming Cafe on Google" style="display:block;width:150px;height:150px;margin:0 auto 8px;background:#fff;object-fit:contain">' +
    '<span style="color:#dfb755;font-size:11px;font-weight:bold;letter-spacing:1px">SCAN TO REVIEW US ON GOOGLE</span></a>' +
    '<div style="margin-top:9px;color:#c4b397;font-size:10px">' + escapeEmailHtml_(settings.businessName) +
    ' · ' + escapeEmailHtml_(settings.supportContact) + '</div></td></tr></table></div>';
}

function getEmailInlineImages_() {
  return {
    logo: getEmailLogoInlineImage_(),
    reviewQr: Utilities.newBlob(
      Utilities.base64Decode(EMAIL_REVIEW_QR_BASE64),
      'image/png',
      'mm-gaming-cafe-review-qr.png'
    ),
  };
}

function getEmailLogoInlineImage_() {
  return Utilities.newBlob(
    Utilities.base64Decode(EMAIL_LOGO_BASE64),
    'image/png',
    'mm-gaming-cafe-logo.png'
  );
}

function formatEmailDate_(date) {
  var parts = String(date).split('-');
  if (parts.length !== 3) return String(date);
  return parts[2] + '/' + parts[1] + '/' + parts[0];
}

function formatEmailTime_(time) {
  var minutes = bookingTimeToMinutes_(time);
  if (minutes < 0 || minutes > 1440) return String(time);
  if (minutes === 1440) return '12:00 AM';
  var hour = Math.floor(minutes / 60);
  var period = hour >= 12 ? 'PM' : 'AM';
  var displayHour = hour % 12 || 12;
  return displayHour + ':' + String(minutes % 60).padStart(2, '0') + ' ' + period;
}

function escapeEmailHtml_(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
