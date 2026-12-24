import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Plus,
  RefreshCw,
  ShieldBan,
  Trash2,
  Unlock,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useAppContext } from '../../context/StoreContext';
import { StationIcon } from '../../components/common/StationIcon';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { StatusBanner, StatusNotice } from '../../components/admin/StatusBanner';
import { ComputedTimeSlot, StationId } from '../../types/models';
import { getComputedSlotsForStation } from '../../services/bookingEngine';
import {
  BLOCK_DURATION_MINUTES,
  formatReadableDate,
  formatTime12Hour,
  formatTimeRange12Hour,
  getTodayDateString,
  minutesToTime,
  timeToMinutes,
} from '../../utils/dateTime';

function getOffsetDateString(daysOffset: number): string {
  const now = new Date();
  now.setDate(now.getDate() + daysOffset);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const hourlyStartTimes = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`);
const formatHourlySlotRange = (startTime: string) =>
  formatTimeRange12Hour(
    startTime,
    minutesToTime(timeToMinutes(startTime) + BLOCK_DURATION_MINUTES)
  );

export const AdminSlotsPage: React.FC = () => {
  const { store, runAdminAction } = useAppContext();
  const today = useMemo(() => getTodayDateString(), []);
  const tomorrow = useMemo(() => getOffsetDateString(1), []);

  const [stationId, setStationId] = useState<StationId>('ps5');
  const [date, setDate] = useState<string>(today);
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'booked' | 'disabled'>(
    'all'
  );
  const [customStart, setCustomStart] = useState('22:00');
  const [extOpen, setExtOpen] = useState(store.settings.operatingOpenTime);
  const [extClose, setExtClose] = useState('23:00');
  const [hoursError, setHoursError] = useState('');
  const [notice, setNotice] = useState<StatusNotice | null>(null);

  // Safe confirmation dialogs for No-Show release and Slot removal
  const [releaseTarget, setReleaseTarget] = useState<ComputedTimeSlot | null>(null);
  const [removeTarget, setRemoveTarget] = useState<ComputedTimeSlot | null>(null);

  const computedSlots = useMemo(
    () => getComputedSlotsForStation(store, stationId, date),
    [store, stationId, date]
  );

  const counts = useMemo(() => {
    let available = 0;
    let booked = 0;
    let disabled = 0;
    for (const s of computedSlots) {
      if (s.status === 'available') available += 1;
      else if (s.status === 'booked') booked += 1;
      else disabled += 1;
    }
    return { all: computedSlots.length, available, booked, disabled };
  }, [computedSlots]);

  const visibleSlots = useMemo(() => {
    if (statusFilter === 'all') return computedSlots;
    return computedSlots.filter((s) => s.status === statusFilter);
  }, [computedSlots, statusFilter]);

  const activeStation = store.stations.find((s) => s.id === stationId)!;

  const showNotice = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4000);
  };

  const handleExtendHours = async () => {
    setHoursError('');
    if (!extOpen || !extClose || extClose <= extOpen) {
      setHoursError('Closing time must be later than opening time.');
      return;
    }
    try {
      await runAdminAction('extendStationSchedule', {
        stationId,
        date,
        openTime: extOpen,
        closeTime: extClose,
      });
      showNotice(
        `Updated ${activeStation.shortName} hours for ${formatReadableDate(date)} (${formatTimeRange12Hour(
          extOpen,
          extClose
        )}).`
      );
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Could not update the station schedule.', 'error');
    }
  };

  return (
    <AdminLayout
      title="Time Slot Management"
      subtitle="Control hourly availability, disable maintenance slots, extend daily hours, or release no-shows"
    >
      <div className="space-y-6">
        <StatusBanner notice={notice} onDismiss={() => setNotice(null)} />

        {/* Station & Date Picker Card */}
        <section className="admin-surface rounded-xl p-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-6 space-y-1.5">
              <span className="block text-xs font-semibold text-[#cbbcd9]">1. Choose Screen</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {store.stations.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStationId(st.id)}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-2.5 text-xs font-semibold whitespace-nowrap ${
                      stationId === st.id ? 'tile-vice-active' : 'tile-vice'
                    }`}
                  >
                    <StationIcon stationId={st.id} className="h-4 w-4 shrink-0" />
                    <span>{st.shortName}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 space-y-1.5">
              <label
                htmlFor="admin-slot-date"
                className="block text-xs font-semibold text-[#cbbcd9]"
              >
                2. Choose Date
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[170px]">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-pink-400" />
                  <input
                    id="admin-slot-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value || today)}
                    className="input-vice w-full rounded-md py-2 pl-9 pr-3 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setDate(today)}
                  className={`rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap ${
                    date === today ? 'tile-vice-active' : 'tile-vice'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDate(tomorrow)}
                  className={`rounded-md px-3 py-2 text-xs font-semibold whitespace-nowrap ${
                    date === tomorrow ? 'tile-vice-active' : 'tile-vice'
                  }`}
                >
                  Tomorrow
                </button>
              </div>
            </div>
          </div>

          {/* Schedule Tools: Add Extra Slot + Extend Hours */}
          <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-4 lg:grid-cols-12">
            <div className="lg:col-span-5 flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[190px] space-y-1">
                <label
                  htmlFor="custom-slot-time"
                  className="block text-xs font-semibold text-[#cbbcd9]"
                >
                  Add Extra 1-Hour Slot
                </label>
                <select
                  id="custom-slot-time"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="input-vice w-full rounded-md px-3 py-2 text-xs font-mono-tabular"
                >
                  {hourlyStartTimes.map((t) => (
                    <option key={t} value={t}>
                      {formatHourlySlotRange(t)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  void runAdminAction('addCustomSlot', {
                    stationId,
                    date,
                    startTime: customStart,
                  })
                    .then(() => showNotice(
                      `Added ${formatHourlySlotRange(customStart)} slot to ${activeStation.shortName} and synced to Customer Website.`
                    ))
                    .catch((error: unknown) =>
                      showNotice(error instanceof Error ? error.message : 'Could not add this time slot.', 'error')
                    );
                }}
                className="btn-vice-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-bold whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Slot</span>
              </button>
            </div>

            <div className="lg:col-span-7 space-y-1">
              <span className="block text-xs font-semibold text-[#cbbcd9]">
                Extend Hours for {formatReadableDate(date)}
              </span>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Clock className="h-4 w-4 text-pink-400 shrink-0" aria-hidden="true" />
                <input
                  type="time"
                  aria-label="Extended open time"
                  step={3600}
                  value={extOpen}
                  onChange={(e) => {
                    setExtOpen(e.target.value);
                    setHoursError('');
                  }}
                  className={`input-vice rounded-md px-2.5 py-1.5 font-mono-tabular ${
                    hoursError ? 'input-vice-error' : ''
                  }`}
                />
                <span className="text-[#9d8cb5]">to</span>
                <input
                  type="time"
                  aria-label="Extended close time"
                  step={3600}
                  value={extClose}
                  onChange={(e) => {
                    setExtClose(e.target.value);
                    setHoursError('');
                  }}
                  className={`input-vice rounded-md px-2.5 py-1.5 font-mono-tabular ${
                    hoursError ? 'input-vice-error' : ''
                  }`}
                />
                <button
                  type="button"
                  onClick={handleExtendHours}
                  className="btn-vice-accent rounded-md px-3.5 py-1.5 font-semibold whitespace-nowrap"
                >
                  Apply Schedule
                </button>
              </div>
              {hoursError && (
                <p className="text-xs text-rose-300" role="alert">
                  {hoursError}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Status Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All Slots (${counts.all})` },
                { id: 'available', label: `Available (${counts.available})` },
                { id: 'booked', label: `Booked (${counts.booked})` },
                { id: 'disabled', label: `Disabled (${counts.disabled})` },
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

          <span className="text-xs text-[#a996be]">
            {activeStation.name} · {formatReadableDate(date)}
          </span>
        </div>

        {/* Slot Grid */}
        {visibleSlots.length === 0 ? (
          <div className="admin-surface rounded-xl p-8 text-center text-sm text-[#cbbcd9]">
            No {statusFilter} slots on {formatReadableDate(date)} for {activeStation.shortName}.
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visibleSlots.map((slot) => {
              const isBooked = slot.status === 'booked';
              const isDisabled = slot.status === 'disabled';

              return (
                <div
                  key={slot.startTime}
                  className={`min-w-0 rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                    isBooked
                      ? 'border-rose-500/40 bg-rose-950/25'
                      : isDisabled
                      ? 'border-white/12 bg-white/[0.03]'
                      : 'border-emerald-500/30 bg-[#130922]'
                  }`}
                >
                  <div>
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <span className="min-w-0 flex-1 font-mono-tabular text-sm font-bold leading-tight text-white">
                        {formatTimeRange12Hour(slot.startTime, slot.endTime)}
                      </span>
                      <span
                        className={`shrink-0 text-xs font-bold capitalize ${
                          isBooked
                            ? 'text-rose-300'
                            : isDisabled
                            ? 'text-white/60'
                            : 'text-emerald-300'
                        }`}
                      >
                        {slot.status}
                      </span>
                    </div>

                    {isBooked && (
                      <div className="mt-2.5 text-xs text-[#e2d6f0] space-y-0.5">
                        <p className="font-semibold text-white truncate">{slot.gameName}</p>
                        <p className="text-[11px] text-[#cbbcd9] truncate">
                          {slot.customerName} ·{' '}
                          <span className="font-mono-tabular text-pink-300">{slot.bookingId}</span>
                        </p>
                      </div>
                    )}

                    {isDisabled && (
                      <p className="mt-2 text-xs text-[#a996be]">
                        {slot.reason || 'Hidden from customer booking'}
                      </p>
                    )}

                    {!isBooked && !isDisabled && (
                      <p className="mt-2 text-xs text-[#a996be]">Open for online booking</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-3">
                    {isBooked && slot.bookingId ? (
                      <button
                        type="button"
                        onClick={() => setReleaseTarget(slot)}
                        className="btn-vice-warning inline-flex w-full items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Release Slot (No-Show)</span>
                      </button>
                    ) : isDisabled ? (
                      <button
                        type="button"
                        onClick={() => {
                          void runAdminAction('setSlotDisabled', {
                            stationId,
                            date,
                            startTime: slot.startTime,
                            disabled: false,
                          })
                            .then(() => showNotice(
                              `Re-enabled ${formatTimeRange12Hour(slot.startTime, slot.endTime)} on the Customer Website.`
                            ))
                            .catch((error: unknown) =>
                              showNotice(error instanceof Error ? error.message : 'Could not enable this slot.', 'error')
                            );
                        }}
                        className="btn-vice-success inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold"
                      >
                        <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Enable Slot</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            void runAdminAction('setSlotDisabled', {
                              stationId,
                              date,
                              startTime: slot.startTime,
                              disabled: true,
                            })
                              .then(() => showNotice(
                                `Disabled ${formatTimeRange12Hour(slot.startTime, slot.endTime)} on the Customer Website.`
                              ))
                              .catch((error: unknown) =>
                                showNotice(error instanceof Error ? error.message : 'Could not disable this slot.', 'error')
                              );
                          }}
                          className="btn-vice-warning inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold"
                        >
                          <ShieldBan className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Disable</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemoveTarget(slot)}
                          aria-label={`Remove slot ${formatTimeRange12Hour(slot.startTime, slot.endTime)}`}
                          title="Remove this time slot from schedule"
                          className="btn-vice-danger inline-flex items-center justify-center rounded-md p-1.5"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </div>

      {/* Confirm No-Show Release Dialog */}
      <ConfirmDialog
        open={Boolean(releaseTarget)}
        title="Release Booked Slot?"
        description={
          releaseTarget
            ? `Release booking ${releaseTarget.bookingId} (${releaseTarget.customerName}) for ${formatTimeRange12Hour(
                releaseTarget.startTime,
                releaseTarget.endTime
              )}?`
            : ''
        }
        detail="This marks the booking as Cancelled and immediately makes all of its reserved slots available for new customers."
        confirmLabel="Yes, Release Slot"
        cancelLabel="Keep Booking"
        tone="warning"
        onConfirm={async () => {
          if (releaseTarget?.bookingId) {
            try {
              await runAdminAction('releaseBookedSlotForNoShow', {
                bookingId: releaseTarget.bookingId,
              });
              showNotice(
                `Released booking ${releaseTarget.bookingId} back to the available slot pool.`
              );
              setReleaseTarget(null);
            } catch (error) {
              showNotice(error instanceof Error ? error.message : 'Could not release this slot.', 'error');
              return;
            }
          }
          setReleaseTarget(null);
        }}
        onCancel={() => setReleaseTarget(null)}
      />

      {/* Confirm Remove Slot Dialog */}
      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Time Slot?"
        description={
          removeTarget
            ? `Remove the ${formatTimeRange12Hour(
                removeTarget.startTime,
                removeTarget.endTime
              )} slot from ${activeStation.shortName} on ${formatReadableDate(date)}?`
            : ''
        }
        detail="You can add it back anytime using 'Add Extra 1-Hour Slot' or 'Apply Schedule'."
        confirmLabel="Yes, Remove Slot"
        cancelLabel="Cancel"
        tone="danger"
        onConfirm={async () => {
          if (removeTarget) {
            try {
              await runAdminAction('removeUnbookedSlot', {
                stationId,
                date,
                startTime: removeTarget.startTime,
              });
              showNotice(
                `Removed unbooked slot ${formatTimeRange12Hour(
                  removeTarget.startTime,
                  removeTarget.endTime
                )}.`
              );
            } catch (error) {
              showNotice(error instanceof Error ? error.message : 'Could not remove this slot.', 'error');
              return;
            }
          }
          setRemoveTarget(null);
        }}
        onCancel={() => setRemoveTarget(null)}
      />
    </AdminLayout>
  );
};
