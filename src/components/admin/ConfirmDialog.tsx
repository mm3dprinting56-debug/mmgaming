import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  detail?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  detail,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  const confirmBtnClass =
    tone === 'danger'
      ? 'btn-vice-danger'
      : tone === 'warning'
      ? 'btn-vice-warning'
      : 'btn-vice-primary';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-pink-500/35 bg-[#150a27] p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                tone === 'danger'
                  ? 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                  : tone === 'warning'
                  ? 'border-amber-500/40 bg-amber-950/50 text-amber-300'
                  : 'border-pink-500/40 bg-pink-950/50 text-pink-300'
              }`}
            >
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="confirm-dialog-title"
                className="font-display text-lg font-bold uppercase tracking-wide text-white"
              >
                {title}
              </h2>
              <p id="confirm-dialog-desc" className="mt-1 text-sm leading-relaxed text-[#d9cce8]">
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="btn-vice-ghost rounded-md p-1.5 shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {detail && (
          <div className="rounded-lg border border-white/10 bg-[#0d0618] px-3.5 py-2.5 text-xs text-[#cbbcd9]">
            {detail}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={onCancel}
            className="btn-vice-secondary rounded-md px-4 py-2 text-xs font-semibold whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`${confirmBtnClass} rounded-md px-4 py-2 text-xs font-bold whitespace-nowrap`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
