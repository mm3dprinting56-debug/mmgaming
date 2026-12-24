import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  Gamepad2,
  Image as ImageIcon,
  IndianRupee,
  Plus,
  Printer,
  Search,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useAppContext } from '../../context/StoreContext';
import { StationIcon } from '../../components/common/StationIcon';
import { PosterVisual } from '../../components/common/PosterVisual';
import { ReceiptSheet } from '../../components/booking/ReceiptSheet';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { StatusBanner, StatusNotice } from '../../components/admin/StatusBanner';
import { Booking, StationId } from '../../types/models';
import { getComputedSlotsForStation } from '../../services/bookingEngine';
import { calculateDailyReport } from '../../utils/reportCalculator';
import { formatTimeRange12Hour, getTodayDateString } from '../../utils/dateTime';
import { formatCurrency, getGamePricePerHour } from '../../utils/priceCalculator';

export const AdminDashboardPage: React.FC = () => {
  const { store, navigate, runAdminAction } = useAppContext();
  const today = useMemo(() => getTodayDateString(), []);

  const [slotStation, setSlotStation] = useState<StationId>('ps5');
  const [gameStationTab, setGameStationTab] = useState<'all' | StationId>('all');
  const [bookingSearch, setBookingSearch] = useState('');
  const [receiptBooking, setReceiptBooking] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [notice, setNotice] = useState<StatusNotice | null>(null);

  const showNotice = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  const todayReport = useMemo(() => calculateDailyReport(store, today), [store, today]);

  const stationSlots = useMemo(
    () => getComputedSlotsForStation(store, slotStation, today),
    [store, slotStation, today]
  );

  const availableSlotCountToday = useMemo(() => {
    return store.stations.reduce((sum, st) => {
      const slots = getComputedSlotsForStation(store, st.id, today);
      return sum + slots.filter((s) => s.status === 'available').length;
    }, 0);
  }, [store, today]);

  const enabledGamesCount = store.games.filter((g) => g.enabled).length;

  const recentBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    const list = q
      ? store.bookings.filter(
          (b) =>
            b.id.toLowerCase().includes(q) ||
            b.customer.name.toLowerCase().includes(q) ||
            b.customer.mobile.toLowerCase().includes(q) ||
            b.sessions.some((s) => s.gameName.toLowerCase().includes(q))
        )
      : store.bookings;
    return list.slice(0, 6);
  }, [store.bookings, bookingSearch]);

  const filteredQuickGames = useMemo(() => {
    return store.games.filter((g) => gameStationTab === 'all' || g.stationId === gameStationTab);
  }, [store.games, gameStationTab]);

  const previewSlots = useMemo(() => {
    const startIdx = stationSlots.findIndex((s) => s.startTime >= '10:00');
    return stationSlots.slice(startIdx >= 0 ? startIdx : 0, (startIdx >= 0 ? startIdx : 0) + 12);
  }, [stationSlots]);

  const uniqueCustomerCount = useMemo(() => {
    return new Set(store.bookings.map((b) => b.customer.mobile.trim())).size;
  }, [store.bookings]);

  const handleCompleteBooking = async (booking: Booking) => {
    try {
      await runAdminAction('updateAdminBookingStatus', {
        bookingId: booking.id,
        status: 'Completed',
      });
      showNotice(`Marked ${booking.id} (${booking.customer.name}) as Completed.`);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not complete the booking.', 'error');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    try {
      await runAdminAction('updateAdminBookingStatus', {
        bookingId: cancelTarget.id,
        status: 'Cancelled',
      });
      showNotice(`Cancelled ${cancelTarget.id} and reopened its reserved time slots.`);
      setCancelTarget(null);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not cancel the booking.', 'error');
    }
  };

  return (
    <AdminLayout
      title="Dashboard Overview"
      subtitle={`Live daily operations for ${today} across all 4 gaming screens`}
      headerAction={
        <button
          type="button"
          onClick={() => navigate('/admin/games')}
          className="btn-vice-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Game / Poster</span>
        </button>
      }
    >
      <div className="space-y-6">
        <StatusBanner notice={notice} onDismiss={() => setNotice(null)} />

        {/* Quick Actions Strip for Frequent Tasks */}
        <section
          aria-label="Quick actions"
          className="admin-surface rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <span className="text-xs font-semibold text-[#cbbcd9]">Quick Tasks:</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/admin/bookings?create=1')}
              className="btn-vice-primary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Book Slot</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/games')}
              className="btn-vice-accent inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Manage Posters</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/slots')}
              className="btn-vice-secondary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              <CalendarClock className="h-3.5 w-3.5 text-pink-300" aria-hidden="true" />
              <span>Manage Time Slots</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/customers')}
              className="btn-vice-secondary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              <Users className="h-3.5 w-3.5 text-pink-300" aria-hidden="true" />
              <span>Customers ({uniqueCustomerCount})</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/printing')}
              className="btn-vice-secondary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5 text-pink-300" aria-hidden="true" />
              <span>Print Receipt</span>
            </button>
          </div>
        </section>

        {/* Top 4 KPI Metric Cards */}
        <section aria-label="Key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <button
            type="button"
            onClick={() => navigate('/admin/bookings')}
            className="admin-surface rounded-xl p-5 text-left transition-colors hover:border-pink-500/45 flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs font-medium text-[#cbbcd9]">Today&apos;s Bookings</p>
              <p className="mt-1.5 font-mono-tabular text-3xl font-bold text-white">
                {todayReport.totalBookings}
              </p>
              <p className="mt-1 text-xs text-emerald-300">
                {todayReport.confirmedBookings} confirmed · {todayReport.completedBookings} completed
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-pink-500/15 text-pink-400 shrink-0">
              <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/reports')}
            className="admin-surface rounded-xl p-5 text-left transition-colors hover:border-pink-500/45 flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs font-medium text-[#cbbcd9]">Today&apos;s Revenue</p>
              <p className="mt-1.5 font-mono-tabular text-3xl font-bold text-white">
                {formatCurrency(todayReport.totalRevenue, store.settings.currencySymbol)}
              </p>
              <p className="mt-1 text-xs text-[#a996be]">
                {formatCurrency(todayReport.cancelledValue, store.settings.currencySymbol)} cancelled excluded
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-orange-500/15 text-orange-300 shrink-0">
              <IndianRupee className="h-5 w-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/slots')}
            className="admin-surface rounded-xl p-5 text-left transition-colors hover:border-pink-500/45 flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs font-medium text-[#cbbcd9]">Open Slots Today</p>
              <p className="mt-1.5 font-mono-tabular text-3xl font-bold text-white">
                {availableSlotCountToday}
              </p>
              <p className="mt-1 text-xs text-[#a996be]">Available across 4 screens</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-purple-500/15 text-purple-300 shrink-0">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/games')}
            className="admin-surface rounded-xl p-5 text-left transition-colors hover:border-pink-500/45 flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs font-medium text-[#cbbcd9]">Live Games</p>
              <p className="mt-1.5 font-mono-tabular text-3xl font-bold text-white">
                {enabledGamesCount}{' '}
                <span className="text-base font-normal text-[#9d8cb5]">/ {store.games.length}</span>
              </p>
              <p className="mt-1 text-xs text-emerald-300">Visible on customer site</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300 shrink-0">
              <Gamepad2 className="h-5 w-5" aria-hidden="true" />
            </div>
          </button>
        </section>

        {/* Main Workspace: Recent Bookings (8 cols) + Screens & Revenue (4 cols) */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Recent Bookings with Inline Search & Direct Actions */}
          <section className="xl:col-span-8 admin-surface rounded-xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
                  Recent Bookings
                </h2>
                <p className="text-xs text-[#a996be]">
                  Check in players, view receipts, or cancel no-shows directly
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin/bookings')}
                className="btn-vice-ghost inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-pink-300 whitespace-nowrap"
              >
                <span>All Bookings</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9381a8]"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search recent bookings"
                placeholder="Quick search by Booking ID, customer name, or mobile..."
                value={bookingSearch}
                onChange={(e) => setBookingSearch(e.target.value)}
                className="input-vice w-full rounded-md py-2 pl-9 pr-3 text-xs sm:text-sm"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] font-semibold text-[#9d8cb5]">
                    <th className="py-2.5 pr-2.5">Booking ID</th>
                    <th className="py-2.5 pr-2.5">Customer</th>
                    <th className="py-2.5 pr-2.5">Session</th>
                    <th className="py-2.5 pr-2.5">Status</th>
                    <th className="py-2.5 pr-2.5 text-right">Total</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {recentBookings.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#cbbcd9]">
                        No bookings match &ldquo;{bookingSearch}&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    recentBookings.map((booking) => {
                      const first = booking.sessions[0];
                      const statusColor =
                        booking.status === 'Confirmed'
                          ? 'admin-status-confirmed'
                          : booking.status === 'Completed'
                          ? 'admin-status-completed'
                          : 'admin-status-cancelled';

                      return (
                        <tr key={booking.id} className="hover:bg-white/[0.025]">
                          <td className="py-3 pr-2.5 font-mono-tabular font-semibold text-pink-300 whitespace-nowrap">
                            {booking.id}
                          </td>
                          <td className="py-3 pr-2.5 whitespace-nowrap">
                            <p className="font-semibold text-white">{booking.customer.name}</p>
                            <p className="font-mono-tabular text-[11px] text-[#9d8cb5]">
                              {booking.customer.mobile}
                            </p>
                          </td>
                          <td className="py-3 pr-2.5 text-[#e2d6f0] max-w-[165px]">
                            <p className="truncate font-medium text-white">
                              {first ? first.gameName : '—'}
                              {booking.sessions.length > 1 && (
                                <span className="ml-1 text-pink-300">
                                  +{booking.sessions.length - 1}
                                </span>
                              )}
                            </p>
                            {first && (
                              <p className="font-mono-tabular text-[11px] text-[#9d8cb5] truncate">
                                {formatTimeRange12Hour(first.startTime, first.endTime)}
                              </p>
                            )}
                          </td>
                          <td className="py-3 pr-2.5 whitespace-nowrap">
                            <span className={`font-semibold ${statusColor}`}>{booking.status}</span>
                          </td>
                          <td className="py-3 pr-2.5 text-right font-mono-tabular font-bold text-white whitespace-nowrap">
                            {formatCurrency(booking.total, store.settings.currencySymbol)}
                          </td>
                          <td className="py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setReceiptBooking(booking)}
                                aria-label={`View receipt for ${booking.id}`}
                                className="btn-vice-secondary inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium"
                              >
                                <Eye className="h-3 w-3" aria-hidden="true" />
                                <span>Receipt</span>
                              </button>
                              {booking.status === 'Confirmed' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleCompleteBooking(booking)}
                                    aria-label={`Mark ${booking.id} complete`}
                                    title="Mark Completed"
                                    className="btn-vice-success inline-flex items-center rounded px-1.5 py-1 text-[11px] font-medium"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCancelTarget(booking)}
                                    aria-label={`Cancel booking ${booking.id}`}
                                    title="Cancel Booking"
                                    className="btn-vice-danger inline-flex items-center rounded px-1.5 py-1 text-[11px] font-medium"
                                  >
                                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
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
          </section>

          {/* Screens Overview & Today's Revenue */}
          <section className="xl:col-span-4 admin-surface rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
                    Screens &amp; Revenue Today
                  </h2>
                  <p className="text-xs text-[#a996be]">
                    Per-screen earnings and live game availability
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/admin/reports')}
                  className="btn-vice-ghost inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-pink-300 whitespace-nowrap"
                >
                  <span>Full Report</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-4">
                {todayReport.revenueByStation.map((row) => {
                  const maxRev = Math.max(
                    1,
                    ...todayReport.revenueByStation.map((r) => r.revenue)
                  );
                  const widthPct = Math.round((row.revenue / maxRev) * 100);
                  const activeGames = store.games.filter(
                    (g) => g.stationId === row.stationId && g.enabled
                  ).length;

                  return (
                    <div key={row.stationId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="inline-flex items-center gap-2 font-semibold text-white">
                            <StationIcon stationId={row.stationId} className="h-4 w-4 shrink-0" />
                            <span className="truncate">{row.stationName}</span>
                          </span>
                          <span className="block text-[11px] text-[#9d8cb5] pl-6">
                            {activeGames} live game{activeGames === 1 ? '' : 's'} ·{' '}
                            {row.sessionCount} session{row.sessionCount === 1 ? '' : 's'} today
                          </span>
                        </div>
                        <span className="font-mono-tabular text-sm font-bold text-pink-300 shrink-0">
                          {formatCurrency(row.revenue, store.settings.currencySymbol)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#ff7a59] to-[#e1267f]"
                          style={{ width: `${Math.max(widthPct, row.revenue > 0 ? 6 : 0)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-3.5 text-xs text-[#cbbcd9]">
              <span>Total Sessions Played / Booked Today</span>
              <span className="font-mono-tabular text-sm font-bold text-white">
                {todayReport.totalSessions}
              </span>
            </div>
          </section>
        </div>

        {/* Bottom Row: Quick Game Visibility Controls + Interactive Slot Schedule */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Quick Game Visibility */}
          <section className="xl:col-span-6 admin-surface rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
                  Game Availability
                </h2>
                <p className="text-xs text-[#a996be]">
                  Toggle games on or off — updates Customer Website instantly
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin/games')}
                className="btn-vice-ghost inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-pink-300 whitespace-nowrap"
              >
                <span>Edit &amp; Posters</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setGameStationTab('all')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                  gameStationTab === 'all' ? 'tile-vice-active' : 'tile-vice'
                }`}
              >
                All ({store.games.length})
              </button>
              {store.stations.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setGameStationTab(st.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                    gameStationTab === st.id ? 'tile-vice-active' : 'tile-vice'
                  }`}
                >
                  <StationIcon stationId={st.id} className="h-3.5 w-3.5" />
                  <span>{st.shortName}</span>
                </button>
              ))}
            </div>

            <div className="divide-y divide-white/8 max-h-[290px] overflow-y-auto pr-1">
              {filteredQuickGames.map((game) => {
                const poster = store.posters
                  .filter((p) => p.gameId === game.id)
                  .sort((a, b) => a.order - b.order)[0];
                const station = store.stations.find((s) => s.id === game.stationId);
                return (
                  <div
                    key={game.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-11 w-16 shrink-0 overflow-hidden rounded border border-white/15">
                        <PosterVisual
                          imagePath={poster?.imagePath || ''}
                          title={game.name}
                          alt={game.name}
                          compact
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{game.name}</p>
                        <p className="text-xs text-[#a996be] font-mono-tabular">
                          {station?.shortName} ·{' '}
                          {formatCurrency(getGamePricePerHour(game), store.settings.currencySymbol)} / 1 hr
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          game.enabled ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {game.enabled ? 'Live' : 'Hidden'}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={game.enabled}
                        aria-label={`Toggle ${game.name}`}
                        onClick={() => {
                          void runAdminAction('toggleGameEnabled', { gameId: game.id })
                            .then(() => showNotice(
                              `${game.name} is now ${!game.enabled ? 'Live' : 'Hidden'} on the Customer Website.`
                            ))
                            .catch((error: unknown) =>
                              showNotice(error instanceof Error ? error.message : 'Could not update the game.', 'error')
                            );
                        }}
                        className={`relative inline-flex h-5 w-10 items-center rounded-full border transition-colors ${
                          game.enabled
                            ? 'border-emerald-400/70 bg-emerald-600'
                            : 'border-white/20 bg-white/10'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                            game.enabled ? 'translate-x-5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Interactive Live Slot Schedule */}
          <section className="xl:col-span-6 admin-surface rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
                  Today&apos;s Time Slots
                </h2>
                <p className="text-xs text-[#a996be]">
                  Click any open or disabled slot to toggle availability immediately
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/admin/slots')}
                className="btn-vice-ghost inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-pink-300 whitespace-nowrap"
              >
                <span>Full Schedule</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {store.stations.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSlotStation(st.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                    slotStation === st.id ? 'tile-vice-active' : 'tile-vice'
                  }`}
                >
                  <StationIcon stationId={st.id} className="h-3.5 w-3.5" />
                  <span>{st.shortName}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {previewSlots.map((slot) => {
                const isBooked = slot.status === 'booked';
                const isDisabled = slot.status === 'disabled';

                return (
                  <button
                    key={slot.startTime}
                    type="button"
                    disabled={isBooked}
                    onClick={() => {
                      if (isBooked) return;
                      void runAdminAction('setSlotDisabled', {
                        stationId: slotStation,
                        date: today,
                        startTime: slot.startTime,
                        disabled: !isDisabled,
                      })
                        .then(() => showNotice(
                          `${formatTimeRange12Hour(slot.startTime, slot.endTime)} ${
                            isDisabled ? 're-enabled' : 'disabled'
                          } on ${store.stations.find((s) => s.id === slotStation)?.shortName}.`
                        ))
                        .catch((error: unknown) =>
                          showNotice(error instanceof Error ? error.message : 'Could not update this time slot.', 'error')
                        );
                    }}
                    className={`rounded-lg border px-2.5 py-2.5 text-left text-xs transition-colors ${
                      isBooked
                        ? 'border-rose-500/40 bg-rose-950/35 text-rose-200 cursor-default'
                        : isDisabled
                        ? 'border-white/12 bg-white/[0.04] text-white/55 hover:border-emerald-400/50 hover:text-white'
                        : 'border-emerald-500/30 bg-emerald-950/20 text-emerald-100 hover:border-amber-400/50'
                    }`}
                  >
                    <span className="block whitespace-nowrap font-mono-tabular text-[11px] font-bold">
                      {formatTimeRange12Hour(slot.startTime, slot.endTime)}
                    </span>
                    <span className="block text-[11px] mt-0.5 truncate opacity-90">
                      {isBooked ? slot.gameName || 'Booked' : isDisabled ? 'Disabled' : 'Available'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Cancel Booking Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Booking?"
        description={
          cancelTarget
            ? `Are you sure you want to cancel booking ${cancelTarget.id} for ${cancelTarget.customer.name}?`
            : ''
        }
        detail="All time slots reserved by this booking will immediately reopen for customers on the website."
        confirmLabel="Yes, Cancel Booking"
        cancelLabel="Keep Booking"
        tone="danger"
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      />

      {/* Receipt Preview Modal */}
      {receiptBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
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
