const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function createRange(sheet, row, column, rowCount, columnCount) {
  return {
    getDisplayValues() {
      return Array.from({ length: rowCount }, (_, rowOffset) =>
        Array.from({ length: columnCount }, (_, columnOffset) => {
          const value = sheet.values[row + rowOffset - 1]?.[column + columnOffset - 1];
          return value === undefined || value === null ? '' : String(value);
        })
      );
    },
    setValues(rows) {
      rows.forEach((values, rowOffset) => {
        const targetRow = row + rowOffset - 1;
        sheet.values[targetRow] = sheet.values[targetRow] || [];
        values.forEach((value, columnOffset) => {
          sheet.values[targetRow][column + columnOffset - 1] = value;
        });
      });
      return this;
    },
    setFontWeight() {
      return this;
    },
    setNumberFormat() {
      return this;
    },
  };
}

function createSheet(name) {
  return {
    name,
    values: [],
    getName() {
      return name;
    },
    getLastRow() {
      let last = this.values.length;
      while (last > 0 && this.values[last - 1].every((value) => value === '' || value == null)) {
        last -= 1;
      }
      return last;
    },
    getLastColumn() {
      return this.values.reduce((max, row) => Math.max(max, row.length), 0);
    },
    getMaxRows() {
      return 1000;
    },
    getRange(row, column, rowCount, columnCount) {
      return createRange(this, row, column, rowCount || 1, columnCount || 1);
    },
    deleteRow(rowNumber) {
      this.values.splice(rowNumber - 1, 1);
    },
    setFrozenRows() {},
  };
}

function createHarness(options = {}) {
  const nativeDate = Date;
  const fixedNow = options.now ? new nativeDate(options.now) : null;
  class HarnessDate extends nativeDate {
    constructor(...args) {
      if (args.length) super(...args);
      else if (fixedNow) super(fixedNow);
      else super();
    }

    static now() {
      return fixedNow ? fixedNow.getTime() : nativeDate.now();
    }
  }

  const properties = new Map([
    ['ADMIN_USERNAME', 'cafe-admin'],
    ['ADMIN_INITIAL_PASSWORD', 'test-only-password'],
  ]);
  const cacheValues = new Map();
  const uploadedFiles = [];
  const sheets = new Map();
  const sentEmails = [];
  let uuid = 0;
  const spreadsheet = {
    getId: () => 'test-spreadsheet-id',
    getUrl: () => 'https://docs.google.com/spreadsheets/d/test-spreadsheet-id/edit',
    setSpreadsheetTimeZone() {},
    getSheetByName(name) {
      return sheets.get(name) || null;
    },
    insertSheet(name) {
      const sheet = createSheet(name);
      sheets.set(name, sheet);
      return sheet;
    },
  };
  spreadsheet.insertSheet('Sheet1');

  const context = vm.createContext({
    console,
    Date: HarnessDate,
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key) => properties.get(key) || null,
        setProperty: (key, value) => properties.set(key, String(value)),
        setProperties: (values) => Object.entries(values).forEach(([key, value]) => properties.set(key, String(value))),
        deleteProperty: (key) => properties.delete(key),
      }),
    },
    SpreadsheetApp: {
      create: () => spreadsheet,
      openById: () => spreadsheet,
    },
    DriveApp: {
      createFolder: () => ({ getId: () => 'test-poster-folder-id' }),
      getFolderById: () => ({
        createFile(blob) {
          const file = {
            id: `test-drive-file-${uploadedFiles.length + 1}`,
            blob,
            sharing: null,
            trashed: false,
            getId() { return this.id; },
            setSharing(access, permission) { this.sharing = { access, permission }; },
            setTrashed(value) { this.trashed = value; },
          };
          uploadedFiles.push(file);
          return file;
        },
      }),
      Access: { ANYONE_WITH_LINK: 'anyone-with-link' },
      Permission: { VIEW: 'view' },
    },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'UTF-8' },
      getUuid: () => `00000000-0000-4000-8000-${String(++uuid).padStart(12, '0')}`,
      formatDate(date, timeZone, pattern) {
        const values = Object.fromEntries(
          new Intl.DateTimeFormat('en-CA', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
          }).formatToParts(date).map((part) => [part.type, part.value])
        );
        if (pattern === 'yyyy-MM-dd') return `${values.year}-${values.month}-${values.day}`;
        if (pattern === 'HH:mm') return `${values.hour}:${values.minute}`;
        throw new Error(`Unsupported test date format: ${pattern}`);
      },
      computeDigest: (_algorithm, input) =>
        [...crypto.createHash('sha256').update(Buffer.from(input)).digest()],
      base64EncodeWebSafe: (input) =>
        Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''),
      base64Decode: (input) => [...Buffer.from(input, 'base64')],
      newBlob: (bytes, mimeType, name) => ({ bytes, mimeType, name }),
    },
    LockService: {
      getScriptLock: () => ({ waitLock() {}, releaseLock() {} }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (key) => cacheValues.get(key) || null,
        put: (key, value) => cacheValues.set(key, String(value)),
        remove: (key) => cacheValues.delete(key),
      }),
    },
    MailApp: {
      getRemainingDailyQuota: () => {
        if (options.failMailQuota) throw new Error('test mail quota failure');
        return options.remainingMailQuota ?? 100;
      },
      sendEmail(...args) {
        if (options.failMail) throw new Error('test mail delivery failure');
        const email = args.length === 1
          ? args[0]
          : { to: args[0], subject: args[1], body: args[2] };
        sentEmails.push(email);
      },
    },
  });

  for (const file of [
    'Config.gs',
    'Utils.gs',
    'AuthService.gs',
    'Setup.gs',
    'CatalogService.gs',
    'SettingsService.gs',
    'DriveService.gs',
    'AdminService.gs',
    'EmailAssets.gs',
    'NotificationService.gs',
    'BookingOtpService.gs',
    'BookingService.gs',
    'Code.gs',
  ]) {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    vm.runInContext(source, context, { filename: file });
  }
  return { context, properties, sheets, sentEmails, uploadedFiles };
}

function validOtpPayload(overrides = {}) {
  return {
    clientRequestId: '123e4567-e89b-12d3-a456-426614174001',
    requestId: '123e4567-e89b-12d3-a456-426614174002',
    customer: {
      name: 'Test Guest',
      mobile: '+91 9876543210',
      email: 'guest@gmail.com',
    },
    sessions: [
      {
        stationId: 'ps5',
        gameId: 'gta-6',
        date: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        startTime: '13:00',
        endTime: '15:00',
      },
    ],
    ...overrides,
  };
}

function createActiveHold(context, payload) {
  const response = callAction(context, 'createBookingHold', {
    clientRequestId: payload.clientRequestId,
    sessions: payload.sessions,
  });
  assert.equal(response.success, true, response.message);
  return { ...payload, holdId: response.data.holdId };
}

function addAdminSession(context, token = 'phase5-test-token-12345678901234567890') {
  const tokenHash = vm.runInContext(
    `hashAdminSessionToken_(${JSON.stringify(token)})`,
    context
  );
  const now = vm.runInContext('Date.now()', context);
  const record = {
    id: '00000000-0000-4000-8000-000000000099',
    username: 'test-admin',
    tokenHash,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 60 * 60 * 1000).toISOString(),
    revokedAt: '',
    lastSeenAt: '',
  };
  vm.runInContext(
    `appendSheetRecord_('Sessions', ${JSON.stringify(record)})`,
    context
  );
  return token;
}

function callService(context, functionName, payload) {
  const serializedPayload = JSON.stringify(payload);
  return JSON.parse(
    vm.runInContext(`JSON.stringify(${functionName}(${serializedPayload}))`, context)
  );
}

function callAction(context, action, payload, token = '') {
  const serializedRequest = JSON.stringify({ action, payload, token });
  return JSON.parse(
    vm.runInContext(`JSON.stringify(dispatchApiAction_(${serializedRequest}))`, context)
  );
}

test('setupProject seeds catalogs once, creates no bookings, and hashes the initial admin password', () => {
  const { context, properties, sheets } = createHarness();
  const firstRun = vm.runInContext('setupProject()', context);
  const secondRun = vm.runInContext('setupProject()', context);

  assert.equal(firstRun.spreadsheetId, 'test-spreadsheet-id');
  assert.equal(firstRun.posterFolderId, 'test-poster-folder-id');
  assert.equal(firstRun.adminCredentialsInitialized, true);
  assert.equal(secondRun.adminCredentialsInitialized, false);
  assert.equal(firstRun.seededRows.Stations, 4);
  assert.equal(firstRun.seededRows.Games, 9);
  assert.equal(firstRun.seededRows.Posters, 13);
  assert.equal(secondRun.seededRows.Stations, 0);
  assert.equal(secondRun.seededRows.Games, 0);
  assert.equal(secondRun.seededRows.Posters, 0);
  assert.equal(sheets.get('Bookings').getLastRow(), 1);
  assert.equal(sheets.has('Payments'), false);
  assert.deepEqual(
    Array.from(sheets.keys()).filter((name) => name !== 'Sheet1').sort(),
    [
      'AuditLog',
      'BookingHistory',
      'BookingHolds',
      'BookingSessions',
      'Bookings',
      'Customers',
      'EmailCodes',
      'Games',
      'Notifications',
      'Posters',
      'ScheduleExtensions',
      'Sessions',
      'Settings',
      'SlotOverrides',
      'Stations',
    ]
  );
  assert.equal(properties.has('ADMIN_INITIAL_PASSWORD'), false);
  assert.ok(properties.get('ADMIN_PASSWORD_SALT'));
  assert.ok(properties.get('ADMIN_PASSWORD_HASH'));
  assert.notEqual(properties.get('ADMIN_PASSWORD_HASH'), 'test-only-password');
});

test('sheet text safety neutralizes formula-leading content', () => {
  const { context } = createHarness();
  const values = vm.runInContext(
    "['=1+1', '+9876500000', '-unsafe', '@mention', 'plain'].map(safeSheetValue_)",
    context
  );
  assert.deepEqual(Array.from(values), ["'=1+1", "'+9876500000", "'-unsafe", "'@mention", 'plain']);
});

test('public booked ranges contain occupancy only, never booking or customer details', () => {
  const { context } = createHarness();
  const rangesJson = vm.runInContext(`(function () {
    readSheetRecords_ = function (sheetName) {
      if (sheetName === 'Bookings') {
        return [
          { id: 'booking-1', status: 'Confirmed', customerName: 'Private Customer', mobile: '9876543210' },
          { id: 'booking-cancelled', status: 'Cancelled' }
        ];
      }
      if (sheetName === 'BookingHolds') {
        return [{
          id: 'private-hold-id',
          status: 'Active',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          sessionsJson: JSON.stringify([{
            stationId: 'ps4',
            gameId: 'gta-5',
            date: '2026-12-09',
            startTime: '15:00',
            endTime: '16:00',
          }]),
        }];
      }
      return [
        {
          bookingId: 'booking-1',
          stationId: 'ps5',
          date: '2026-12-09',
          startTime: '13:00',
          endTime: '14:00',
          released: 'FALSE'
        },
        {
          bookingId: 'booking-cancelled',
          stationId: 'ps4',
          date: '2026-12-09',
          startTime: '14:00',
          endTime: '15:00',
          released: 'FALSE'
        }
      ];
    };
    return JSON.stringify(readPublicBookedRanges_());
  })()`, context);

  assert.deepEqual(JSON.parse(rangesJson), [
    { stationId: 'ps5', date: '2026-12-09', startTime: '13:00', endTime: '14:00' },
    { stationId: 'ps4', date: '2026-12-09', startTime: '15:00', endTime: '16:00' },
  ]);
});

test('public catalog reads seeded Sheets data with the allowlisted response shape', () => {
  const { context } = createHarness();
  vm.runInContext('setupProject()', context);
  const response = JSON.parse(vm.runInContext('JSON.stringify(getPublicCatalog_())', context));

  assert.equal(response.stations.length, 4);
  assert.equal(response.games.length, 9);
  assert.equal(response.settings.businessName, 'MM Gaming Cafe');
  assert.deepEqual(response.bookedRanges, []);
  assert.deepEqual(
    Object.keys(response).sort(),
    ['bookedRanges', 'games', 'posters', 'scheduleExtensions', 'serverTime', 'settings', 'slotOverrides', 'stations'].sort()
  );
});

test('public settings tolerate Sheets display values for JSON booleans', () => {
  const { context, sheets } = createHarness();
  vm.runInContext('setupProject()', context);
  const settings = sheets.get('Settings');
  const row = settings.values.findIndex((values) => values[0] === 'open24Hours');
  settings.values[row][1] = 'TRUE';

  const response = JSON.parse(vm.runInContext('JSON.stringify(getPublicCatalog_())', context));
  assert.equal(response.settings.open24Hours, true);
});

test('admin login issues a backend session and stores only its token hash', () => {
  const { context } = createHarness();
  vm.runInContext('setupProject()', context);

  const response = callAction(context, 'login', {
    username: 'cafe-admin',
    password: 'test-only-password',
  });
  assert.equal(response.success, true, response.message);
  assert.equal(response.data.username, 'cafe-admin');
  assert.ok(response.data.token.length >= 32);

  const sessions = JSON.parse(
    vm.runInContext("JSON.stringify(readSheetRecords_('Sessions'))", context)
  );
  assert.equal(sessions.length, 1);
  assert.notEqual(sessions[0].tokenHash, response.data.token);
  assert.equal(
    sessions[0].tokenHash,
    vm.runInContext(`hashAdminSessionToken_(${JSON.stringify(response.data.token)})`, context)
  );
  assert.equal(
    vm.runInContext(
      `getAdminSession_(${JSON.stringify(response.data.token)}, new Date()) && true`,
      context
    ),
    true
  );
});

test('admin data reuses one spreadsheet read per source sheet', () => {
  const { context } = createHarness();
  vm.runInContext('setupProject()', context);
  const token = addAdminSession(context);
  const result = JSON.parse(vm.runInContext(`(function () {
    var counts = {};
    var readOriginal = readSheetRecords_;
    readSheetRecords_ = function (sheetName) {
      counts[sheetName] = (counts[sheetName] || 0) + 1;
      return readOriginal(sheetName);
    };
    var response = getAdminData_(${JSON.stringify(token)});
    return JSON.stringify({ success: response.success, counts: counts });
  })()`, context));

  assert.equal(result.success, true);
  for (const sheet of [
    'Stations',
    'Games',
    'Settings',
    'SlotOverrides',
    'ScheduleExtensions',
    'Bookings',
    'BookingSessions',
    'BookingHolds',
    'BookingHistory',
    'Customers',
    'Posters',
    'Notifications',
  ]) {
    assert.equal(result.counts[sheet], 1, `${sheet} should be read once`);
  }
});

test('admin login rate-limits invalid credentials and logout revokes the session', () => {
  const { context } = createHarness();
  vm.runInContext('setupProject()', context);
  const login = callAction(context, 'login', {
    username: 'cafe-admin',
    password: 'test-only-password',
  });
  assert.equal(login.success, true);

  const logout = callAction(context, 'logout', null, login.data.token);
  assert.equal(logout.success, true);
  assert.equal(
    vm.runInContext(
      `getAdminSession_(${JSON.stringify(login.data.token)}, new Date())`,
      context
    ),
    null
  );

  const limitedHarness = createHarness();
  vm.runInContext('setupProject()', limitedHarness.context);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    assert.equal(
      callAction(limitedHarness.context, 'login', {
        username: 'cafe-admin',
        password: 'wrong-password',
      }).errorCode,
      'INVALID_CREDENTIALS'
    );
  }
  assert.equal(
    callAction(limitedHarness.context, 'login', {
      username: 'cafe-admin',
      password: 'wrong-password',
    }).errorCode,
    'AUTH_RATE_LIMITED'
  );
  assert.equal(
    callAction(limitedHarness.context, 'login', {
      username: 'cafe-admin',
      password: 'test-only-password',
    }).errorCode,
    'AUTH_RATE_LIMITED'
  );
});

test('password change validates the current password and revokes existing sessions', () => {
  const { context } = createHarness();
  vm.runInContext('setupProject()', context);
  const firstLogin = callAction(context, 'login', {
    username: 'cafe-admin',
    password: 'test-only-password',
  });
  const secondLogin = callAction(context, 'login', {
    username: 'cafe-admin',
    password: 'test-only-password',
  });
  assert.equal(firstLogin.success, true);
  assert.equal(secondLogin.success, true);

  assert.equal(
    callAction(
      context,
      'changePassword',
      { currentPassword: 'wrong-password', newPassword: 'a-new-test-password' },
      firstLogin.data.token
    ).errorCode,
    'INVALID_CREDENTIALS'
  );
  assert.equal(
    callAction(
      context,
      'changePassword',
      { currentPassword: 'test-only-password', newPassword: 'short' },
      firstLogin.data.token
    ).errorCode,
    'PASSWORD_POLICY'
  );
  const changed = callAction(
    context,
    'changePassword',
    { currentPassword: 'test-only-password', newPassword: 'a-new-test-password' },
    firstLogin.data.token
  );
  assert.equal(changed.success, true, changed.message);
  assert.equal(
    vm.runInContext(
      `getAdminSession_(${JSON.stringify(firstLogin.data.token)}, new Date())`,
      context
    ),
    null
  );
  assert.equal(
    vm.runInContext(
      `getAdminSession_(${JSON.stringify(secondLogin.data.token)}, new Date())`,
      context
    ),
    null
  );
  assert.equal(
    callAction(context, 'login', {
      username: 'cafe-admin',
      password: 'test-only-password',
    }).errorCode,
    'INVALID_CREDENTIALS'
  );
  assert.equal(
    callAction(context, 'login', {
      username: 'cafe-admin',
      password: 'a-new-test-password',
    }).success,
    true
  );
});

test('admin data and catalog mutations require a session and persist to Sheets', () => {
  const { context } = createHarness();
  vm.runInContext('setupProject()', context);
  assert.equal(callAction(context, 'getAdminData', null).errorCode, 'AUTH_REQUIRED');
  const login = callAction(context, 'login', {
    username: 'cafe-admin',
    password: 'test-only-password',
  });
  assert.equal(login.success, true);

  const data = callAction(context, 'getAdminData', null, login.data.token);
  assert.equal(data.success, true, data.message);
  assert.equal(data.data.store.games.length, 9);
  assert.equal(data.data.store.bookings.length, 0);
  assert.equal(data.data.store.settings.printerPreferences.paperWidth, '80mm');
  assert.equal('otpExpiryMinutes' in data.data.store.settings, false);
  assert.equal('tokenHash' in data.data, false);

  const presetPath = '/src/assets/images/poster_gta5_wide_1796792482051.jpg';
  const addedGame = callAction(context, 'addGame', {
    stationId: 'ps4',
    name: 'Test Admin Game',
    description: 'Created by the backend test.',
    pricePerHour: 400,
    enabled: true,
    status: 'Available',
    posterImagePath: presetPath,
  }, login.data.token);
  assert.equal(addedGame.success, true, addedGame.message);

  const renamed = callAction(context, 'updateGame', {
    gameId: addedGame.data.gameId,
    name: 'Renamed Admin Game',
    pricePerHour: 500,
  }, login.data.token);
  assert.equal(renamed.success, true, renamed.message);
  const updatedData = callAction(context, 'getAdminData', null, login.data.token).data;
  const game = updatedData.store.games.find((item) => item.id === addedGame.data.gameId);
  assert.equal(game.name, 'Renamed Admin Game');
  assert.equal(game.pricePerHour, 500);
  assert.equal(game.pricePer30Min, 250);
  assert.equal(updatedData.store.posters.find((poster) => poster.gameId === game.id).title, game.name);

  const settingUpdate = callAction(context, 'updateSettings', {
    defaultPricePerHour: 360,
    defaultPricePer30Min: 180,
  }, login.data.token);
  assert.equal(settingUpdate.success, true, settingUpdate.message);
  assert.equal(
    callAction(context, 'getAdminData', null, login.data.token).data.store.settings.defaultPricePerHour,
    360
  );

  const deleted = callAction(context, 'deleteGame', { gameId: game.id }, login.data.token);
  assert.equal(deleted.success, true, deleted.message);
  assert.equal(
    callAction(context, 'getAdminData', null, login.data.token).data.store.games.some((item) => item.id === game.id),
    false
  );
});

test('poster uploads are validated and saved to the configured public Drive folder', () => {
  const { context, uploadedFiles } = createHarness();
  vm.runInContext('setupProject()', context);
  const login = callAction(context, 'login', {
    username: 'cafe-admin',
    password: 'test-only-password',
  });
  const uploaded = callAction(context, 'uploadPoster', {
    fileName: 'art.png',
    dataUrl: 'data:image/png;base64,AAAA',
  }, login.data.token);
  assert.equal(uploaded.success, true, uploaded.message);
  assert.equal(
    uploaded.data.imagePath,
    'https://drive.google.com/uc?export=view&id=test-drive-file-1'
  );
  assert.deepEqual(uploadedFiles[0].sharing, {
    access: 'anyone-with-link',
    permission: 'view',
  });
  assert.equal(
    callAction(context, 'uploadPoster', {
      fileName: 'bad.svg',
      dataUrl: 'data:image/svg+xml;base64,AAAA',
    }, login.data.token).errorCode,
    'POSTER_UPLOAD_FAILED'
  );
});

test('booking OTP is bound to an active hold and atomically creates an idempotent booking', () => {
  const { context, sheets, sentEmails } = createHarness();
  vm.runInContext('setupProject()', context);
  const payload = createActiveHold(context, validOtpPayload());

  const first = callAction(context, 'requestBookingOtp', payload);
  const repeated = callAction(context, 'requestBookingOtp', payload);
  assert.equal(first.success, true);
  assert.equal(first.data.requestId, payload.requestId);
  assert.equal(first.data.maskedEmail, 'g***@gmail.com');
  assert.equal(first.data.alreadySent, false);
  assert.equal(repeated.success, true);
  assert.equal(repeated.data.alreadySent, true);
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to, 'guest@gmail.com');
  assert.match(sentEmails[0].htmlBody, /#090909/);
  assert.equal(sentEmails[0].inlineImages.logo.mimeType, 'image/png');
  assert.equal(sentEmails[0].inlineImages.reviewQr, undefined);

  const match = sentEmails[0].body.match(/\b(\d{6})\b/);
  assert.ok(match, 'email body should contain a six-digit OTP');
  const code = match[1];
  const gamesSheet = sheets.get('Games');
  const gamesHeaders = gamesSheet.values[0];
  const gtaRow = gamesSheet.values.find((row) => row[gamesHeaders.indexOf('id')] === 'gta-6');
  gtaRow[gamesHeaders.indexOf('pricePerHour')] = 350;
  const emailSheet = sheets.get('EmailCodes');
  const headers = emailSheet.values[0];
  const storedRow = emailSheet.values[1];
  assert.notEqual(storedRow[headers.indexOf('codeHash')], code);
  assert.ok(storedRow[headers.indexOf('codeSalt')]);
  assert.equal(storedRow[headers.indexOf('verifiedAt')], '');

  const changedGuest = callAction(context, 'verifyBookingOtpAndCreateBooking', {
    ...payload,
    code,
    disclaimerAccepted: true,
    customer: { ...payload.customer, name: 'Another Guest' },
  });
  assert.equal(changedGuest.success, false);
  assert.equal(changedGuest.errorCode, 'OTP_REQUEST_MISMATCH');

  const confirmationPayload = {
    ...payload,
    code,
    disclaimerAccepted: true,
  };
  const confirmed = callAction(context, 'verifyBookingOtpAndCreateBooking', confirmationPayload);
  assert.equal(confirmed.success, true, confirmed.message);
  assert.match(confirmed.data.booking.id, /^GC\d{4}$/);
  assert.equal(confirmed.data.booking.sessions.length, 1);
  assert.equal(confirmed.data.booking.sessions[0].total, 700);
  assert.equal(confirmed.data.booking.total, 700);
  assert.equal(confirmed.data.receiptEmailStatus, 'Sent');
  assert.equal(sentEmails.length, 2);
  assert.match(sentEmails[1].htmlBody, /SCAN TO REVIEW US ON GOOGLE/);
  assert.equal(sentEmails[1].inlineImages.reviewQr.mimeType, 'image/png');
  const repeatedConfirmation = callAction(context, 'verifyBookingOtpAndCreateBooking', confirmationPayload);
  assert.equal(repeatedConfirmation.success, true, repeatedConfirmation.message);
  assert.equal(repeatedConfirmation.data.booking.id, confirmed.data.booking.id);
  assert.equal(sentEmails.length, 2);
  assert.equal(repeatedConfirmation.data.receiptEmailStatus, 'Sent');
  assert.equal(sheets.get('Bookings').getLastRow(), 2);
  assert.equal(sheets.get('BookingSessions').getLastRow(), 2);
  assert.equal(sheets.get('BookingHistory').getLastRow(), 2);
  assert.equal(sheets.get('Customers').getLastRow(), 2);
  assert.ok(emailSheet.values[1][headers.indexOf('verifiedAt')]);
  assert.ok(emailSheet.values[1][headers.indexOf('usedAt')]);
  assert.equal(sheets.get('BookingHolds').values[1][4], 'Converted');
  assert.equal(sheets.get('Notifications').getLastRow(), 2);
});

test('receipt email failure does not roll back a confirmed booking', () => {
  const options = {};
  const { context, sheets, sentEmails } = createHarness(options);
  vm.runInContext('setupProject()', context);
  const payload = createActiveHold(context, validOtpPayload());
  const requested = callAction(context, 'requestBookingOtp', payload);
  assert.equal(requested.success, true);
  const code = sentEmails[0].body.match(/\b(\d{6})\b/)[1];

  options.failMail = true;
  const confirmed = callAction(context, 'verifyBookingOtpAndCreateBooking', {
    ...payload,
    code,
    disclaimerAccepted: true,
  });
  assert.equal(confirmed.success, true, confirmed.message);
  assert.equal(confirmed.data.booking.status, 'Confirmed');
  assert.equal(confirmed.data.receiptEmailStatus, 'Failed');
  assert.equal(sheets.get('Bookings').getLastRow(), 2);
  assert.equal(sheets.get('Notifications').values[1][4], 'Failed');
});

test('receipt email quota errors are logged without undoing a confirmed booking', () => {
  const options = {};
  const { context, sheets, sentEmails } = createHarness(options);
  vm.runInContext('setupProject()', context);
  const payload = createActiveHold(context, validOtpPayload());
  const requested = callAction(context, 'requestBookingOtp', payload);
  assert.equal(requested.success, true);
  const code = sentEmails[0].body.match(/\b(\d{6})\b/)[1];

  options.failMailQuota = true;
  const confirmed = callAction(context, 'verifyBookingOtpAndCreateBooking', {
    ...payload,
    code,
    disclaimerAccepted: true,
  });
  assert.equal(confirmed.success, true, confirmed.message);
  assert.equal(confirmed.data.receiptEmailStatus, 'Failed');
  assert.equal(sheets.get('Bookings').getLastRow(), 2);
  assert.equal(sheets.get('Notifications').values[1][4], 'Failed');
  assert.equal(sheets.get('Notifications').values[1][8], 'Email authorization is unavailable.');
});

test('booking holds prevent overlapping requests, expire, and release cleanly', () => {
  const { context, sheets } = createHarness();
  vm.runInContext('setupProject()', context);
  const firstPayload = validOtpPayload();
  const firstHold = callAction(context, 'createBookingHold', {
    clientRequestId: firstPayload.clientRequestId,
    sessions: firstPayload.sessions,
  });
  assert.equal(firstHold.success, true, firstHold.message);
  const competingPayload = validOtpPayload({
    clientRequestId: '223e4567-e89b-12d3-a456-426614174001',
    requestId: '223e4567-e89b-12d3-a456-426614174002',
  });
  const competing = callAction(context, 'createBookingHold', {
    clientRequestId: competingPayload.clientRequestId,
    sessions: competingPayload.sessions,
  });
  assert.equal(competing.success, false);
  assert.equal(competing.errorCode, 'SLOT_HELD');
  assert.equal(sheets.get('BookingHolds').getLastRow(), 2);

  const released = callAction(context, 'releaseBookingHold', {
    clientRequestId: firstPayload.clientRequestId,
    holdId: firstHold.data.holdId,
  });
  assert.equal(released.success, true);
  const reopened = callAction(context, 'createBookingHold', {
    clientRequestId: competingPayload.clientRequestId,
    sessions: competingPayload.sessions,
  });
  assert.equal(reopened.success, true, reopened.message);

  const holdRow = sheets.get('BookingHolds').values[2];
  const headers = sheets.get('BookingHolds').values[0];
  holdRow[headers.indexOf('expiresAt')] = '2000-01-01T00:00:00.000Z';
  const now = new Date();
  const expiredHoldIsInactive = vm.runInContext(
    `isBookingHoldActive_(${JSON.stringify(Object.fromEntries(headers.map((key, index) => [key, holdRow[index]])))}, new Date(${now.getTime()}))`,
    context
  );
  assert.equal(expiredHoldIsInactive, false);
  const afterExpiry = callAction(context, 'createBookingHold', {
    clientRequestId: '323e4567-e89b-12d3-a456-426614174001',
    sessions: competingPayload.sessions,
  });
  assert.equal(afterExpiry.success, true, afterExpiry.message);
});

test('backend applies the exact 15-minute slot grace boundary', () => {
  const sessionDate = '2026-03-01';
  const session = [{
    stationId: 'ps5',
    gameId: 'gta-6',
    date: sessionDate,
    startTime: '12:00',
    endTime: '13:00',
  }];
  const beforeCutoff = createHarness({ now: '2026-03-01T06:44:59.000Z' });
  vm.runInContext('setupProject()', beforeCutoff.context);
  const allowed = callAction(beforeCutoff.context, 'createBookingHold', {
    clientRequestId: '423e4567-e89b-12d3-a456-426614174001',
    sessions: session,
  });
  assert.equal(allowed.success, true, allowed.message);

  const atCutoff = createHarness({ now: '2026-03-01T06:45:00.000Z' });
  vm.runInContext('setupProject()', atCutoff.context);
  const rejected = callAction(atCutoff.context, 'createBookingHold', {
    clientRequestId: '523e4567-e89b-12d3-a456-426614174001',
    sessions: session,
  });
  assert.equal(rejected.success, false);
  assert.equal(rejected.errorCode, 'SLOT_GRACE_EXPIRED');
});

test('admin walk-in booking and management require a valid session token', () => {
  const { context, sheets } = createHarness();
  vm.runInContext('setupProject()', context);
  const date = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const payload = {
    clientRequestId: '823e4567-e89b-12d3-a456-426614174001',
    customer: { name: 'Walk-in Guest', mobile: '9876543210', email: '' },
    disclaimerAccepted: true,
    sessions: [{
      stationId: 'ps5',
      gameId: 'gta-6',
      date,
      startTime: '12:00',
      endTime: '14:00',
    }],
  };
  const unauthorizedList = callAction(context, 'getAdminBookings', {});
  const unauthorizedCreate = callAction(context, 'createAdminBooking', payload);
  const unauthorizedUpdate = callAction(context, 'updateAdminBookingStatus', {
    bookingId: 'GC0001',
    status: 'Cancelled',
  });
  assert.equal(unauthorizedList.errorCode, 'AUTH_REQUIRED');
  assert.equal(unauthorizedCreate.errorCode, 'AUTH_REQUIRED');
  assert.equal(unauthorizedUpdate.errorCode, 'AUTH_REQUIRED');

  const token = addAdminSession(context);
  const activeHold = callAction(context, 'createBookingHold', {
    clientRequestId: '923e4567-e89b-12d3-a456-426614174001',
    sessions: payload.sessions,
  });
  assert.equal(activeHold.success, true, activeHold.message);
  const heldBooking = callAction(context, 'createAdminBooking', payload, token);
  assert.equal(heldBooking.success, false);
  assert.equal(heldBooking.errorCode, 'SLOT_HELD');
  callAction(context, 'releaseBookingHold', {
    clientRequestId: '923e4567-e89b-12d3-a456-426614174001',
    holdId: activeHold.data.holdId,
  });

  const created = callAction(context, 'createAdminBooking', payload, token);
  assert.equal(created.success, true, created.message);
  assert.match(created.data.booking.id, /^GC\d{4}$/);
  assert.equal(created.data.booking.status, 'Confirmed');
  assert.equal(created.data.booking.total, 600);
  assert.equal(created.data.booking.disclaimerAccepted, true);
  const repeated = callAction(context, 'createAdminBooking', payload, token);
  assert.equal(repeated.success, true);
  assert.equal(repeated.data.booking.id, created.data.booking.id);
  assert.equal(sheets.get('Bookings').getLastRow(), 2);

  const adminBookings = callAction(context, 'getAdminBookings', {}, token);
  assert.equal(adminBookings.success, true);
  assert.equal(adminBookings.data.bookings.length, 1);
  assert.equal(adminBookings.data.bookings[0].customer.name, 'Walk-in Guest');

  const cancelled = callAction(context, 'updateAdminBookingStatus', {
    bookingId: created.data.booking.id,
    status: 'Cancelled',
    note: 'Customer called to cancel',
  }, token);
  assert.equal(cancelled.success, true, cancelled.message);
  assert.equal(cancelled.data.booking.status, 'Cancelled');
  assert.equal(cancelled.data.booking.sessions[0].released, true);
  const repeatedCancel = callAction(context, 'updateAdminBookingStatus', {
    bookingId: created.data.booking.id,
    status: 'Cancelled',
    note: 'Customer called to cancel',
  }, token);
  assert.equal(repeatedCancel.success, true);
  assert.equal(sheets.get('BookingHistory').getLastRow(), 3);
  assert.equal(sheets.get('AuditLog').getLastRow(), 3);
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(readPublicBookedRanges_())', context)), []);
});

test('booking OTP expires and locks after three incorrect booking attempts', () => {
  const { context, sheets, sentEmails } = createHarness();
  vm.runInContext('setupProject()', context);
  const payload = createActiveHold(context, validOtpPayload());
  callAction(context, 'requestBookingOtp', payload);
  const emailSheet = sheets.get('EmailCodes');
  const headers = emailSheet.values[0];
  const code = sentEmails[0].body.match(/\b(\d{6})\b/)[1];
  const confirmationPayload = {
    ...payload,
    code,
    disclaimerAccepted: true,
  };

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const invalid = callAction(context, 'verifyBookingOtpAndCreateBooking', {
      ...confirmationPayload,
      code: '000000' === code ? '000001' : '000000',
    });
    assert.equal(invalid.errorCode, 'OTP_INVALID', invalid.message);
  }
  const exhausted = callAction(context, 'verifyBookingOtpAndCreateBooking', {
    ...confirmationPayload,
    code: '000000' === code ? '000001' : '000000',
  });
  assert.equal(exhausted.errorCode, 'OTP_ATTEMPTS_EXHAUSTED');
  assert.equal(emailSheet.values[1][headers.indexOf('attemptCount')], 3);
  assert.equal(emailSheet.values[1][headers.indexOf('usedAt')], 'ATTEMPTS_EXHAUSTED');

  callAction(context, 'releaseBookingHold', {
    clientRequestId: payload.clientRequestId,
    holdId: payload.holdId,
  });
  const expiryPayload = createActiveHold(context, validOtpPayload({
    clientRequestId: '223e4567-e89b-12d3-a456-426614174000',
    requestId: '223e4567-e89b-12d3-a456-426614174003',
    customer: { ...payload.customer, email: 'other@gmail.com' },
  }));
  callAction(context, 'requestBookingOtp', expiryPayload);
  const expiryRow = emailSheet.values[2];
  expiryRow[headers.indexOf('expiresAt')] = '2000-01-01T00:00:00.000Z';
  const expired = callAction(context, 'verifyBookingOtpAndCreateBooking', {
    ...expiryPayload,
    code: sentEmails[1].body.match(/\b(\d{6})\b/)[1],
    disclaimerAccepted: true,
  });
  assert.equal(expired.errorCode, 'OTP_EXPIRED');
  assert.equal(expiryRow[headers.indexOf('usedAt')], 'EXPIRED');
});

test('booking OTP rejects non-Gmail addresses and preserves the mail quota reserve', () => {
  const { context, sheets, sentEmails } = createHarness({ remainingMailQuota: 20 });
  vm.runInContext('setupProject()', context);
  const invalidEmail = callService(
    context,
    'requestBookingOtp_',
    validOtpPayload({ customer: { name: 'Test Guest', mobile: '9876543210', email: 'guest@example.com' } })
  );
  assert.equal(invalidEmail.success, false);
  assert.equal(invalidEmail.errorCode, 'INVALID_EMAIL');

  const lowQuotaPayload = createActiveHold(context, validOtpPayload());
  const lowQuota = callService(context, 'requestBookingOtp_', lowQuotaPayload);
  assert.equal(lowQuota.success, false);
  assert.equal(lowQuota.errorCode, 'EMAIL_QUOTA_LOW');
  assert.equal(sentEmails.length, 0);
  assert.equal(sheets.get('EmailCodes').getLastRow(), 1);
});
