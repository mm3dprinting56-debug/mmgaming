import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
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
import { Booking, BookingStatus, GameCentreStore, StationId } from '../../types/models';
import {
  AdminBookingRequest,
  BookingCreationResult,
  createAdminBooking,
  getAdminBookings,
  getPublicData,
  PublicData,
  updateAdminBookingStatus,
} from '../../services/api';
import { getAdminSessionToken } from '../../services/storageService';
import { getComputedSlotsForStation } from '../../services/bookingEngine';
import { generateClientRequestId } from '../../utils/bookingId';
import { formatReadableDate, formatTimeRange12Hour, getCafeDateString } from '../../utils/dateTime';
import { formatCurrency } from '../../utils/priceCalculator';

export const AdminBookingsPage: React.FC = () => {
  const { store, search, refreshAdminData, runAdminActivity } = useAppContext();
  const token = getAdminSessionToken();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [createBookingOpen, setCreateBookingOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [stationFilter, setStationFilter] = useState<'all' | StationId>('all');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [notice, setNotice] = useState<StatusNotice | null>(null);

  const refreshBookings = useCallback(async () => {
    if (!token) {
      setBookings([]);
      setApiError('Admin API session is not available. Sign in with backend admin access to manage bookings.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setApiError(null);
    try {
      setBookings(await runAdminActivity(() => getAdminBookings(token)));
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Could not load admin bookings.');
    } finally {
      setIsLoading(false);
    }
  }, [runAdminActivity, token]);

  useEffect(() => {
    void refreshBookings();
  }, [refreshBookings]);

  useEffect(() => {
    if (new URLSearchParams(search).get('create') === '1') setCreateBookingOpen(true);
  }, [search]);

  const counts = useMemo(() => {
    let confirmed = 0;
    let completed = 0;
    let cancelled = 0;
    for (const b of bookings) {
      if (b.status === 'Confirmed') confirmed += 1;
      else if (b.status === 'Completed') completed += 1;
      else cancelled += 1;
    }
    return { all: bookings.length, confirmed, completed, cancelled };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bookings.filter((b) => {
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
  }, [bookings, query, statusFilter, stationFilter, dateFilter]);

  const hasActiveFilters =
    query.trim() !== '' || statusFilter !== 'all' || stationFilter !== 'all' || dateFilter !== '';

  const showNotice = (text: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  const handleCompleteBooking = async (booking: Booking) => {
    try {
      await runAdminActivity(async () => {
        const updated = await updateAdminBookingStatus(booking.id, 'Completed', token);
        setBookings((current) => current.map((item) => item.id === updated.id ? updated : item));
        showNotice(`Booking ${booking.id} marked as Completed.`);
        try {
          await refreshAdminData();
        } catch (error) {
          setApiError(error instanceof Error ? error.message : 'Booking changed, but admin data refresh failed.');
        }
      });
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not complete the booking.', 'error');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    try {
      await runAdminActivity(async () => {
        const updated = await updateAdminBookingStatus(cancelTarget.id, 'Cancelled', token);
        setBookings((current) => current.map((item) => item.id === updated.id ? updated : item));
        showNotice(`Booking ${cancelTarget.id} cancelled and all reserved time slots reopened.`);
        setCancelTarget(null);
        try {
          await refreshAdminData();
        } catch (error) {
          setApiError(error instanceof Error ? error.message : 'Booking changed, but admin data refresh failed.');
        }
      });
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not cancel the booking.', 'error');
    }
  };

  return (
    <AdminLayout
      title="Booking Management"
      subtitle="Search bookings, filter by screen or date, update status, and print customer receipts"
      headerAction={
        <button
          type="button"
          onClick={() => setCreateBookingOpen(true)}
          className="btn-vice-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold whitespace-nowrap"
        >
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          <span>Book Slot</span>
        </button>
      }
    >
      <div className="space-y-5">
        <StatusBanner notice={notice} onDismiss={() => setNotice(null)} className="no-print" />
        {apiError && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-400/30 bg-red-950/30 px-4 py-3 text-sm text-red-200" role="alert">
            <span>{apiError}</span>
            <button type="button" onClick={() => void refreshBookings()} disabled={isLoading} className="rounded-md border border-red-300/30 px-3 py-1.5 font-semibold hover:bg-red-400/10 disabled:opacity-50">
              Retry
            </button>
          </div>
        )}
        {createBookingOpen && (
          <AdminWalkInBookingForm
            token={token}
            localStore={store}
            runAdminActivity={runAdminActivity}
            onCancel={() => setCreateBookingOpen(false)}
            onCreated={(result) => {
              const booking = result.booking;
              setBookings((current) => [booking, ...current.filter((item) => item.id !== booking.id)]);
              setCreateBookingOpen(false);
              showNotice(
                `Walk-in booking ${booking.id} created.${
                  result.receiptEmailStatus === 'Failed'
                    ? ' The receipt email could not be sent.'
                    : result.receiptEmailStatus === 'Sent'
                      ? ' The receipt email was sent.'
                      : ''
                }`
              );
              void runAdminActivity(() => refreshAdminData()).catch((error: unknown) => {
                setApiError(error instanceof Error ? error.message : 'Booking created, but admin data refresh failed.');
              });
            }}
          />
        )}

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
                      {isLoading ? 'Loading bookings...' : 'No bookings match the selected filters.'}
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
              {isLoading ? 'Loading bookings...' : 'No bookings match the selected filters.'}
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

interface AdminWalkInBookingFormProps {
  token: string;
  localStore: GameCentreStore;
  runAdminActivity: <T>(operation: () => Promise<T>) => Promise<T>;
  onCancel: () => void;
  onCreated: (result: BookingCreationResult) => void;
}

const AdminWalkInBookingForm: React.FC<AdminWalkInBookingFormProps> = ({
  token,
  localStore,
  runAdminActivity,
  onCancel,
  onCreated,
}) => {
  const [publicData, setPublicData] = useState<PublicData | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [date, setDate] = useState(getCafeDateString());
  const [stationId, setStationId] = useState<StationId>('ps5');
  const [gameId, setGameId] = useState('');
  const [startTime, setStartTime] = useState('');
  const [sessions, setSessions] = useState<AdminBookingRequest['sessions']>([]);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setCatalogError(null);
    try {
      setPublicData(await runAdminActivity(() => getPublicData()));
    } catch (error) {
      setCatalogError(error instanceof Error ? error.message : 'Could not load available games and slots.');
    }
  }, [runAdminActivity]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const stations = useMemo(
    () => publicData?.stations.filter((station) => station.enabled) ?? [],
    [publicData]
  );
  const games = useMemo(
    () =>
      publicData?.games.filter(
        (game) =>
          game.stationId === stationId &&
          game.enabled &&
          game.status !== 'Hidden' &&
          game.status !== 'Coming soon' &&
          !game.comingSoon
      ) ?? [],
    [publicData, stationId]
  );
  const availabilityStore = useMemo<GameCentreStore | null>(() => {
    if (!publicData) return null;
    return {
      ...localStore,
      stations: publicData.stations,
      games: publicData.games,
      posters: publicData.posters,
      slotOverrides: publicData.slotOverrides,
      scheduleExtensions: publicData.scheduleExtensions,
      bookings: [],
      publicBookedRanges: publicData.bookedRanges,
      settings: { ...localStore.settings, ...publicData.settings },
    };
  }, [localStore, publicData]);
  const serverNow = useMemo(
    () => (publicData ? new Date(publicData.serverTime) : new Date()),
    [publicData]
  );
  const computedSlots = useMemo(
    () =>
      availabilityStore
        ? getComputedSlotsForStation(availabilityStore, stationId, date, serverNow)
        : [],
    [availabilityStore, stationId, date, serverNow]
  );
  const availableSlots = useMemo(
    () =>
      computedSlots.filter(
        (slot) =>
          slot.status === 'available' &&
          !sessions.some(
            (session) =>
              session.stationId === stationId &&
              session.date === date &&
              session.startTime < slot.endTime &&
              slot.startTime < session.endTime
          )
      ),
    [computedSlots, date, sessions, stationId]
  );

  useEffect(() => {
    if (stations.length > 0 && !stations.some((station) => station.id === stationId)) {
      setStationId(stations[0].id);
    }
  }, [stationId, stations]);

  useEffect(() => {
    if (!games.some((game) => game.id === gameId)) setGameId(games[0]?.id || '');
  }, [gameId, games]);

  useEffect(() => {
    if (!availableSlots.some((slot) => slot.startTime === startTime)) {
      setStartTime(availableSlots[0]?.startTime || '');
    }
  }, [availableSlots, startTime]);

  const selectedSlot = availableSlots.find((slot) => slot.startTime === startTime);

  const handleAddSession = () => {
    if (!selectedSlot || !gameId) return;
    setSessions((current) => [
      ...current,
      {
        stationId,
        gameId,
        date,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
      },
    ]);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) {
      setFormError('Admin API session is missing. Sign in with backend admin access before creating bookings.');
      return;
    }
    if (sessions.length === 0) {
      setFormError('Add at least one available hour before creating the booking.');
      return;
    }
    if (!disclaimerAccepted) {
      setFormError('Confirm that the customer accepted the booking disclaimer.');
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      const result = await runAdminActivity(() =>
        createAdminBooking(
          {
            clientRequestId: generateClientRequestId(),
            customer: {
              name: customerName.trim(),
              mobile: customerMobile.trim(),
              email: customerEmail.trim(),
            },
            sessions,
            disclaimerAccepted: true,
          },
          token
        )
      );
      onCreated(result);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not create the booking.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-walkin-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onCancel();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="admin-surface my-6 w-full max-w-2xl space-y-5 rounded-xl p-5"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="admin-walkin-title" className="font-display text-lg font-bold text-white">
              Create Walk-in Booking
            </h2>
            <p className="mt-1 text-sm text-[#cbbcd9]">
              Choose available one-hour slots. The server verifies availability and calculates the final price.
            </p>
          </div>
          <button type="button" onClick={onCancel} disabled={isSubmitting} aria-label="Close form" className="btn-vice-ghost rounded-md p-1.5">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {!token && (
          <p className="rounded-lg border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-sm text-amber-100" role="alert">
            Backend admin access is not available in this session. Admin login-token issuance is part of Phase 6.
          </p>
        )}
        {catalogError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-400/30 bg-red-950/30 px-3 py-2 text-sm text-red-200" role="alert">
            <span>{catalogError}</span>
            <button type="button" onClick={() => void loadCatalog()} className="rounded-md border border-red-300/30 px-3 py-1.5 font-semibold hover:bg-red-400/10">
              Retry availability
            </button>
          </div>
        )}
        {!publicData && !catalogError && <p className="text-sm text-[#cbbcd9]" role="status">Loading available games and slots...</p>}
        {formError && (
          <p className="rounded-lg border border-red-400/30 bg-red-950/30 px-3 py-2 text-sm text-red-200" role="alert">
            {formError}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-semibold text-[#d8cce5]">
            Customer name
            <input required maxLength={100} value={customerName} onChange={(event) => setCustomerName(event.target.value)} className="input-vice w-full rounded-md px-3 py-2 text-sm" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-[#d8cce5]">
            Mobile number
            <input required type="tel" maxLength={20} pattern="(?=.*[0-9])(?:[0-9]|\+| |\(|\)|-){8,20}" value={customerMobile} onChange={(event) => setCustomerMobile(event.target.value)} className="input-vice w-full rounded-md px-3 py-2 text-sm" />
          </label>
          <label className="space-y-1 text-xs font-semibold text-[#d8cce5] sm:col-span-2">
            Email (optional)
            <input type="email" maxLength={254} value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} className="input-vice w-full rounded-md px-3 py-2 text-sm" />
          </label>
        </div>

        <section className="space-y-3 rounded-lg border border-white/10 p-3">
          <h3 className="text-sm font-bold text-white">Available slot</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-[#d8cce5]">
              Date
              <input required type="date" min={getCafeDateString(serverNow)} value={date} onChange={(event) => setDate(event.target.value)} className="input-vice w-full rounded-md px-3 py-2 text-sm" />
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#d8cce5]">
              Screen
              <select required value={stationId} onChange={(event) => setStationId(event.target.value as StationId)} className="input-vice w-full rounded-md px-3 py-2 text-sm">
                {stations.map((station) => <option key={station.id} value={station.id}>{station.name}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#d8cce5]">
              Game
              <select required value={gameId} onChange={(event) => setGameId(event.target.value)} className="input-vice w-full rounded-md px-3 py-2 text-sm">
                {games.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-xs font-semibold text-[#d8cce5]">
              Available hour
              <select required value={startTime} onChange={(event) => setStartTime(event.target.value)} className="input-vice w-full rounded-md px-3 py-2 text-sm">
                {availableSlots.map((slot) => <option key={slot.startTime} value={slot.startTime}>{formatTimeRange12Hour(slot.startTime, slot.endTime)}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#b8a7ca]">
              {availableSlots.length} available hour{availableSlots.length === 1 ? '' : 's'}
            </span>
            <button type="button" disabled={!selectedSlot || !gameId} onClick={handleAddSession} className="btn-vice-secondary rounded-md px-3 py-2 text-xs font-semibold disabled:opacity-50">
              Add hour
            </button>
          </div>
          {sessions.length > 0 && (
            <ul className="space-y-2 border-t border-white/10 pt-3">
              {sessions.map((session, index) => {
                const stationName = publicData?.stations.find((station) => station.id === session.stationId)?.name || session.stationId;
                const gameName = publicData?.games.find((game) => game.id === session.gameId)?.name || session.gameId;
                return (
                  <li key={`${session.stationId}-${session.date}-${session.startTime}`} className="flex items-center justify-between gap-3 text-xs text-[#e2d6f0]">
                    <span>{stationName} · {gameName} · {formatReadableDate(session.date)} · {formatTimeRange12Hour(session.startTime, session.endTime)}</span>
                    <button type="button" onClick={() => setSessions((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="text-red-300 hover:text-red-200">
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <label className="flex items-start gap-2 text-sm text-[#e2d6f0]">
          <input type="checkbox" checked={disclaimerAccepted} onChange={(event) => setDisclaimerAccepted(event.target.checked)} className="mt-1 accent-pink-500" />
          <span>Customer has accepted the booking disclaimer.</span>
        </label>

        <div className="flex justify-end gap-2 border-t border-white/10 pt-4">
          <button type="button" onClick={onCancel} disabled={isSubmitting} className="btn-vice-ghost rounded-md px-3 py-2 text-sm font-semibold">Close</button>
          <button type="submit" disabled={isSubmitting || !token || !publicData} className="btn-vice-primary rounded-md px-4 py-2 text-sm font-bold disabled:opacity-50">
            {isSubmitting ? 'Creating...' : 'Create Booking'}
          </button>
        </div>
      </form>
    </div>
  );
};
