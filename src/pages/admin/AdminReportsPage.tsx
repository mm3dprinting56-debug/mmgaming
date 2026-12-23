import React, { useMemo, useState } from 'react';
import { Calendar, Download, Printer } from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useAppContext } from '../../context/StoreContext';
import { StationIcon } from '../../components/common/StationIcon';
import { calculateDailyReport } from '../../utils/reportCalculator';
import {
  formatReadableDate,
  formatTimeRange12Hour,
  getTodayDateString,
} from '../../utils/dateTime';
import { formatCurrency } from '../../utils/priceCalculator';

function getYesterdayDateString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const AdminReportsPage: React.FC = () => {
  const { store } = useAppContext();
  const today = useMemo(() => getTodayDateString(), []);
  const yesterday = useMemo(() => getYesterdayDateString(), []);
  const [date, setDate] = useState(today);

  const report = useMemo(() => calculateDailyReport(store, date), [store, date]);

  const dayBookings = useMemo(() => {
    return store.bookings.filter((b) => b.sessions.some((s) => s.date === date));
  }, [store.bookings, date]);

  const maxStationRev = Math.max(1, ...report.revenueByStation.map((r) => r.revenue));

  const handleExportCsv = () => {
    const header = ['Booking ID', 'Customer', 'Mobile', 'Status', 'Sessions', 'Total'];
    const rows = dayBookings.map((b) => [
      b.id,
      b.customer.name,
      b.customer.mobile,
      b.status,
      b.sessions
        .filter((s) => s.date === date)
        .map((s) => `${s.gameName} (${s.stationName} ${formatTimeRange12Hour(s.startTime, s.endTime)})`)
        .join('; '),
      String(b.total),
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `daily-report-${date}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminLayout
      title="Daily Reports"
      subtitle="Clear daily revenue and booking summary by screen and game (cancelled bookings excluded)"
      headerAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-vice-secondary inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-vice-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print Summary</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Date Selector Toolbar */}
        <div className="no-print admin-surface flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="report-date" className="text-xs font-semibold text-[#cbbcd9]">
              Report Date:
            </label>
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pink-400" />
              <input
                id="report-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value || today)}
                className="input-vice rounded-md py-2 pl-9 pr-3 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => setDate(today)}
              className={`rounded-md px-3 py-2 text-xs font-semibold ${
                date === today ? 'tile-vice-active' : 'tile-vice'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDate(yesterday)}
              className={`rounded-md px-3 py-2 text-xs font-semibold ${
                date === yesterday ? 'tile-vice-active' : 'tile-vice'
              }`}
            >
              Yesterday
            </button>
          </div>

          <span className="text-xs text-[#a996be]">
            Showing financial data for <strong className="text-white">{formatReadableDate(date)}</strong>
          </span>
        </div>

        {/* Summary KPI Strip */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="admin-surface rounded-xl p-4">
            <p className="text-xs text-[#cbbcd9]">Net Daily Revenue</p>
            <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-emerald-300">
              {formatCurrency(report.totalRevenue, store.settings.currencySymbol)}
            </p>
            <p className="mt-1 text-[11px] text-[#9d8cb5]">Confirmed &amp; completed only</p>
          </div>

          <div className="admin-surface rounded-xl p-4">
            <p className="text-xs text-[#cbbcd9]">Active Bookings</p>
            <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-white">
              {report.confirmedBookings + report.completedBookings}
              <span className="ml-1 text-sm font-normal text-[#9d8cb5]">
                / {report.totalBookings} total
              </span>
            </p>
            <p className="mt-1 text-[11px] text-[#9d8cb5]">
              {report.confirmedBookings} confirmed · {report.completedBookings} completed
            </p>
          </div>

          <div className="admin-surface rounded-xl p-4">
            <p className="text-xs text-[#cbbcd9]">Sessions Played / Booked</p>
            <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-white">
              {report.totalSessions}
            </p>
            <p className="mt-1 text-[11px] text-[#9d8cb5]">Across all 4 screens</p>
          </div>

          <div className="admin-surface rounded-xl p-4">
            <p className="text-xs text-[#cbbcd9]">Cancelled Value</p>
            <p className="mt-1.5 font-mono-tabular text-2xl sm:text-3xl font-bold text-rose-300">
              {formatCurrency(report.cancelledValue, store.settings.currencySymbol)}
            </p>
            <p className="mt-1 text-[11px] text-[#9d8cb5]">Excluded from net revenue</p>
          </div>
        </section>

        {/* Station & Game Revenue Breakdown */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="admin-surface rounded-xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              Revenue by Screen
            </h2>
            <div className="space-y-4">
              {report.revenueByStation.map((row) => {
                const widthPct = Math.round((row.revenue / maxStationRev) * 100);
                return (
                  <div key={row.stationId} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-semibold text-white">
                        <StationIcon stationId={row.stationId} className="h-4 w-4" />
                        {row.stationName}
                      </span>
                      <span className="font-mono-tabular">
                        <strong className="text-pink-300">
                          {formatCurrency(row.revenue, store.settings.currencySymbol)}
                        </strong>
                        <span className="ml-2 text-[#9d8cb5]">
                          ({row.sessionCount} session{row.sessionCount === 1 ? '' : 's'})
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#ff7a59] to-[#e1267f]"
                        style={{ width: `${Math.max(widthPct, row.revenue > 0 ? 5 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="admin-surface rounded-xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              Revenue by Game
            </h2>
            {report.revenueByGame.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#cbbcd9]">
                No completed or confirmed sessions recorded on {formatReadableDate(date)}.
              </p>
            ) : (
              <div className="divide-y divide-white/8">
                {report.revenueByGame.map((row) => (
                  <div
                    key={row.gameId}
                    className="flex items-center justify-between py-3 first:pt-0 last:pb-0 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">{row.gameName}</p>
                      <p className="text-[11px] text-[#9d8cb5]">{row.stationName}</p>
                    </div>
                    <div className="text-right font-mono-tabular">
                      <span className="font-bold text-white">
                        {formatCurrency(row.revenue, store.settings.currencySymbol)}
                      </span>
                      <span className="block text-[11px] text-[#9d8cb5]">
                        {row.sessionCount} session{row.sessionCount === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Day's Bookings Audit Table */}
        <section className="admin-surface rounded-xl overflow-hidden">
          <div className="border-b border-white/10 px-5 py-4">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              Bookings on {formatReadableDate(date)} ({dayBookings.length})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-[#0d0618] text-[11px] font-semibold text-[#9d8cb5]">
                  <th className="px-4 py-3">Booking ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Sessions</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {dayBookings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#cbbcd9]">
                      No bookings recorded for this date.
                    </td>
                  </tr>
                ) : (
                  dayBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-white/[0.025]">
                      <td className="px-4 py-3 font-mono-tabular font-semibold text-pink-300 whitespace-nowrap">
                        {b.id}
                      </td>
                      <td className="px-4 py-3 text-white whitespace-nowrap">
                        {b.customer.name}
                        <span className="block font-mono-tabular text-[11px] text-[#9d8cb5]">
                          {b.customer.mobile}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#e2d6f0]">
                        {b.sessions
                          .filter((s) => s.date === date)
                          .map((s) => (
                            <div key={s.id}>
                              <strong className="text-white">{s.gameName}</strong> ({s.stationName}) ·{' '}
                              <span className="whitespace-nowrap font-mono-tabular text-pink-200">
                                {formatTimeRange12Hour(s.startTime, s.endTime)}
                              </span>
                            </div>
                          ))}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            b.status === 'Confirmed'
                              ? 'admin-status-confirmed'
                              : b.status === 'Completed'
                              ? 'admin-status-completed'
                              : 'admin-status-cancelled'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-bold text-white whitespace-nowrap">
                        {formatCurrency(b.total, store.settings.currencySymbol)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
};
