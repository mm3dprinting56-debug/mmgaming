import React from 'react';
import { timeToMinutes } from '../../utils/dateTime';
import { useNow } from './hooks';

interface SessionCountdownProps {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  className?: string;
}

function format(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${pad(h)}h ${pad(m)}m`;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/**
 * Real countdown computed from the booked date and start/end times.
 * Shows time until start, time left while live, or "ended" afterwards.
 */
export const SessionCountdown: React.FC<SessionCountdownProps> = ({ date, startTime, endTime, className = '' }) => {
  const now = useNow(1000);
  const [y, m, d] = date.split('-').map(Number);
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if ([y, m, d, startMin, endMin].some((v) => Number.isNaN(v))) return null;

  const base = new Date(y, m - 1, d).getTime();
  const start = base + startMin * 60000;
  const end = base + endMin * 60000;
  const t = now.getTime();

  let label: string;
  let value: string;
  let tone = 'text-[var(--mm-text)]';
  if (t < start) {
    label = 'Starts in';
    value = format(start - t);
  } else if (t < end) {
    label = 'Session live · time left';
    value = format(end - t);
    tone = 'text-emerald-700';
  } else {
    label = 'Session';
    value = 'Ended';
    tone = 'text-[var(--mm-text-muted)]';
  }

  return (
    <div className={`flex items-baseline gap-3 ${className}`} role="timer" aria-live="off">
      <span className="mm-subtle text-sm">{label}</span>
      <span className={`font-mono text-lg font-semibold tabular-nums ${tone}`}>{value}</span>
    </div>
  );
};
