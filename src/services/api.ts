import {
  AppSettings,
  Booking,
  GameCentreStore,
  Game,
  Poster,
  Station,
  StationId,
  StationScheduleExtension,
  SlotOverride,
} from '../types/models';

export interface PublicSettings {
  businessName: string;
  supportContact: string;
  shopAddress: string;
  currencySymbol: string;
  defaultPricePer30Min: number;
  defaultPricePerHour: number;
  minBookingDurationMinutes: number;
  operatingOpenTime: string;
  operatingCloseTime: string;
  open24Hours: boolean;
  disclaimerText: string;
}

export interface PublicBookedRange {
  stationId: StationId;
  date: string;
  startTime: string;
  endTime: string;
}

export interface PublicData {
  stations: Station[];
  games: Game[];
  posters: Poster[];
  settings: PublicSettings;
  slotOverrides: SlotOverride[];
  scheduleExtensions: StationScheduleExtension[];
  bookedRanges: PublicBookedRange[];
  serverTime: string;
}

export interface BookingOtpSession {
  stationId: StationId;
  gameId: string;
  date: string;
  startTime: string;
  endTime: string;
}

export interface BookingOtpCustomer {
  name: string;
  mobile: string;
  email: string;
}

export interface RequestBookingOtpPayload {
  clientRequestId: string;
  requestId: string;
  holdId: string;
  customer: BookingOtpCustomer;
  sessions: BookingOtpSession[];
}

export interface BookingHoldRequest {
  clientRequestId: string;
  sessions: BookingOtpSession[];
}

export interface BookingHoldResult {
  holdId: string;
  clientRequestId: string;
  expiresAt: string;
  serverTime: string;
}

export interface BookingOtpRequestResult {
  requestId: string;
  expiresAt: string;
  maskedEmail: string;
  alreadySent: boolean;
}

export interface VerifyBookingOtpPayload {
  clientRequestId: string;
  requestId: string;
  holdId: string;
  code: string;
  disclaimerAccepted: true;
  customer: BookingOtpCustomer;
  sessions: BookingOtpSession[];
}

export interface BookingCreationResult {
  booking: Booking;
  receiptEmailStatus?: ReceiptEmailStatus;
}

export type ReceiptEmailStatus = 'Sent' | 'Failed' | 'Skipped' | 'Pending';

export interface AdminBookingRequest {
  clientRequestId: string;
  customer: {
    name: string;
    mobile: string;
    email?: string;
  };
  sessions: BookingOtpSession[];
  disclaimerAccepted?: boolean;
}

export type AdminBookingStatus = 'Completed' | 'Cancelled';

export interface AdminData {
  username: string;
  store: GameCentreStore;
  customers: Array<{
    id: string;
    name: string;
    mobile: string;
    email: string;
    bookingIds: string[];
    createdAt: string;
    updatedAt: string;
  }>;
  notifications: Array<{
    id: string;
    bookingId: string;
    type: string;
    recipient: string;
    status: string;
    attemptCount: number;
    createdAt: string;
    sentAt: string;
    lastError: string;
  }>;
  remainingMailQuota: number;
  serverTime: string;
}

export type AdminAction =
  | 'updateAdminBookingStatus'
  | 'addGame'
  | 'updateGame'
  | 'deleteGame'
  | 'toggleGameEnabled'
  | 'addPoster'
  | 'replacePoster'
  | 'setPrimaryPoster'
  | 'removePoster'
  | 'reorderPoster'
  | 'setSlotDisabled'
  | 'addCustomSlot'
  | 'removeUnbookedSlot'
  | 'extendStationSchedule'
  | 'updateSettings'
  | 'releaseBookedSlotForNoShow'
  | 'uploadPoster';

interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  message: string;
  errorCode: string;
}

export class ApiError extends Error {
  readonly errorCode: string;
  readonly cause?: unknown;

  constructor(message: string, errorCode: string, cause?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.errorCode = errorCode;
    this.cause = cause;
  }
}

function isApiEnvelope(value: unknown): value is ApiEnvelope<unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const envelope = value as Record<string, unknown>;
  return (
    typeof envelope.success === 'boolean' &&
    'data' in envelope &&
    typeof envelope.message === 'string' &&
    typeof envelope.errorCode === 'string'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isReceiptEmailStatus(value: unknown): value is ReceiptEmailStatus {
  return ['Sent', 'Failed', 'Skipped', 'Pending'].some((status) => status === value);
}

function hasOnlyKeys(value: unknown, allowedKeys: readonly string[]): value is Record<string, unknown> {
  return isRecord(value) && Object.keys(value).every((key) => allowedKeys.includes(key));
}

function isPublicData(value: unknown): value is PublicData {
  const topLevelKeys = [
    'stations',
    'games',
    'posters',
    'settings',
    'slotOverrides',
    'scheduleExtensions',
    'bookedRanges',
    'serverTime',
  ];
  if (!hasOnlyKeys(value, topLevelKeys)) return false;
  if (
    !Array.isArray(value.stations) ||
    !Array.isArray(value.games) ||
    !Array.isArray(value.posters) ||
    !Array.isArray(value.slotOverrides) ||
    !Array.isArray(value.scheduleExtensions) ||
    !Array.isArray(value.bookedRanges) ||
    typeof value.serverTime !== 'string' ||
    !Number.isFinite(Date.parse(value.serverTime))
  ) {
    return false;
  }

  const settingsKeys = [
    'businessName',
    'supportContact',
    'shopAddress',
    'currencySymbol',
    'defaultPricePer30Min',
    'defaultPricePerHour',
    'minBookingDurationMinutes',
    'operatingOpenTime',
    'operatingCloseTime',
    'open24Hours',
    'disclaimerText',
  ];
  const settings = value.settings;
  if (!hasOnlyKeys(settings, settingsKeys)) return false;
  if (!settingsKeys.every((key) => key in settings)) return false;

  const publicCollections: Array<[unknown[], string[]]> = [
    [value.stations, ['id', 'name', 'shortName', 'screenLabel', 'badge', 'posterRule', 'enabled', 'description']],
    [value.games, ['id', 'stationId', 'name', 'description', 'enabled', 'status', 'comingSoon', 'archived', 'highlights', 'videoPath', 'displayOrder', 'pricePer30Min', 'pricePerHour', 'accentColor']],
    [value.posters, ['id', 'gameId', 'stationId', 'title', 'subtitle', 'imagePath', 'focalStyle', 'order', 'enabled']],
    [value.slotOverrides, ['id', 'stationId', 'date', 'startTime', 'endTime', 'state', 'reason']],
    [value.scheduleExtensions, ['stationId', 'date', 'openTime', 'closeTime', 'removedStartTimes']],
    [value.bookedRanges, ['stationId', 'date', 'startTime', 'endTime']],
  ];
  const collectionsAllowed = publicCollections.every(([records, allowedKeys]) =>
    records.every((record) => hasOnlyKeys(record, allowedKeys))
  );
  const bookedRangesAreSafe = value.bookedRanges.every((range) => {
    if (!hasOnlyKeys(range, ['stationId', 'date', 'startTime', 'endTime'])) return false;
    return (
      Object.keys(range).length === 4 &&
      ['ps5', 'ps4', 'system', 'jcb-sand'].includes(String(range.stationId)) &&
      typeof range.date === 'string' &&
      typeof range.startTime === 'string' &&
      typeof range.endTime === 'string'
    );
  });
  return collectionsAllowed && bookedRangesAreSafe;
}

async function requestApi<T>(
  action: string,
  payload: object = {},
  token = ''
): Promise<T> {
  const apiUrl = import.meta.env.VITE_API_URL?.trim();
  if (!apiUrl) {
    throw new ApiError('VITE_API_URL is not configured.', 'API_NOT_CONFIGURED');
  }

  let response: Response;
  try {
    response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, payload, token }),
    });
  } catch (error) {
    throw new ApiError('Could not reach the booking service. Check your connection and retry.', 'NETWORK_ERROR', error);
  }

  if (!response.ok) {
    throw new ApiError(
      `The booking service returned HTTP ${response.status}.`,
      'HTTP_ERROR'
    );
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    throw new ApiError('The booking service returned an invalid response.', 'INVALID_RESPONSE', error);
  }

  if (!isApiEnvelope(body)) {
    throw new ApiError('The booking service returned an unexpected response shape.', 'INVALID_RESPONSE');
  }
  if (!body.success) {
    throw new ApiError(body.message || 'The booking service rejected the request.', body.errorCode || 'API_ERROR');
  }
  if (body.data === null) {
    throw new ApiError('The booking service returned no data.', 'EMPTY_RESPONSE');
  }

  return body.data as T;
}

export async function getPublicData(): Promise<PublicData> {
  const data = await requestApi<unknown>('getPublicData');
  if (!isPublicData(data)) {
    throw new ApiError('The booking service returned invalid or non-public cafe data.', 'INVALID_RESPONSE');
  }
  return data;
}

export async function requestBookingOtp(
  payload: RequestBookingOtpPayload
): Promise<BookingOtpRequestResult> {
  const data = await requestApi<unknown>('requestBookingOtp', payload);
  if (
    !isRecord(data) ||
    typeof data.requestId !== 'string' ||
    typeof data.expiresAt !== 'string' ||
    !Number.isFinite(Date.parse(data.expiresAt)) ||
    typeof data.maskedEmail !== 'string' ||
    typeof data.alreadySent !== 'boolean'
  ) {
    throw new ApiError('The booking service returned an invalid OTP request response.', 'INVALID_RESPONSE');
  }
  return {
    requestId: data.requestId,
    expiresAt: data.expiresAt,
    maskedEmail: data.maskedEmail,
    alreadySent: data.alreadySent,
  };
}

export async function createBookingHold(
  payload: BookingHoldRequest
): Promise<BookingHoldResult> {
  const data = await requestApi<unknown>('createBookingHold', payload);
  if (
    !isRecord(data) ||
    typeof data.holdId !== 'string' ||
    typeof data.clientRequestId !== 'string' ||
    typeof data.expiresAt !== 'string' ||
    !Number.isFinite(Date.parse(data.expiresAt)) ||
    typeof data.serverTime !== 'string' ||
    !Number.isFinite(Date.parse(data.serverTime))
  ) {
    throw new ApiError('The booking service returned an invalid hold response.', 'INVALID_RESPONSE');
  }
  return {
    holdId: data.holdId,
    clientRequestId: data.clientRequestId,
    expiresAt: data.expiresAt,
    serverTime: data.serverTime,
  };
}

export async function verifyBookingOtpAndCreateBooking(
  payload: VerifyBookingOtpPayload
): Promise<BookingCreationResult> {
  const data = await requestApi<unknown>('verifyBookingOtpAndCreateBooking', payload);
  if (!isRecord(data) || !isBooking(data.booking) || data.booking.status !== 'Confirmed') {
    throw new ApiError('The booking service returned an invalid booking confirmation.', 'INVALID_RESPONSE');
  }
  let receiptEmailStatus: ReceiptEmailStatus | undefined;
  if (data.receiptEmailStatus !== undefined) {
    if (!isReceiptEmailStatus(data.receiptEmailStatus)) {
      throw new ApiError('The booking service returned an invalid receipt email status.', 'INVALID_RESPONSE');
    }
    receiptEmailStatus = data.receiptEmailStatus;
  }
  return {
    booking: data.booking,
    receiptEmailStatus,
  };
}

export async function releaseBookingHold(
  clientRequestId: string,
  holdId: string
): Promise<void> {
  const data = await requestApi<unknown>('releaseBookingHold', { clientRequestId, holdId });
  if (!isRecord(data) || data.released !== true) {
    throw new ApiError('The booking service returned an invalid hold release response.', 'INVALID_RESPONSE');
  }
}

export async function getAdminBookings(token: string): Promise<Booking[]> {
  const data = await requestApi<unknown>('getAdminBookings', {}, token);
  if (!isRecord(data) || !Array.isArray(data.bookings) || !data.bookings.every(isBooking)) {
    throw new ApiError('The booking service returned invalid admin booking data.', 'INVALID_RESPONSE');
  }
  return data.bookings;
}

export async function loginAdmin(
  username: string,
  password: string
): Promise<{ token: string; username: string; expiresAt: string }> {
  const data = await requestApi<unknown>('login', { username, password });
  if (
    !isRecord(data) ||
    typeof data.token !== 'string' ||
    data.token.length < 32 ||
    data.token.length > 512 ||
    typeof data.username !== 'string' ||
    typeof data.expiresAt !== 'string' ||
    !Number.isFinite(Date.parse(data.expiresAt))
  ) {
    throw new ApiError('The booking service returned an invalid admin session.', 'INVALID_RESPONSE');
  }
  return { token: data.token, username: data.username, expiresAt: data.expiresAt };
}

export async function logoutAdmin(token: string): Promise<void> {
  const data = await requestApi<unknown>('logout', {}, token);
  if (!isRecord(data) || data.loggedOut !== true) {
    throw new ApiError('The booking service returned an invalid sign-out response.', 'INVALID_RESPONSE');
  }
}

export async function changeAdminPassword(
  currentPassword: string,
  newPassword: string,
  token: string
): Promise<void> {
  const data = await requestApi<unknown>(
    'changePassword',
    { currentPassword, newPassword },
    token
  );
  if (!isRecord(data) || data.passwordChanged !== true) {
    throw new ApiError('The booking service returned an invalid password-change response.', 'INVALID_RESPONSE');
  }
}

export async function getAdminData(token: string): Promise<AdminData> {
  const data = await requestApi<unknown>('getAdminData', {}, token);
  if (!isAdminData(data)) {
    throw new ApiError('The booking service returned invalid admin data.', 'INVALID_RESPONSE');
  }
  return data;
}

export async function performAdminAction(
  action: AdminAction,
  payload: object,
  token: string
): Promise<Record<string, unknown>> {
  const data = await requestApi<unknown>(action, payload, token);
  if (!isRecord(data)) {
    throw new ApiError('The booking service returned an invalid admin action response.', 'INVALID_RESPONSE');
  }
  return data;
}

export async function createAdminBooking(
  payload: AdminBookingRequest,
  token: string
): Promise<BookingCreationResult> {
  const data = await requestApi<unknown>('createAdminBooking', payload, token);
  if (!isRecord(data) || !isBooking(data.booking) || data.booking.status !== 'Confirmed') {
    throw new ApiError('The booking service returned an invalid admin booking confirmation.', 'INVALID_RESPONSE');
  }
  let receiptEmailStatus: ReceiptEmailStatus | undefined;
  if (data.receiptEmailStatus !== undefined) {
    if (!isReceiptEmailStatus(data.receiptEmailStatus)) {
      throw new ApiError('The booking service returned an invalid receipt email status.', 'INVALID_RESPONSE');
    }
    receiptEmailStatus = data.receiptEmailStatus;
  }
  return { booking: data.booking, receiptEmailStatus };
}

export async function updateAdminBookingStatus(
  bookingId: string,
  status: AdminBookingStatus,
  token: string,
  note?: string
): Promise<Booking> {
  const data = await requestApi<unknown>(
    'updateAdminBookingStatus',
    { bookingId, status, note },
    token
  );
  if (!isRecord(data) || !isBooking(data.booking) || data.booking.status !== status) {
    throw new ApiError('The booking service returned an invalid status update.', 'INVALID_RESPONSE');
  }
  return data.booking;
}

function isBooking(value: unknown): value is Booking {
  if (!isRecord(value) || !isRecord(value.customer) || !Array.isArray(value.sessions) || !Array.isArray(value.history)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.customer.name === 'string' &&
    typeof value.customer.mobile === 'string' &&
    typeof value.createdAt === 'string' &&
    Number.isFinite(Date.parse(value.createdAt)) &&
    (value.status === 'Confirmed' || value.status === 'Completed' || value.status === 'Cancelled') &&
    typeof value.disclaimerAccepted === 'boolean' &&
    typeof value.total === 'number' &&
    value.sessions.every((session) =>
      isRecord(session) &&
      typeof session.id === 'string' &&
      typeof session.stationId === 'string' &&
      typeof session.stationName === 'string' &&
      typeof session.gameId === 'string' &&
      typeof session.gameName === 'string' &&
      typeof session.date === 'string' &&
      typeof session.startTime === 'string' &&
      typeof session.endTime === 'string' &&
      typeof session.durationMinutes === 'number' &&
      typeof session.blockCount === 'number' &&
      typeof session.capturedRate === 'number' &&
      typeof session.total === 'number'
    )
  );
}

function isAdminData(value: unknown): value is AdminData {
  if (
    !isRecord(value) ||
    typeof value.username !== 'string' ||
    typeof value.serverTime !== 'string' ||
    !Number.isFinite(Date.parse(value.serverTime)) ||
    !Number.isFinite(value.remainingMailQuota) ||
    !Array.isArray(value.customers) ||
    !Array.isArray(value.notifications)
  ) {
    return false;
  }
  const store = value.store;
  if (
    !isRecord(store) ||
    typeof store.version !== 'number' ||
    !Array.isArray(store.bookings) ||
    !Array.isArray(store.publicBookedRanges) ||
    !store.bookings.every(isBooking)
  ) {
    return false;
  }
  const settings = store.settings;
  if (!isRecord(settings)) return false;
  const publicData = {
    stations: store.stations,
    games: store.games,
    posters: store.posters,
    settings: {
      businessName: settings.businessName,
      supportContact: settings.supportContact,
      shopAddress: settings.shopAddress,
      currencySymbol: settings.currencySymbol,
      defaultPricePer30Min: settings.defaultPricePer30Min,
      defaultPricePerHour: settings.defaultPricePerHour,
      minBookingDurationMinutes: settings.minBookingDurationMinutes,
      operatingOpenTime: settings.operatingOpenTime,
      operatingCloseTime: settings.operatingCloseTime,
      open24Hours: settings.open24Hours,
      disclaimerText: settings.disclaimerText,
    },
    slotOverrides: store.slotOverrides,
    scheduleExtensions: store.scheduleExtensions,
    bookedRanges: store.publicBookedRanges,
    serverTime: value.serverTime,
  };
  if (
    !isPublicData(publicData) ||
    typeof settings.notificationsEnabled !== 'boolean' ||
    !isRecord(settings.printerPreferences) ||
    typeof settings.printerPreferences.autoPrintPreference !== 'boolean' ||
    (settings.printerPreferences.paperWidth !== '80mm' &&
      settings.printerPreferences.paperWidth !== 'A4') ||
    typeof settings.printerPreferences.includeDisclaimerOnReceipt !== 'boolean' ||
    typeof settings.printerPreferences.footerNote !== 'string'
  ) {
    return false;
  }

  const isCustomer = (customer: unknown) =>
    isRecord(customer) &&
    typeof customer.id === 'string' &&
    typeof customer.name === 'string' &&
    typeof customer.mobile === 'string' &&
    typeof customer.email === 'string' &&
    Array.isArray(customer.bookingIds) &&
    customer.bookingIds.every((id) => typeof id === 'string') &&
    typeof customer.createdAt === 'string' &&
    typeof customer.updatedAt === 'string';
  const isNotification = (notification: unknown) =>
    isRecord(notification) &&
    typeof notification.id === 'string' &&
    typeof notification.bookingId === 'string' &&
    typeof notification.type === 'string' &&
    typeof notification.recipient === 'string' &&
    typeof notification.status === 'string' &&
    Number.isFinite(notification.attemptCount) &&
    typeof notification.createdAt === 'string' &&
    typeof notification.sentAt === 'string' &&
    typeof notification.lastError === 'string';
  return (
    store.bookings.every(isBooking) &&
    value.customers.every(isCustomer) &&
    value.notifications.every(isNotification)
  );
}
