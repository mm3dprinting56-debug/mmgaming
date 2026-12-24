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

function formatBookedOn(value: string): string {
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).replace(/\b(am|pm)\b/i, (period) => period.toUpperCase());
}

export const ReceiptSheet: React.FC<ReceiptSheetProps> = ({
  booking,
  settings,
  compactWidth = false,
}) => {
  const hours = settings.open24Hours
    ? 'Open 24 hours'
    : `Open ${settings.operatingOpenTime} – ${settings.operatingCloseTime}`;

  return (
    <article
      className={`print-receipt-sheet mx-auto w-full overflow-hidden border-[6px] border-[#b71c1c] bg-[#090909] px-3 py-4 text-[#f7e8c2] shadow-[0_16px_40px_rgba(0,0,0,0.28)] ${
        compactWidth ? 'receipt-compact max-w-[300px]' : 'max-w-[420px]'
      }`}
      style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
    >
      <header className="flex flex-col items-center px-2 pb-4 text-center">
        <img
          src="/images/mm-gaming-cafe-logo.png"
          alt={settings.businessName}
          className="mb-2 h-36 w-36 object-contain"
        />
        <p className="text-xl font-black uppercase tracking-[0.12em] text-[#ffbd22]">
          ★ GAME PASS ★
        </p>
        <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.32em] text-[#f4e3bf]">
          Booking Receipt · {hours}
        </p>
        <p className="mt-4 text-xs font-extrabold uppercase tracking-[0.16em] text-[#fff1d2]">
          Show this at the counter
        </p>
        <p className="mt-1 text-[11px] text-[#d3c4a4]">
          {settings.printerPreferences.footerNote ||
            'Arrive 5 minutes before your booked time.'}
        </p>
      </header>

      <div
        aria-hidden="true"
        className="-mx-1 h-3"
        style={{
          background:
            'radial-gradient(circle at 6px 6px, #f3e7c9 5px, transparent 5.5px) 0 0 / 12px 12px repeat-x',
        }}
      />

      <section className="bg-[#f3e7c9] px-4 pb-4 pt-2 text-[#21180f]">
        {settings.printerPreferences.includeDisclaimerOnReceipt && (
          <p className="border-b border-dashed border-[#b9aa8d] pb-3 text-xs leading-relaxed">
            <strong>Disclaimer accepted:</strong> {settings.disclaimerText}
          </p>
        )}

        <div className="flex items-start justify-between gap-2 border-b border-dashed border-[#b9aa8d] py-3">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#765f42]">Booking ID</p>
            <p className="mt-1 break-all font-mono text-lg font-black tracking-wide">{booking.id}</p>
          </div>
          <span className="mt-2 shrink-0 -rotate-3 border-2 border-[#b71c1c] px-2 py-1 text-[10px] font-black uppercase tracking-wide text-[#b71c1c]">
            {booking.status}
          </span>
        </div>

        <dl className="space-y-2 border-b border-dashed border-[#b9aa8d] py-3 text-xs">
          <div className="flex items-start justify-between gap-3">
            <dt className="font-bold uppercase tracking-[0.16em] text-[#765f42]">Player</dt>
            <dd className="break-words text-right font-bold">{booking.customer.name}</dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="font-bold uppercase tracking-[0.16em] text-[#765f42]">Mobile</dt>
            <dd className="text-right font-mono font-bold">{formatReceiptMobile(booking.customer.mobile)}</dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="font-bold uppercase tracking-[0.16em] text-[#765f42]">Booked on</dt>
            <dd className="text-right font-semibold">{formatBookedOn(booking.createdAt)}</dd>
          </div>
        </dl>

        <div className="mt-3 overflow-hidden border border-[#b71c1c]">
          <p className="bg-[#b71c1c] px-3 py-2 text-xs font-black uppercase tracking-[0.2em] text-white">
            Your game
          </p>
          {booking.sessions.map((session, index) => (
            <div
              key={session.id}
              className={`px-3 py-3 ${index > 0 ? 'border-t border-dashed border-[#b9aa8d]' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="break-words text-sm font-black">{session.gameName}</p>
                <p className="shrink-0 text-[10px] font-bold uppercase text-[#765f42]">
                  {session.stationName.replace(/\s*[–—-]\s*/g, ' · ')}
                </p>
              </div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
                <dt className="font-bold uppercase tracking-wider text-[#765f42]">Date</dt>
                <dd className="text-right">{formatReadableDate(session.date)}</dd>
                <dt className="font-bold uppercase tracking-wider text-[#765f42]">Time</dt>
                <dd className="text-right font-mono">
                  {formatTimeRange12Hour(session.startTime, session.endTime)}
                </dd>
                <dt className="font-bold uppercase tracking-wider text-[#765f42]">Duration</dt>
                <dd className="text-right">{formatDuration(session.durationMinutes)}</dd>
              </dl>
              <div className="mt-2 flex items-start justify-between gap-2 border-t border-dashed border-[#b9aa8d] pt-2 text-[11px]">
                <span className="font-semibold uppercase leading-relaxed">
                  Session fee ({session.blockCount} × {settings.currencySymbol}
                  {session.capturedRate.toLocaleString('en-IN')} /{' '}
                  {getRateUnit(session.durationMinutes, session.blockCount)})
                </span>
                <span className="shrink-0 font-mono font-black">
                  {formatCurrency(session.total, settings.currencySymbol)}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="border-b-2 border-dotted border-[#8d1b16] py-3 text-center">
          <p className="text-xs font-black uppercase tracking-[0.28em]">Total</p>
          <div className="mt-1 flex items-center justify-between gap-3 text-xs font-black uppercase">
            <span>Pay at counter</span>
            <span className="font-mono text-xl text-[#a51d18]">
              {formatCurrency(booking.total, settings.currencySymbol)}
            </span>
          </div>
        </div>
      </section>

      <footer className="flex flex-col items-center px-2 pt-4 text-center">
        <a
          href="https://g.page/r/CTfRpBX8vcNmEAE/review"
          target="_blank"
          rel="noreferrer"
          className="flex flex-col items-center text-[#ffbd22] no-underline"
        >
          <img
            src="/images/google-review-qr.png"
            alt="Scan to review MM Gaming Cafe on Google"
            className="mb-2 h-28 w-28 bg-white object-contain p-1"
          />
          <span className="text-[10px] font-black uppercase tracking-[0.16em]">
            Scan to review us on Google
          </span>
        </a>
      </footer>
    </article>
  );
};
