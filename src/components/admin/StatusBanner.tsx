import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface StatusNotice {
  type: 'success' | 'error' | 'info';
  text: string;
}

interface StatusBannerProps {
  notice: StatusNotice | null;
  onDismiss?: () => void;
  className?: string;
}

export const StatusBanner: React.FC<StatusBannerProps> = ({
  notice,
  onDismiss,
  className = '',
}) => {
  if (!notice) return null;

  const toneClasses =
    notice.type === 'error'
      ? 'border-rose-500/45 bg-rose-950/50 text-rose-100'
      : notice.type === 'info'
      ? 'border-sky-500/40 bg-sky-950/45 text-sky-100'
      : 'border-emerald-500/40 bg-emerald-950/45 text-emerald-100';

  const Icon =
    notice.type === 'error'
      ? AlertCircle
      : notice.type === 'info'
      ? Info
      : CheckCircle2;

  return (
    <div
      role={notice.type === 'error' ? 'alert' : 'status'}
      className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs sm:text-sm font-medium ${toneClasses} ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="leading-snug">{notice.text}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded p-1 opacity-75 hover:opacity-100 hover:bg-white/10 shrink-0"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
