export type StationId = 'ps5' | 'ps4' | 'system' | 'jcb-sand';

export type PosterRule = 'carousel-3' | 'single-per-game' | 'per-game-carousel';

export type PosterFocalStyle = 'full' | 'zoom-upper' | 'zoom-lower' | 'warm-dusk';

export type BookingStatus = 'Confirmed' | 'Completed' | 'Cancelled';

export type SlotStatus = 'available' | 'booked' | 'disabled';

export interface Station {
  id: StationId;
  name: string;
  shortName: string;
  screenLabel: string;
  badge?: string;
  posterRule: PosterRule;
  enabled: boolean;
  description: string;
}

export interface Game {
  id: string;
  stationId: StationId;
  name: string;
  description: string;
  enabled: boolean;
  status?: 'Available' | 'Coming soon' | 'Hidden';
  comingSoon?: boolean;
  archived?: boolean;
  highlights?: string[];
  videoPath?: string;
  displayOrder?: number;
  pricePer30Min: number;
  pricePerHour?: number;
  accentColor: string;
}

export interface Poster {
  id: string;
  gameId: string;
  stationId: StationId;
  title: string;
  subtitle?: string;
  imagePath: string;
  focalStyle?: PosterFocalStyle;
  order: number;
  enabled: boolean;
}

export interface SlotOverride {
  id: string;
  stationId: StationId;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  state: 'disabled' | 'custom-added';
  reason?: string;
}

export interface StationScheduleExtension {
  stationId: StationId;
  date: string; // YYYY-MM-DD
  openTime: string; // HH:mm
  closeTime: string; // HH:mm
  removedStartTimes: string[]; // HH:mm removed unbooked slots
}

export interface ComputedTimeSlot {
  stationId: StationId;
  date: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  status: SlotStatus;
  bookingId?: string;
  gameName?: string;
  customerName?: string;
  reason?: string;
  isCustomAdded?: boolean;
}

export interface CustomerDetails {
  name: string;
  mobile: string;
}

export interface DraftSessionInput {
  id: string;
  stationId: StationId;
  gameId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}

export interface BookedSession {
  id: string;
  stationId: StationId;
  stationName: string;
  gameId: string;
  gameName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  blockCount: number;
  capturedRate: number; // Price per slot captured at booking time
  total: number;
  released?: boolean;
  releasedAt?: string;
  releaseNote?: string;
}

export interface BookingHistoryEvent {
  timestamp: string;
  action: string;
  note?: string;
}

export interface Booking {
  id: string; // Unique six-character booking reference, e.g. GC0421
  customer: CustomerDetails;
  createdAt: string; // ISO string
  status: BookingStatus;
  disclaimerAccepted: boolean;
  sessions: BookedSession[];
  total: number;
  history: BookingHistoryEvent[];
}

export interface PrinterPreferences {
  autoPrintPreference: boolean;
  paperWidth: '80mm' | 'A4';
  includeDisclaimerOnReceipt: boolean;
  footerNote: string;
}

export interface AppSettings {
  businessName: string;
  supportContact: string;
  shopAddress: string;
  currencySymbol: string;
  defaultPricePer30Min: number;
  defaultPricePerHour?: number;
  minBookingDurationMinutes: number;
  operatingOpenTime: string; // HH:mm
  operatingCloseTime: string; // HH:mm
  open24Hours: boolean;
  disclaimerText: string;
  notificationsEnabled: boolean;
  printerPreferences: PrinterPreferences;
}

export interface GameCentreStore {
  version: number;
  stations: Station[];
  games: Game[];
  posters: Poster[];
  slotOverrides: SlotOverride[];
  scheduleExtensions: StationScheduleExtension[];
  bookings: Booking[];
  settings: AppSettings;
  publicBookedRanges?: PublicBookedRange[];
}

export interface PublicBookedRange {
  stationId: StationId;
  date: string;
  startTime: string;
  endTime: string;
}

export interface DailyReportSummary {
  date: string;
  totalBookings: number;
  confirmedBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  totalSessions: number;
  totalRevenue: number;
  cancelledValue: number;
  revenueByStation: Array<{
    stationId: StationId;
    stationName: string;
    sessionCount: number;
    revenue: number;
  }>;
  revenueByGame: Array<{
    gameId: string;
    gameName: string;
    stationName: string;
    sessionCount: number;
    revenue: number;
  }>;
}
