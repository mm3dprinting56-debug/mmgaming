var APP_TIME_ZONE = 'Asia/Kolkata';
var BOOKING_HOLD_SECONDS = 180;
var BOOKING_SLOT_GRACE_MINUTES = 15;
var OTP_EXPIRY_MINUTES = 3;
var OTP_MAX_ATTEMPTS = 3;
var OTP_DAILY_QUOTA_RESERVE = 20;
var ADMIN_PASSWORD_HASH_ITERATIONS = 100000;
var ADMIN_SESSION_HOURS = 12;
var ADMIN_PASSWORD_MIN_LENGTH = 12;
var ADMIN_LOGIN_MAX_FAILURES = 5;
var ADMIN_LOGIN_WINDOW_SECONDS = 900;
var ADMIN_LOGIN_FAILURE_CACHE_KEY = 'MM_GAMING_CAFE_ADMIN_LOGIN_FAILURES';
var MAX_POSTER_BYTES = 10 * 1024 * 1024;
var ALLOWED_POSTER_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

var SCRIPT_PROPERTY_KEYS = {
  spreadsheetId: 'SPREADSHEET_ID',
  posterFolderId: 'POSTER_FOLDER_ID',
  adminUsername: 'ADMIN_USERNAME',
  adminInitialPassword: 'ADMIN_INITIAL_PASSWORD',
  adminPasswordSalt: 'ADMIN_PASSWORD_SALT',
  adminPasswordHash: 'ADMIN_PASSWORD_HASH',
  adminPasswordIterations: 'ADMIN_PASSWORD_ITERATIONS',
};

var SHEET_HEADERS = {
  Stations: [
    'id',
    'name',
    'shortName',
    'screenLabel',
    'badge',
    'posterRule',
    'enabled',
    'description',
  ],
  Games: [
    'id',
    'stationId',
    'name',
    'description',
    'enabled',
    'status',
    'comingSoon',
    'archived',
    'highlights',
    'videoPath',
    'displayOrder',
    'pricePer30Min',
    'pricePerHour',
    'accentColor',
  ],
  Posters: [
    'id',
    'gameId',
    'stationId',
    'title',
    'subtitle',
    'imagePath',
    'focalStyle',
    'order',
    'enabled',
  ],
  SlotOverrides: [
    'id',
    'stationId',
    'date',
    'startTime',
    'endTime',
    'state',
    'reason',
  ],
  ScheduleExtensions: [
    'stationId',
    'date',
    'openTime',
    'closeTime',
    'removedStartTimes',
  ],
  Bookings: [
    'id',
    'customerId',
    'customerName',
    'customerMobile',
    'customerEmail',
    'createdAt',
    'status',
    'disclaimerAccepted',
    'total',
    'source',
    'clientRequestId',
  ],
  BookingSessions: [
    'id',
    'bookingId',
    'stationId',
    'stationName',
    'gameId',
    'gameName',
    'date',
    'startTime',
    'endTime',
    'durationMinutes',
    'blockCount',
    'capturedRate',
    'total',
    'released',
    'releasedAt',
    'releaseNote',
  ],
  BookingHistory: ['bookingId', 'timestamp', 'action', 'note', 'actor'],
  Settings: ['key', 'value'],
  Customers: ['id', 'name', 'mobile', 'email', 'bookingIds', 'createdAt', 'updatedAt'],
  Sessions: ['id', 'username', 'tokenHash', 'createdAt', 'expiresAt', 'revokedAt', 'lastSeenAt'],
  EmailCodes: [
    'requestId',
    'customerName',
    'mobile',
    'email',
    'holdId',
    'sessionsFingerprint',
    'codeSalt',
    'codeHash',
    'expiresAt',
    'attemptCount',
    'verifiedAt',
    'usedAt',
    'createdAt',
    'lastSentAt',
  ],
  BookingHolds: [
    'id',
    'clientRequestId',
    'createdAt',
    'expiresAt',
    'status',
    'sessionsFingerprint',
    'sessionsJson',
  ],
  Notifications: [
    'id',
    'bookingId',
    'type',
    'recipient',
    'status',
    'attemptCount',
    'createdAt',
    'sentAt',
    'lastError',
    'requestKey',
  ],
  AuditLog: ['id', 'actor', 'action', 'entityType', 'entityId', 'timestamp', 'detailsJson'],
};
