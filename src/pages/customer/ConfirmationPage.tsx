import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Printer } from 'lucide-react';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import { ReceiptSheet } from '../../components/booking/ReceiptSheet';
import { SessionCountdown } from '../../components/arena/SessionCountdown';
import { useAppContext } from '../../context/StoreContext';
import { formatReadableDate, formatTimeRange12Hour } from '../../utils/dateTime';
import { formatCurrency } from '../../utils/priceCalculator';

interface ConfirmationPageProps {
  bookingId: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;

export const ConfirmationPage: React.FC<ConfirmationPageProps> = ({ bookingId }) => {
  const { store, search, navigate, bookingConfirmation } = useAppContext();
  const [copied, setCopied] = useState(false);

  const booking = bookingConfirmation?.id === bookingId ? bookingConfirmation : undefined;
  const receiptEmailStatus = new URLSearchParams(search).get('receiptEmail');
  const symbol = store.settings.currencySymbol;

  const handleCopyId = async () => {
    if (!booking) return;
    try {
      await navigator.clipboard.writeText(booking.id);
    } catch {
      // Fallback for non-secure contexts / older browsers.
      const ta = document.createElement('textarea');
      ta.value = booking.id;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        return;
      } finally {
        document.body.removeChild(ta);
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (!booking) {
    return (
      <CustomerLayout>
        <div className="mx-auto max-w-xl px-4 py-24 text-center">
          <h1 className="mm-display text-5xl">Booking not found</h1>
          <p className="mm-muted mt-4 text-base">
            We could not find a booking with reference{' '}
            <span className="font-mono text-[var(--mm-text)]">{bookingId}</span> in this browser.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => navigate('/book')} className="mm-btn mm-btn-primary">
              Book a slot
            </button>
            <button type="button" onClick={() => navigate('/')} className="mm-btn mm-btn-ghost">
              Back to home
            </button>
          </div>
        </div>
      </CustomerLayout>
    );
  }

  const isConfirmed = booking.status === 'Confirmed';

  return (
    <CustomerLayout>
      <div className="mm-confirmation-page relative" data-station={booking.sessions[0]?.stationId}>
        <div
          aria-hidden="true"
          className="mm-confirmation-glow no-print pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        />

        <div className="relative mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6 lg:py-14">
          <motion.div
            className="no-print mm-card p-6 text-center sm:p-9"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, ease: EASE }}
          >
            <span
              className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
                isConfirmed ? 'bg-[var(--mm-accent)] shadow-[0_8px_24px_rgba(217,35,29,0.25)]' : 'bg-[var(--mm-surface-2)] text-[var(--mm-text-dim)]'
              }`}
            >
              <Check className="h-7 w-7" strokeWidth={3} />
            </span>
            <h1 className="mm-display mt-5 text-[clamp(2.25rem,6vw,4rem)] leading-none">
              {isConfirmed ? 'You are booked.' : `Booking ${booking.status.toLowerCase()}`}
            </h1>
            <p className="mm-muted mx-auto mt-3 max-w-md text-base">
              Show this Booking ID at the {store.settings.businessName} counter when you arrive.
              Payment is at the counter.
            </p>

            <div className="mx-auto mt-6 max-w-md rounded-xl border border-[var(--mm-accent)]/35 bg-[color-mix(in_srgb,var(--mm-accent)_8%,var(--mm-surface))] p-4">
              <p className="mm-muted text-sm">Booking ID</p>
              <p data-testid="confirmed-booking-id" className="mt-1 font-mono text-3xl font-bold tracking-[0.14em] sm:text-4xl">
                {booking.id}
              </p>
              <button type="button" onClick={handleCopyId} className="mm-btn mm-btn-ghost mm-btn-sm mt-3">
                {copied ? <Check className="h-4 w-4 text-emerald-800" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy ID'}
              </button>
            </div>

            <dl className="mx-auto mt-6 grid max-w-md grid-cols-1 gap-4 text-left text-base sm:grid-cols-3">
              <div>
                <dt className="mm-subtle text-sm">Name</dt>
                <dd className="truncate font-semibold">{booking.customer.name}</dd>
              </div>
              <div>
                <dt className="mm-subtle text-sm">Mobile</dt>
                <dd className="font-mono tabular-nums">{booking.customer.mobile}</dd>
              </div>
              <div>
                <dt className="mm-subtle text-sm">Status</dt>
                <dd className={isConfirmed ? 'font-semibold text-emerald-800' : 'font-semibold text-[var(--mm-text-dim)]'}>{booking.status}</dd>
              </div>
            </dl>
            {receiptEmailStatus === 'Sent' && (
              <p role="status" className="mx-auto mt-5 max-w-md rounded-lg border border-emerald-700/25 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
                Your themed receipt was sent to the email address used for this booking.
              </p>
            )}
            {receiptEmailStatus === 'Failed' && (
              <p role="alert" className="mx-auto mt-5 max-w-md rounded-lg border border-amber-700/30 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
                Your booking is confirmed, but the receipt email could not be sent. You can print the receipt below.
              </p>
            )}
          </motion.div>

          <motion.ul
            className="no-print space-y-3"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15, ease: EASE }}
          >
            {booking.sessions.map((s, i) => (
              <li key={s.id} className="mm-card p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="mm-subtle text-sm">
                      Session {i + 1} · {s.stationName}
                    </p>
                    <p className="mm-display mt-1 break-words text-2xl sm:text-3xl">{s.gameName}</p>
                  </div>
                  <p className="mm-display shrink-0 text-2xl sm:text-3xl">{formatCurrency(s.total, symbol)}</p>
                </div>
                <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="mm-subtle text-sm">Date</dt>
                    <dd>{formatReadableDate(s.date)}</dd>
                  </div>
                  <div>
                    <dt className="mm-subtle text-sm">Time</dt>
                    <dd className="whitespace-nowrap font-mono tabular-nums">
                      {formatTimeRange12Hour(s.startTime, s.endTime)}
                    </dd>
                  </div>
                </dl>
                {booking.status === 'Confirmed' && !s.released && (
                  <SessionCountdown
                    className="mt-3 border-t border-[var(--mm-line)] pt-3"
                    date={s.date}
                    startTime={s.startTime}
                    endTime={s.endTime}
                  />
                )}
                {s.released && <p className="mt-3 border-t border-[var(--mm-line)] pt-3 text-sm font-semibold text-[var(--mm-amber)]">This slot was released.</p>}
              </li>
            ))}
            <li className="flex items-center justify-between rounded-lg border border-[var(--mm-line)] px-4 py-3">
              <span className="text-base font-semibold text-[var(--mm-text-dim)]">Total</span>
              <span className="mm-display text-3xl">{formatCurrency(booking.total, symbol)}</span>
            </li>
          </motion.ul>

          <div className="no-print flex flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={() => window.print()} className="mm-btn mm-btn-primary">
              <Printer className="h-4 w-4" /> Print receipt
            </button>
            <button type="button" onClick={() => navigate('/book')} className="mm-btn mm-btn-ghost">
              Book another slot
            </button>
            <button type="button" onClick={() => navigate('/')} className="mm-btn mm-btn-ghost">
              Back to home
            </button>
          </div>

          <div className="receipt-print-only">
            <ReceiptSheet booking={booking} settings={store.settings} />
          </div>
        </div>
      </div>
    </CustomerLayout>
  );
};
