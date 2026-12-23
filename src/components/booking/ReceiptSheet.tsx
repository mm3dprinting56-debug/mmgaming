import React from 'react';
import { AppSettings, Booking } from '../../types/models';
import { formatReadableDate, formatTimeRange12Hour } from '../../utils/dateTime';
import { formatCurrency } from '../../utils/priceCalculator';

interface ReceiptSheetProps {
  booking: Booking;
  settings: AppSettings;
  compactWidth?: boolean;
}

function formatReceiptMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return mobile;
}

function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  if (remainingMinutes > 0) parts.push(`${remainingMinutes} minutes`);
  return parts.join(' ') || `${minutes} minutes`;
}

function getRateUnit(durationMinutes: number, blockCount: number): string {
  const minutesPerBlock = blockCount > 0 ? durationMinutes / blockCount : durationMinutes;
  return minutesPerBlock === 60 ? 'HR' : `${minutesPerBlock} MIN`;
}

export const ReceiptSheet: React.FC<ReceiptSheetProps> = ({
  booking,
  settings,
  compactWidth = false,
}) => {
  const bookedOn = new Date(booking.createdAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).replace(/\b(am|pm)\b/i, (period) => period.toUpperCase());
  const hours = settings.open24Hours
    ? 'Open 24 hours'
    : `Open ${settings.operatingOpenTime} – ${settings.operatingCloseTime}`;

  return (
    <div
      className={`print-receipt-sheet mx-auto w-full rounded-lg border border-[var(--mm-line)] bg-[var(--mm-surface)] px-5 py-6 text-center text-[var(--mm-text)] shadow-[var(--mm-shadow)] ${
        compactWidth ? 'max-w-sm' : 'max-w-[420px]'
      }`}
    >
      <header className="flex flex-col items-center border-b border-dashed border-[var(--mm-line)] pb-4">
        <img
          src="/images/mm-gaming-cafe-logo.png"
          alt={settings.businessName}
          className="mb-2 h-32 w-32 object-contain"
        />
        <p className="font-bold uppercase tracking-[0.18em]">★ GAME PASS ★</p>
        <p className="mt-1 text-xs font-semibold uppercase tracking-wider">
          Booking Receipt · {hours}
        </p>
        <p className="mt-4 text-sm font-bold uppercase tracking-wider">Show this at the counter</p>
        <p className="mm-muted mt-1 text-xs">
          {settings.printerPreferences.footerNote ||
            'Arrive 5 minutes before your booked time.'}
        </p>
      </header>

      {settings.printerPreferences.includeDisclaimerOnReceipt && (
        <p className="border-b border-dashed border-[var(--mm-line)] py-3 text-left text-xs leading-relaxed">
          <strong>Disclaimer accepted:</strong> {settings.disclaimerText}
        </p>
      )}

      <section className="space-y-2 border-b border-dashed border-[var(--mm-line)] py-4 text-left">
        <div>
          <p className="mm-subtle text-[10px] font-bold uppercase tracking-[0.18em]">Booking ID</p>
          <p className="font-mono-tabular text-lg font-bold tracking-wider">{booking.id}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <p className="mm-subtle text-[10px] font-bold uppercase tracking-[0.18em]">Player</p>
            <p className="break-words font-semibold">{booking.customer.name}</p>
          </div>
          <div className="min-w-0">
            <p className="mm-subtle text-[10px] font-bold uppercase tracking-[0.18em]">Mobile</p>
            <p className="font-mono-tabular text-sm font-semibold">
              {formatReceiptMobile(booking.customer.mobile)}
            </p>
          </div>
        </div>
        <div>
          <p className="mm-subtle text-[10px] font-bold uppercase tracking-[0.18em]">Booked on</p>
          <p className="font-mono-tabular text-sm">{bookedOn}</p>
        </div>
      </section>

      <section className="border-b border-dashed border-[var(--mm-line)] py-4 text-left">
        <p className="mb-2 text-center text-xs font-bold uppercase tracking-[0.18em]">Your game</p>
        <div className="space-y-4">
          {booking.sessions.map((session) => (
            <div key={session.id} className="border-t border-dashed border-[var(--mm-line)] pt-3 first:border-0 first:pt-0">
              <p className="font-bold">{session.gameName}</p>
              <p className="mm-muted text-sm uppercase tracking-wide">
                {session.stationName.replace(/\s*[–—-]\s*/g, ' · ')}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                <span className="mm-subtle font-bold uppercase tracking-wider">Date</span>
                <span className="text-right">{formatReadableDate(session.date)}</span>
                <span className="mm-subtle font-bold uppercase tracking-wider">Time</span>
                <span className="text-right font-mono-tabular">
                  {formatTimeRange12Hour(session.startTime, session.endTime)}
                </span>
                <span className="mm-subtle font-bold uppercase tracking-wider">Duration</span>
                <span className="text-right">{formatDuration(session.durationMinutes)}</span>
              </div>
              <div className="mt-3 flex items-start justify-between gap-3 border-t border-dashed border-[var(--mm-line)] pt-2 text-sm">
                <span className="min-w-0 text-xs font-semibold uppercase leading-relaxed tracking-wide">
                  Session fee ({session.blockCount} × {settings.currencySymbol}{' '}
                  {session.capturedRate.toLocaleString('en-IN')} /{' '}
                  {getRateUnit(session.durationMinutes, session.blockCount)})
                </span>
                <span className="shrink-0 font-mono-tabular font-bold">
                  {formatCurrency(session.total, settings.currencySymbol)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-1 py-4">
        <p className="text-lg font-bold uppercase tracking-[0.18em]">Total</p>
        <p className="flex items-center justify-between gap-3 text-sm font-bold uppercase tracking-wider">
          <span>Pay at counter</span>
          <span className="font-mono-tabular text-xl">
            {formatCurrency(booking.total, settings.currencySymbol)}
          </span>
        </p>
      </section>

      <footer className="border-t border-dashed border-[var(--mm-line)] pt-3">
        <p className="text-sm font-bold uppercase tracking-[0.22em]">{booking.status}</p>
      </footer>
    </div>
  );
};
