import React, { useMemo, useState } from 'react';
import { Printer, Search } from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useAppContext } from '../../context/StoreContext';
import { ReceiptSheet } from '../../components/booking/ReceiptSheet';
import { formatCurrency } from '../../utils/priceCalculator';

export const AdminPrintingPage: React.FC = () => {
  const { store, runAdminAction } = useAppContext();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(store.bookings[0]?.id || '');
  const [settingsError, setSettingsError] = useState('');

  const updatePrinterPreferences = async (
    printerPreferences: typeof store.settings.printerPreferences
  ) => {
    setSettingsError('');
    try {
      await runAdminAction('updateSettings', { printerPreferences });
    } catch (error) {
      setSettingsError(error instanceof Error ? error.message : 'Receipt settings could not be saved.');
    }
  };

  const matchingBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return store.bookings;
    return store.bookings.filter(
      (b) =>
        b.id.toLowerCase().includes(q) ||
        b.customer.name.toLowerCase().includes(q) ||
        b.customer.mobile.toLowerCase().includes(q)
    );
  }, [store.bookings, search]);

  const activeBooking =
    matchingBookings.find((b) => b.id === selectedId) || matchingBookings[0] || null;

  const paperWidth = store.settings.printerPreferences.paperWidth;
  const includeDisclaimer = store.settings.printerPreferences.includeDisclaimerOnReceipt;

  return (
    <AdminLayout
      title="Printing & Receipts"
      subtitle="Select a booking, choose thermal 80mm or A4 sheet format, preview live, and print"
      headerAction={
        <button
          type="button"
          disabled={!activeBooking}
          onClick={() => window.print()}
          className="btn-vice-primary inline-flex items-center gap-2 rounded-md px-5 py-2 text-xs font-bold disabled:opacity-50 whitespace-nowrap"
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Print Receipt</span>
        </button>
      }
    >
      <div className="admin-print-layout grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {settingsError && (
          <p className="no-print lg:col-span-12 rounded-lg border border-red-400/30 bg-red-950/30 px-4 py-3 text-sm text-red-200" role="alert">
            {settingsError}
          </p>
        )}
        {/* Left: Clean Print Configuration Panel */}
        <section className="no-print lg:col-span-5 admin-surface rounded-xl p-5 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              Receipt Settings
            </h2>
            <p className="text-xs text-[#a996be] mt-0.5">
              Preferences save automatically for future counter prints.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="print-search" className="block text-xs font-semibold text-[#d9cce8]">
              Find Booking
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9381a8]"
                aria-hidden="true"
              />
              <input
                id="print-search"
                type="text"
                placeholder="Search Booking ID, name, or mobile..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input-vice w-full rounded-md py-2 pl-9 pr-3 text-sm"
              />
            </div>

            <select
              id="print-booking-select"
              aria-label="Select booking to print"
              value={activeBooking?.id || ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="input-vice w-full rounded-md px-3 py-2.5 text-xs sm:text-sm"
            >
              {matchingBookings.length === 0 ? (
                <option value="">No matching bookings</option>
              ) : (
                matchingBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.id} — {b.customer.name} ({formatCurrency(b.total, store.settings.currencySymbol)} · {b.status})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-2 border-t border-white/10 pt-4">
            <span className="block text-xs font-semibold text-[#d9cce8]">Paper Format</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void updatePrinterPreferences({
                  ...store.settings.printerPreferences,
                  paperWidth: '80mm',
                })}
                className={`rounded-md px-3 py-2.5 text-xs font-semibold ${
                  paperWidth === '80mm' ? 'tile-vice-active' : 'tile-vice'
                }`}
              >
                80mm Thermal Slip
              </button>
              <button
                type="button"
                onClick={() => void updatePrinterPreferences({
                  ...store.settings.printerPreferences,
                  paperWidth: 'A4',
                })}
                className={`rounded-md px-3 py-2.5 text-xs font-semibold ${
                  paperWidth === 'A4' ? 'tile-vice-active' : 'tile-vice'
                }`}
              >
                A4 Full Sheet
              </button>
            </div>
          </div>

          <label className="flex items-start gap-2.5 border-t border-white/10 pt-4 text-xs text-[#e2d6f0] cursor-pointer">
            <input
              type="checkbox"
              checked={includeDisclaimer}
              onChange={(e) => void updatePrinterPreferences({
                ...store.settings.printerPreferences,
                includeDisclaimerOnReceipt: e.target.checked,
              })}
              className="mt-0.5 h-4 w-4 accent-pink-500"
            />
            <span>
              <strong className="text-white">Include gaming cafe rules disclaimer</strong>
              <span className="block text-[11px] text-[#a996be]">
                Prints the station rules note at the bottom of the handover slip.
              </span>
            </span>
          </label>

          <button
            type="button"
            disabled={!activeBooking}
            onClick={() => window.print()}
            className="btn-vice-primary w-full inline-flex items-center justify-center gap-2 rounded-md px-5 py-2.5 text-sm font-bold disabled:opacity-50"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print Selected Receipt</span>
          </button>
        </section>

        {/* Right: Live Paper Preview */}
        <section className="lg:col-span-7 space-y-3">
          <div className="no-print flex items-center justify-between text-xs text-[#a996be]">
            <span className="font-semibold text-white">Live Print Preview</span>
            <span>Format: {paperWidth === '80mm' ? '80mm Thermal' : 'A4 Full Page'}</span>
          </div>

          {activeBooking ? (
            <div className={`admin-print-page ${paperWidth === '80mm' ? 'admin-print-page--thermal' : ''}`}>
              <ReceiptSheet
                booking={activeBooking}
                settings={store.settings}
                compactWidth={paperWidth === '80mm'}
              />
            </div>
          ) : (
            <div className="admin-surface rounded-xl p-10 text-center text-sm text-[#cbbcd9]">
              No bookings available to preview yet.
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
};
