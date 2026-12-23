import React from 'react';
import { useAppContext } from '../../context/StoreContext';
import { timeToMinutes, formatTime12Hour } from '../../utils/dateTime';
import { useNow } from './hooks';

export function getOpenState(now: Date, openTime: string, closeTime: string) {
  const open = timeToMinutes(openTime);
  const close = timeToMinutes(closeTime);
  if (Number.isNaN(open) || Number.isNaN(close)) return null;
  const mins = now.getHours() * 60 + now.getMinutes();
  return { isOpen: mins >= open && mins < close, openTime, closeTime };
}

/** Compact live strip: real local time, today's date and open/closed from Settings. */
export const LiveStrip: React.FC = () => {
  const { store } = useAppContext();
  const now = useNow(1000);
  if (store.settings.open24Hours) {
    const time = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
    const date = now.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
    return (
      <div className="mm-live-strip flex items-center justify-between gap-3 px-4 text-[11px] sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 font-mono tabular-nums"><span>{time}</span><span className="mm-live-strip__muted hidden sm:inline">|</span><span className="hidden sm:inline">{date}</span></div>
        <div className="flex items-center gap-2 font-semibold tracking-wider">
          <span className="mm-live-dot" aria-hidden="true" />
          <span className="mm-live-status" data-open="true">OPEN 24 HOURS</span>
        </div>
      </div>
    );
  }
  const state = getOpenState(now, store.settings.operatingOpenTime, store.settings.operatingCloseTime);

  const time = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  const date = now.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });

  return (
    <div className="mm-live-strip flex items-center justify-between gap-3 px-4 text-[11px] sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 font-mono tabular-nums">
        <span>{time}</span>
        <span className="mm-live-strip__muted hidden sm:inline">|</span>
        <span className="hidden sm:inline">{date}</span>
      </div>
      {state && (
        <div className="flex items-center gap-2 font-semibold tracking-wider">
          <span className="mm-live-dot" data-closed={!state.isOpen} aria-hidden="true" />
          <span className="mm-live-status" data-open={state.isOpen}>
            {state.isOpen ? 'GAMING ARENA OPEN' : 'ARENA CLOSED'}
          </span>
          <span className="mm-live-strip__muted hidden sm:inline">
            {formatTime12Hour(state.openTime)} – {formatTime12Hour(state.closeTime)}
          </span>
        </div>
      )}
    </div>
  );
};
