import React, { useMemo, useState } from 'react';
import { Eye, Phone, Printer, Search, Users, X } from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useAppContext } from '../../context/StoreContext';
import { ReceiptSheet } from '../../components/booking/ReceiptSheet';
import { Booking } from '../../types/models';
import { formatReadableDate, formatTimeRange12Hour } from '../../utils/dateTime';
import { formatCurrency } from '../../utils/priceCalculator';

interface CustomerProfile {
  mobile: string;
  name: string;
  totalBookings: number;
  activeOrCompletedBookings: number;
  totalSessions: number;
  totalSpent: number;
  favoriteStation: string;
  lastVisitDate: string;
  bookings: Booking[];
}

export const AdminCustomersPage: React.FC = () => {
  const { store } = useAppContext();
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'spend' | 'bookings' | 'name'>('recent');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerProfile | null>(null);
  const [receiptBooking, setReceiptBooking] = useState<Booking | null>(null);

  const customers = useMemo<CustomerProfile[]>(() => {
    const map = new Map<string, CustomerProfile>();

    for (const booking of store.bookings) {
      const mobileKey = booking.customer.mobile.trim() || booking.customer.name.trim();
      const existing = map.get(mobileKey);
      const isActiveSpend = booking.status !== 'Cancelled';
      const firstDate = booking.sessions[0]?.date || booking.createdAt.slice(0, 10);

      if (!existing) {
        map.set(mobileKey, {
          mobile: booking.customer.mobile,
          name: booking.customer.name,
          totalBookings: 1,
          activeOrCompletedBookings: isActiveSpend ? 1 : 0,
          totalSessions: booking.sessions.length,
          totalSpent: isActiveSpend ? booking.total : 0,
          favoriteStation: booking.sessions[0]?.stationName || '—',
          lastVisitDate: firstDate,
          bookings: [booking],
        });
      } else {
        existing.totalBookings += 1;
        if (isActiveSpend) {
          existing.activeOrCompletedBookings += 1;
          existing.totalSpent += booking.total;
        }
        existing.totalSessions += booking.sessions.length;
        if (firstDate > existing.lastVisitDate) {
          existing.lastVisitDate = firstDate;
        }
        existing.bookings.push(booking);
      }
    }

    // Compute favorite station per customer
    const profiles = Array.from(map.values()).map((profile) => {
      const stationCounts = new Map<string, number>();
      for (const b of profile.bookings) {
        for (const s of b.sessions) {
          stationCounts.set(s.stationName, (stationCounts.get(s.stationName) || 0) + 1);
        }
      }
      let topStation = profile.favoriteStation;
      let maxCount = 0;
      stationCounts.forEach((count, name) => {
        if (count > maxCount) {
          maxCount = count;
          topStation = name;
        }
      });
      return { ...profile, favoriteStation: topStation };
    });

    return profiles;
  }, [store.bookings]);

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? customers.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.mobile.toLowerCase().includes(q) ||
            c.favoriteStation.toLowerCase().includes(q)
        )
      : customers;

    return [...list].sort((a, b) => {
      if (sortBy === 'spend') return b.totalSpent - a.totalSpent;
      if (sortBy === 'bookings') return b.totalBookings - a.totalBookings;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return b.lastVisitDate.localeCompare(a.lastVisitDate);
    });
  }, [customers, query, sortBy]);

  const totalSpendAll = useMemo(
    () => customers.reduce((sum, c) => sum + c.totalSpent, 0),
    [customers]
  );
  const repeatCustomers = useMemo(
    () => customers.filter((c) => c.totalBookings > 1).length,
    [customers]
  );

  return (
    <AdminLayout
      title="Customers"
      subtitle="View player contact details, booking history, favorite screens, and total spend"
    >
      <div className="space-y-6">
        {/* Customer Summary Strip */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="admin-surface rounded-xl p-4">
            <p className="text-xs text-[#cbbcd9]">Total Customers</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-white">
              {customers.length}
            </p>
          </div>
          <div className="admin-surface rounded-xl p-4">
            <p className="text-xs text-[#cbbcd9]">Repeat Players</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-pink-300">
              {repeatCustomers}
            </p>
          </div>
          <div className="admin-surface rounded-xl p-4">
            <p className="text-xs text-[#cbbcd9]">Total Bookings</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-white">
              {store.bookings.length}
            </p>
          </div>
          <div className="admin-surface rounded-xl p-4">
            <p className="text-xs text-[#cbbcd9]">Total Customer Spend</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">
              {formatCurrency(totalSpendAll, store.settings.currencySymbol)}
            </p>
          </div>
        </section>

        {/* Search & Sort Toolbar */}
        <div className="admin-surface rounded-xl p-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-8 relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9381a8]"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Search customers"
              placeholder="Search customer by name, mobile number, or favorite screen..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="input-vice w-full rounded-md py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <div className="md:col-span-4">
            <select
              aria-label="Sort customers"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'spend' | 'bookings' | 'name')}
              className="input-vice w-full rounded-md px-3 py-2 text-sm"
            >
              <option value="recent">Sort: Most Recent Visit</option>
              <option value="spend">Sort: Highest Spend</option>
              <option value="bookings">Sort: Most Bookings</option>
              <option value="name">Sort: Name (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Customers Table (Desktop) */}
        <div className="admin-surface rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-white/10 bg-[#0d0618] text-[11px] font-semibold text-[#9d8cb5]">
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Mobile Number</th>
                  <th className="px-4 py-3">Favorite Screen</th>
                  <th className="px-4 py-3 text-right">Bookings</th>
                  <th className="px-4 py-3 text-right">Total Spend</th>
                  <th className="px-4 py-3">Last Visit</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-[#cbbcd9]">
                      <Users className="mx-auto mb-2 h-6 w-6 text-[#9d8cb5]" aria-hidden="true" />
                      No customers found matching your search.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((customer) => (
                    <tr key={customer.mobile} className="hover:bg-white/[0.025]">
                      <td className="px-4 py-3.5 font-semibold text-white whitespace-nowrap">
                        {customer.name}
                      </td>
                      <td className="px-4 py-3.5 font-mono-tabular text-[#d9cce8] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-[#9d8cb5]" aria-hidden="true" />
                          {customer.mobile}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-[#d9cce8] whitespace-nowrap">
                        {customer.favoriteStation}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono-tabular text-white whitespace-nowrap">
                        {customer.totalBookings}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono-tabular font-bold text-pink-300 whitespace-nowrap">
                        {formatCurrency(customer.totalSpent, store.settings.currencySymbol)}
                      </td>
                      <td className="px-4 py-3.5 text-[#cbbcd9] whitespace-nowrap">
                        {formatReadableDate(customer.lastVisitDate)}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomer(customer)}
                          className="btn-vice-secondary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View History</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Customer Detail History Modal */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-detail-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedCustomer(null);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-pink-500/35 bg-[#150a26] p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <h2
                  id="customer-detail-title"
                  className="font-display text-xl font-bold uppercase tracking-wide text-white"
                >
                  {selectedCustomer.name}
                </h2>
                <p className="mt-1 text-xs text-[#cbbcd9] font-mono-tabular">
                  {selectedCustomer.mobile} · {selectedCustomer.totalBookings} booking
                  {selectedCustomer.totalBookings === 1 ? '' : 's'} · Total spent:{' '}
                  {formatCurrency(selectedCustomer.totalSpent, store.settings.currencySymbol)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Close customer details"
                className="btn-vice-ghost rounded-md p-1.5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9d8cb5]">
                Booking History
              </h3>
              {selectedCustomer.bookings.map((booking) => (
                <div
                  key={booking.id}
                  className="rounded-lg border border-white/10 bg-[#0d0618] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-tabular font-bold text-pink-300">{booking.id}</span>
                      <span className="text-[#9d8cb5]">·</span>
                      <span
                        className={`font-semibold ${
                          booking.status === 'Confirmed'
                            ? 'admin-status-confirmed'
                            : booking.status === 'Completed'
                            ? 'admin-status-completed'
                            : 'admin-status-cancelled'
                        }`}
                      >
                        {booking.status}
                      </span>
                    </div>
                    {booking.sessions.map((s) => (
                      <p key={s.id} className="text-xs text-[#e2d6f0]">
                        <strong className="text-white">{s.gameName}</strong> ({s.stationName}) ·{' '}
                        {formatReadableDate(s.date)} ·{' '}
                        <span className="whitespace-nowrap font-mono-tabular text-pink-200">
                          {formatTimeRange12Hour(s.startTime, s.endTime)}
                        </span>
                      </p>
                    ))}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono-tabular text-sm font-bold text-white">
                      {formatCurrency(booking.total, store.settings.currencySymbol)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReceiptBooking(booking)}
                      className="btn-vice-secondary inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Receipt</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="btn-vice-secondary rounded-md px-4 py-2 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Preview Modal */}
      {receiptBooking && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Receipt for ${receiptBooking.id}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setReceiptBooking(null);
          }}
        >
          <div className="w-full max-w-2xl space-y-4">
            <div className="no-print flex items-center justify-between rounded-xl border border-pink-500/35 bg-[#150a26] px-4 py-3">
              <span className="font-display text-base font-bold uppercase text-white">
                Booking Receipt — {receiptBooking.id}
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
                  onClick={() => setReceiptBooking(null)}
                  aria-label="Close receipt modal"
                  className="btn-vice-ghost rounded-md p-1.5"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <ReceiptSheet booking={receiptBooking} settings={store.settings} />
          </div>
        </div>
      )}
    </AdminLayout>
  );
};
