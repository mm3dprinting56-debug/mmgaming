import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useAppContext } from '../../context/StoreContext';
import { ConfirmDialog } from '../../components/admin/ConfirmDialog';
import { StatusBanner, StatusNotice } from '../../components/admin/StatusBanner';
import { updateSettings } from '../../services/catalogService';
import { resetStoreToSeed } from '../../services/storageService';
import { changeAdminPassword } from '../../services/adminAuthService';
import { getDefaultPricePerHour } from '../../utils/priceCalculator';

interface SettingsErrors {
  businessName?: string;
  currencySymbol?: string;
  defaultPrice?: string;
  hours?: string;
}

export const AdminSettingsPage: React.FC = () => {
  const { store, logoutAdmin, navigate } = useAppContext();

  const [businessName, setBusinessName] = useState(store.settings.businessName);
  const [supportContact, setSupportContact] = useState(store.settings.supportContact);
  const [shopAddress, setShopAddress] = useState(store.settings.shopAddress);
  const [currencySymbol, setCurrencySymbol] = useState(store.settings.currencySymbol);
  const [defaultPrice, setDefaultPrice] = useState(String(getDefaultPricePerHour(store.settings)));
  const [openTime, setOpenTime] = useState(store.settings.operatingOpenTime);
  const [closeTime, setCloseTime] = useState(store.settings.operatingCloseTime);
  const [open24Hours, setOpen24Hours] = useState(store.settings.open24Hours);
  const [disclaimerText, setDisclaimerText] = useState(store.settings.disclaimerText);
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    store.settings.notificationsEnabled
  );
  const [footerNote, setFooterNote] = useState(store.settings.printerPreferences.footerNote);

  const [errors, setErrors] = useState<SettingsErrors>({});
  const [notice, setNotice] = useState<StatusNotice | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  // Sync form when store updates externally or resets
  useEffect(() => {
    setBusinessName(store.settings.businessName);
    setSupportContact(store.settings.supportContact);
    setShopAddress(store.settings.shopAddress);
    setCurrencySymbol(store.settings.currencySymbol);
    setDefaultPrice(String(getDefaultPricePerHour(store.settings)));
    setOpenTime(store.settings.operatingOpenTime);
    setCloseTime(store.settings.operatingCloseTime);
    setOpen24Hours(store.settings.open24Hours);
    setDisclaimerText(store.settings.disclaimerText);
    setNotificationsEnabled(store.settings.notificationsEnabled);
    setFooterNote(store.settings.printerPreferences.footerNote);
    setErrors({});
  }, [store.settings]);

  const hasUnsavedChanges = useMemo(() => {
    return (
      businessName !== store.settings.businessName ||
      supportContact !== store.settings.supportContact ||
      shopAddress !== store.settings.shopAddress ||
      currencySymbol !== store.settings.currencySymbol ||
      defaultPrice !== String(getDefaultPricePerHour(store.settings)) ||
      openTime !== store.settings.operatingOpenTime ||
      closeTime !== store.settings.operatingCloseTime ||
      open24Hours !== store.settings.open24Hours ||
      disclaimerText !== store.settings.disclaimerText ||
      notificationsEnabled !== store.settings.notificationsEnabled ||
      footerNote !== store.settings.printerPreferences.footerNote
    );
  }, [
    businessName,
    supportContact,
    shopAddress,
    currencySymbol,
    defaultPrice,
    openTime,
    closeTime,
    disclaimerText,
    notificationsEnabled,
    footerNote,
    open24Hours,
    store.settings,
  ]);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const handleDiscard = () => {
    setBusinessName(store.settings.businessName);
    setSupportContact(store.settings.supportContact);
    setShopAddress(store.settings.shopAddress);
    setCurrencySymbol(store.settings.currencySymbol);
    setDefaultPrice(String(getDefaultPricePerHour(store.settings)));
    setOpenTime(store.settings.operatingOpenTime);
    setCloseTime(store.settings.operatingCloseTime);
    setOpen24Hours(store.settings.open24Hours);
    setDisclaimerText(store.settings.disclaimerText);
    setNotificationsEnabled(store.settings.notificationsEnabled);
    setFooterNote(store.settings.printerPreferences.footerNote);
    setErrors({});
    showToast('Unsaved changes discarded.', 'info');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: SettingsErrors = {};

    if (!businessName.trim()) {
      nextErrors.businessName = 'Business name is required.';
    }
    if (!currencySymbol.trim()) {
      nextErrors.currencySymbol = 'Enter a currency symbol (e.g., ₹ or $).';
    }
    const parsedPrice = Number(defaultPrice);
    if (!defaultPrice.trim() || Number.isNaN(parsedPrice) || parsedPrice < 10) {
      nextErrors.defaultPrice = 'Default hourly price must be at least 10.';
    }
    if (!open24Hours && (!openTime || !closeTime || closeTime <= openTime)) {
      nextErrors.hours = 'Daily close time must be later than daily open time.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      showToast('Please fix the highlighted fields before saving.', 'error');
      return;
    }

    const res = updateSettings({
      businessName: businessName.trim(),
      supportContact: supportContact.trim(),
      shopAddress: shopAddress.trim(),
      currencySymbol: currencySymbol.trim(),
      defaultPricePer30Min: parsedPrice / 2,
      defaultPricePerHour: parsedPrice,
      operatingOpenTime: openTime,
      operatingCloseTime: closeTime,
      open24Hours,
      disclaimerText: disclaimerText.trim(),
      notificationsEnabled,
      printerPreferences: {
        ...store.settings.printerPreferences,
        footerNote: footerNote.trim(),
      },
    });
    if (!res.ok) {
      showToast(res.error, 'error');
      return;
    }
    setErrors({});
    showToast('All settings saved and synchronized with the Customer Website.');
  };

  const handleConfirmReset = () => {
    const result = resetStoreToSeed();
    if (!result.ok) {
      showToast(result.error, 'error');
      return;
    }
    setShowResetConfirm(false);
    showToast('All demo data has been restored to the original MM Gaming Cafe defaults.');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('New password must differ from the current password.');
      return;
    }

    setPasswordSaving(true);
    const result = await changeAdminPassword(currentPassword, newPassword);
    setPasswordSaving(false);
    if (!result.ok) {
      setPasswordError(result.error);
      return;
    }
    logoutAdmin();
    navigate('/admin/login?passwordChanged=1');
  };

  return (
    <AdminLayout
      title="Settings"
      subtitle="Manage business details, pricing defaults, operating hours, and customer receipt rules"
    >
      <form onSubmit={handleSave} noValidate className="max-w-4xl space-y-6">
        <StatusBanner notice={notice} onDismiss={() => setNotice(null)} />

        {/* Group 1: Business Identity & Contact */}
        <section className="admin-surface rounded-xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              1. Business Identity &amp; Contact
            </h2>
            <p className="text-xs text-[#a996be] mt-0.5">
              Displayed in the Customer Website header, footer, and printed booking receipts.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="set-business"
                className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
              >
                Business Name *
              </label>
              <input
                id="set-business"
                type="text"
                placeholder="e.g., MM Gaming Cafe"
                value={businessName}
                onChange={(e) => {
                  setBusinessName(e.target.value);
                  if (errors.businessName) setErrors((p) => ({ ...p, businessName: undefined }));
                }}
                className={`input-vice w-full rounded-md px-3 py-2.5 text-sm ${
                  errors.businessName ? 'input-vice-error' : ''
                }`}
              />
              {errors.businessName && (
                <p className="mt-1 text-xs text-rose-300" role="alert">
                  {errors.businessName}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="set-contact"
                className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
              >
                Support Phone / Email
              </label>
              <input
                id="set-contact"
                type="text"
                placeholder="e.g., +91 98765 43210"
                value={supportContact}
                onChange={(e) => setSupportContact(e.target.value)}
                className="input-vice w-full rounded-md px-3 py-2.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="set-address"
                className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
              >
                Gaming Cafe Address
              </label>
              <input
                id="set-address"
                type="text"
                placeholder="Street address shown on printed receipts"
                value={shopAddress}
                onChange={(e) => setShopAddress(e.target.value)}
                className="input-vice w-full rounded-md px-3 py-2.5 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Group 2: Pricing & Operating Hours */}
        <section className="admin-surface rounded-xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              2. Pricing &amp; Operating Hours
            </h2>
            <p className="text-xs text-[#a996be] mt-0.5">
              Sets currency format, the default hourly rate for new games, and daily schedule bounds.
            </p>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-md border border-white/10 px-3 py-2.5">
            <span>
              <span className="block text-xs font-semibold text-[#d9cce8]">Open 24 hours</span>
              <span className="text-xs text-[#a996be]">Generate all 24 hourly slots each day.</span>
            </span>
            <input
              type="checkbox"
              checked={open24Hours}
              onChange={(e) => setOpen24Hours(e.target.checked)}
              className="h-5 w-5 accent-[#3b6bff]"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="set-currency"
                className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
              >
                Currency Symbol *
              </label>
              <input
                id="set-currency"
                type="text"
                maxLength={4}
                placeholder="₹"
                value={currencySymbol}
                onChange={(e) => {
                  setCurrencySymbol(e.target.value);
                  if (errors.currencySymbol) setErrors((p) => ({ ...p, currencySymbol: undefined }));
                }}
                className={`input-vice w-full rounded-md px-3 py-2.5 text-sm ${
                  errors.currencySymbol ? 'input-vice-error' : ''
                }`}
              />
              {errors.currencySymbol && (
                <p className="mt-1 text-xs text-rose-300" role="alert">
                  {errors.currencySymbol}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="set-default-price"
                className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
              >
                Default Price per Hour ({currencySymbol || '₹'}) *
              </label>
              <input
                id="set-default-price"
                type="number"
                min={10}
                step={10}
                value={defaultPrice}
                onChange={(e) => {
                  setDefaultPrice(e.target.value);
                  if (errors.defaultPrice) setErrors((p) => ({ ...p, defaultPrice: undefined }));
                }}
                className={`input-vice w-full rounded-md px-3 py-2.5 font-mono-tabular text-sm ${
                  errors.defaultPrice ? 'input-vice-error' : ''
                }`}
              />
              {errors.defaultPrice && (
                <p className="mt-1 text-xs text-rose-300" role="alert">
                  {errors.defaultPrice}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="set-open"
                className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
              >
                Daily Opening Time
              </label>
              <input
                id="set-open"
                type="time"
                step={3600}
                value={openTime}
                onChange={(e) => {
                  setOpenTime(e.target.value);
                  if (errors.hours) setErrors((p) => ({ ...p, hours: undefined }));
                }}
                className={`input-vice w-full rounded-md px-3 py-2.5 font-mono-tabular text-sm ${
                  errors.hours ? 'input-vice-error' : ''
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="set-close"
                className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
              >
                Daily Closing Time
              </label>
              <input
                id="set-close"
                type="time"
                step={3600}
                value={closeTime}
                onChange={(e) => {
                  setCloseTime(e.target.value);
                  if (errors.hours) setErrors((p) => ({ ...p, hours: undefined }));
                }}
                className={`input-vice w-full rounded-md px-3 py-2.5 font-mono-tabular text-sm ${
                  errors.hours ? 'input-vice-error' : ''
                }`}
              />
            </div>
          </div>

          {errors.hours && (
            <p className="text-xs text-rose-300" role="alert">
              {errors.hours}
            </p>
          )}
        </section>

        {/* Group 3: Booking Rules & Receipt Preferences */}
        <section className="admin-surface rounded-xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-white/10 pb-3">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              3. Booking Rules &amp; Receipts
            </h2>
            <p className="text-xs text-[#a996be] mt-0.5">
              Customize the rule disclaimer customers agree to before confirming a booking.
            </p>
          </div>

          <div>
            <label
              htmlFor="set-disclaimer"
              className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
            >
              Customer Booking Disclaimer Text
            </label>
            <textarea
              id="set-disclaimer"
              rows={3}
              value={disclaimerText}
              onChange={(e) => setDisclaimerText(e.target.value)}
              className="input-vice w-full rounded-md px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="set-footer-note"
              className="block text-xs font-semibold text-[#d9cce8] mb-1.5"
            >
              Receipt Footer Message
            </label>
            <input
              id="set-footer-note"
              type="text"
              placeholder="e.g., Thank you for gaming at MM Gaming Cafe!"
              value={footerNote}
              onChange={(e) => setFooterNote(e.target.value)}
              className="input-vice w-full rounded-md px-3 py-2.5 text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 pt-1 text-xs text-[#e2d6f0] cursor-pointer">
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-pink-500"
            />
            <span>
              <strong className="text-white">Enable desktop booking alert banners</strong>
              <span className="block text-[11px] text-[#a996be]">
                Shows confirmation status banners when bookings or settings are updated.
              </span>
            </span>
          </label>
        </section>

        {/* Save Bar */}
        <div className="admin-surface flex flex-wrap items-center justify-between gap-3 rounded-xl px-5 py-4">
          <span className="text-xs text-[#cbbcd9]">
            {hasUnsavedChanges
              ? 'You have unsaved changes.'
              : 'All settings are saved and synced.'}
          </span>
          <div className="flex items-center gap-2.5">
            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={handleDiscard}
                className="btn-vice-secondary rounded-md px-4 py-2 text-xs font-semibold"
              >
                Discard Changes
              </button>
            )}
            <button
              type="submit"
              className="btn-vice-primary inline-flex items-center gap-2 rounded-md px-6 py-2.5 text-sm font-bold"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>Save Settings</span>
            </button>
          </div>
        </div>

        {/* Danger Zone: Reset Demo Data (Safe Confirmation Dialog) */}
        <section className="rounded-xl border border-rose-500/30 bg-rose-950/15 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-rose-200">
              Reset Demo Data
            </h2>
            <p className="text-xs text-[#cbbcd9] mt-0.5">
              Restores default games, original posters, sample bookings, and settings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="btn-vice-danger inline-flex items-center justify-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold shrink-0 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Demo Data</span>
          </button>
        </section>
      </form>

      <form onSubmit={handleChangePassword} noValidate className="admin-surface mt-6 max-w-4xl space-y-4 rounded-xl p-5 sm:p-6">
        <div>
          <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">Change password</h2>
          <p className="mt-1 text-sm text-[#cbbcd9]">Choose a new password for this browser’s admin login.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="admin-current-password" className="mb-1.5 block text-sm font-semibold text-[#d9cce8]">Current password</label>
            <input id="admin-current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="input-vice w-full rounded-md px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label htmlFor="admin-new-password" className="mb-1.5 block text-sm font-semibold text-[#d9cce8]">New password</label>
            <input id="admin-new-password" type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input-vice w-full rounded-md px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label htmlFor="admin-confirm-password" className="mb-1.5 block text-sm font-semibold text-[#d9cce8]">Confirm new password</label>
            <input id="admin-confirm-password" type="password" autoComplete="new-password" minLength={8} required value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} className="input-vice w-full rounded-md px-3 py-2.5 text-sm" />
          </div>
        </div>
        {passwordError && <p role="alert" className="text-sm font-medium text-rose-300">{passwordError}</p>}
        <p className="text-sm text-[#cbbcd9]">This password is stored in this browser only.</p>
        <button type="submit" disabled={passwordSaving} className="btn-vice-primary rounded-md px-5 py-2.5 text-sm font-bold disabled:opacity-60">
          {passwordSaving ? 'Saving password…' : 'Change password'}
        </button>
      </form>

      {/* Safe Confirmation Dialog before Resetting Data */}
      <ConfirmDialog
        open={showResetConfirm}
        title="Reset All Data to Defaults?"
        description="This will restore all games, posters, time slots, bookings, and settings back to the original MM Gaming Cafe demo data."
        detail="Any custom posters you uploaded or bookings you created will be cleared."
        confirmLabel="Yes, Reset Everything"
        cancelLabel="Cancel"
        tone="danger"
        onConfirm={handleConfirmReset}
        onCancel={() => setShowResetConfirm(false)}
      />
    </AdminLayout>
  );
};
