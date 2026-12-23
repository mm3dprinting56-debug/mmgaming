import { BLOCK_DURATION_MINUTES, calculateDurationMinutes } from './dateTime';

export interface SessionPriceQuote {
  durationMinutes: number;
  blockCount: number;
  ratePerSlot: number;
  sessionTotal: number;
}

export function getGamePricePerHour(game: {
  pricePer30Min: number;
  pricePerHour?: number;
}): number {
  const hourlyRate = Number(game.pricePerHour);
  if (Number.isFinite(hourlyRate) && hourlyRate > 0) return hourlyRate;
  return Math.max(0, Number(game.pricePer30Min) || 0) * 2;
}

export function getDefaultPricePerHour(settings: {
  defaultPricePer30Min: number;
  defaultPricePerHour?: number;
}): number {
  const hourlyRate = Number(settings.defaultPricePerHour);
  if (Number.isFinite(hourlyRate) && hourlyRate > 0) return hourlyRate;
  return Math.max(0, Number(settings.defaultPricePer30Min) || 0) * 2;
}

export function calculateSessionQuote(
  startTime: string,
  endTime: string,
  ratePerSlot: number
): SessionPriceQuote {
  const durationMinutes = Math.max(0, calculateDurationMinutes(startTime, endTime));
  const blockCount = durationMinutes > 0 ? Math.floor(durationMinutes / BLOCK_DURATION_MINUTES) : 0;
  const safeRate = Math.max(0, Number(ratePerSlot) || 0);
  const sessionTotal = blockCount * safeRate;

  return {
    durationMinutes,
    blockCount,
    ratePerSlot: safeRate,
    sessionTotal,
  };
}

export function calculateBookingTotal(sessionTotals: number[]): number {
  return sessionTotals.reduce((acc, value) => acc + (Number(value) || 0), 0);
}

export function formatCurrency(amount: number, currencySymbol: string = '₹'): string {
  const rounded = Math.round(Number(amount) || 0);
  return `${currencySymbol}${rounded.toLocaleString('en-IN')}`;
}
