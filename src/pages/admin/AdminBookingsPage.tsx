import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Eye,
  Printer,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useAppContext } from '../../context/StoreContext';
import { ReceiptSheet } from '../../components/booking/ReceiptSheet';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { StatusBanner, StatusNotice } from '../../components/admin/StatusBanner';
import { Booking, BookingStatus, StationId } from '../../types/models';
import { updateBookingStatus } from '../../services/catalogService';
import { formatReadableDate, formatTimeRange12Hour } from '../../utils/dateTime';
import { formatCurrency } from '../../utils/priceCalculator';

export const AdminBookingsPage: React.FC = () => {
  const { store } = useAppContext();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [stationFilter, setStationFilter] = useState<'all' | StationId>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [notice, setNotice] = useState<StatusNotice | null>(null);

  const counts = useMemo(() => {
    let confirmed = 0;
    let completed = 0;
    let cancelled = 0;
    for (const b of store.bookings) {
      if (b.status === 'Confirmed') confirmed += 1;
      else if (b.status === 'Completed') completed += 1;
      else cancelled += 1;
    }
    return { all: store.bookings.length, confirmed, completed, cancelled };
  }, [store.bookings]);

  const filteredBookings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (
        stationFilter !== 'all' &&
        !b.sessions.some((s) => s.stationId === stationFilter)
      ) {
        return false;
      }
      if (dateFilter && !b.sessions.some((s) => s.date === dateFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        b.id.toLowerCase().includes(q) ||
        b.customer.name.toLowerCase().includes(q) ||
        b.customer.mobile.toLowerCase().includes(q) ||
        b.sessions.some((s) => s.gameName.toLowerCase().includes(q))
      );
    });
  }, [store.bookings, query, statusFilter, stationFilter, dateFilter]);

  const hasActiveFilters =
    query.trim() !== '' || statusFilter !== 'all' || stationFilter !== 'all' || dateFilter !== '';

  const showNotice = (text: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  const handleCompleteBooking = (booking: Booking) => {
    const result = updateBookingStatus(booking.id, 'Completed');
    if (!result.ok) {
      showNotice(result.error, 'error');
      return;
    }
    showNotice(`Booking ${booking.id} marked as Completed.`);
  };

  const handleConfirmCancel = () => {
    if (!cancelTarget) return;
    const result = updateBookingStatus(cancelTarget.id, 'Cancelled');
    if (!result.ok) {
      showNotice(result.error, 'error');
      return;
    }
    showNotice(`Booking ${cancelTarget.id} cancelled and all reserved time slots reopened.`);
    setCancelTarget(null);
  };

  return (
    <AdminLayout
      title="Booking Management"
      subtitle="Search bookings, filter by screen or date, update status, and print customer receipts"
    >
      <div className="space-y-5">
        <StatusBanner notice={notice} onDismiss={() => setNotice(null)} className="no-print" />

        {/* Status Quick Tabs + Search / Screen / Date Filters */}
        <section className="no-print admin-surface rounded-xl p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'Confirmed', label: `Confirmed (${counts.confirmed})` },
                  { id: 'Completed', label: `Completed (${counts.completed})` },
                  { id: 'Cancelled', label: `Cancelled (${counts.cancelled})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    statusFilter === tab.id ? 'tile-vice-active' : 'tile-vice'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setStatusFilter('all');
                  setStationFilter('all');
                  setDateFilter('');
                }}
                className="btn-vice-ghost inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-pink-300"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12 border-t border-white/8 pt-3">
            <div className="md:col-span-6 relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9381a8]"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search bookings"
                placeholder="Search Booking ID, customer name, mobile, or game..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="input-vice w-full rounded-md py-2 pl-9 pr-3 text-sm"
              />
            </div>

            <div className="md:col-span-3">
              <select
                aria-label="Filter by screen"
                value={stationFilter}
                onChange={(e) => setStationFilter(e.target.value as 'all' | StationId)}
                className="input-vice w-full rounded-md px-3 py-2 text-sm"
              >
                <option value="all">All Screens</option>
                {store.stations.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 relative">
              <Calendar
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pink-400"
                aria-hidden="true"
              />
              <input
                type="date"
                aria-label="Filter by booking date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="input-vice w-full rounded-md py-2 pl-9 pr-3 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Desktop Table */}
        <div className="no-print hidden md:block admin-surface rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-[#0d0618] text-[11px] font-semibold text-[#9d8cb5]">
                  <th className="px-4 py-3">Booking ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Booked Sessions</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#cbbcd9]">
                      No bookings match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((booking) => {
                    const statusColor =
                      booking.status === 'Confirmed'
                        ? 'admin-status-confirmed'
                        : booking.status === 'Completed'
                        ? 'admin-status-completed'
                        : 'admin-status-cancelled';

                    return (
                      <tr key={booking.id} className="hover:bg-white/[0.025]">
                        <td className="px-4 py-3.5 font-mono-tabular font-bold text-pink-300 whitespace-nowrap">
                          {booking.id}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <p className="font-semibold text-white">{booking.customer.name}</p>
                          <p className="font-mono-tabular text-[11px] text-[#9d8cb5]">
                            {booking.customer.mobile}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 space-y-1">
                          {booking.sessions.map((s) => (
                            <div key={s.id} className="text-xs text-[#e2d6f0]">
                              <span className="font-semibold text-white">{s.gameName}</span> ·{' '}
                              {s.stationName} · {formatReadableDate(s.date)}{' '}
                              <span className="whitespace-nowrap font-mono-tabular text-pink-200">
                                ({formatTimeRange12Hour(s.startTime, s.endTime)})
                              </span>
                            </div>
                          ))}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className={`font-semibold ${statusColor}`}>{booking.status}</span>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono-tabular font-bold text-white whitespace-nowrap">
                          {formatCurrency(booking.total, store.settings.currencySymbol)}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedBooking(booking)}
                              className="btn-vice-secondary inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Receipt</span>
                            </button>
                            {booking.status === 'Confirmed' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleCompleteBooking(booking)}
                                  className="btn-vice-success inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Complete</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCancelTarget(booking)}
                                  className="btn-vice-danger inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium"
                                >
                                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Cancel</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Booking Cards */}
        <div className="no-print md:hidden space-y-3">
          {filteredBookings.length === 0 ? (
            <div className="admin-surface rounded-xl p-8 text-center text-sm text-[#cbbcd9]">
              No bookings match the selected filters.
            </div>
          ) : (
            filteredBookings.map((booking) => (
              <div key={booking.id} className="admin-surface rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-mono-tabular text-xs font-bold text-pink-300">
                      {booking.id}
                    </p>
                    <p className="text-sm font-bold text-white">{booking.customer.name}</p>
                    <p className="font-mono-tabular text-xs text-[#9d8cb5]">
                      {booking.customer.mobile}
                    </p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-xs font-bold ${
                        booking.status === 'Confirmed'
                          ? 'admin-status-confirmed'
                          : booking.status === 'Completed'
                          ? 'admin-status-completed'
                          : 'admin-status-cancelled'
                      }`}
                    >
                      {booking.status}
                    </p>
                    <p className="font-mono-tabular text-base font-bold text-white mt-0.5">
                      {formatCurrency(booking.total, store.settings.currencySymbol)}
                    </p>
                  </div>
                </div>

                <div className="border-t border-white/10 pt-2.5 space-y-1">
                  {booking.sessions.map((s) => (
                    <p key={s.id} className="text-xs text-[#e2d6f0]">
                      <strong className="text-white">{s.gameName}</strong> · {s.stationName} ·{' '}
                      {formatReadableDate(s.date)}{' '}
                      <span className="whitespace-nowrap">
                        ({formatTimeRange12Hour(s.startTime, s.endTime)})
                      </span>
                    </p>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={() => setSelectedBooking(booking)}
                    className="btn-vice-secondary inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Receipt</span>
                  </button>
                  {booking.status === 'Confirmed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCompleteBooking(booking)}
                        className="btn-vice-success inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Complete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelTarget(booking)}
                        className="btn-vice-danger inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Cancel Booking Confirmation Dialog */}
        <ConfirmDialog
          open={Boolean(cancelTarget)}
          title="Cancel Customer Booking?"
          description={
            cancelTarget
              ? `Cancel booking ${cancelTarget.id} for ${cancelTarget.customer.name}?`
              : ''
          }
          detail="All reserved time slots will immediately become available again on the Customer Website."
          confirmLabel="Yes, Cancel Booking"
          cancelLabel="Keep Booking"
          tone="danger"
          onConfirm={handleConfirmCancel}
          onCancel={() => setCancelTarget(null)}
        />

        {/* Booking Receipt Modal */}
        {selectedBooking && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label={`Receipt for ${selectedBooking.id}`}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSelectedBooking(null);
            }}
          >
            <div className="w-full max-w-2xl space-y-4">
              <div className="no-print flex items-center justify-between rounded-xl border border-pink-500/35 bg-[#150a26] px-4 py-3">
                <span className="font-display text-base font-bold uppercase text-white">
                  Booking Receipt — {selectedBooking.id}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="btn-vice-primary inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-bold"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print Receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedBooking(null)}
                    aria-label="Close receipt modal"
                    className="btn-vice-ghost rounded-md p-1.5"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <ReceiptSheet booking={selectedBooking} settings={store.settings} />
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
};
