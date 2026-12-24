export const BLOCK_DURATION_MINUTES = 60;

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function getCafeDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value || '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function getCafeMinutes(date: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value);
  return hour * 60 + minute;
}

export function isValidDateString(date: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
}

export function timeToMinutes(time: string): number {
  const parts = time.split(':');
  if (parts.length !== 2) return NaN;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 24 || m < 0 || m >= 60) {
    return NaN;
  }
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function formatTime12Hour(time: string): string {
  const mins = timeToMinutes(time);
  if (Number.isNaN(mins)) return time;
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${pad2(m)} ${suffix}`;
}

export function formatTimeRange12Hour(startTime: string, endTime: string): string {
  return `${formatTime12Hour(startTime)} - ${formatTime12Hour(endTime)}`;
}

export function formatReadableDate(dateStr: string): string {
  if (!isValidDateString(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function calculateDurationMinutes(startTime: string, endTime: string): number {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return end - start;
}

export function isValidSlotAlignedRange(
  startTime: string,
  endTime: string,
  minDurationMinutes: number = BLOCK_DURATION_MINUTES
): boolean {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  if (start % BLOCK_DURATION_MINUTES !== 0 || end % BLOCK_DURATION_MINUTES !== 0) return false;
  const diff = end - start;
  return diff >= minDurationMinutes && diff % BLOCK_DURATION_MINUTES === 0;
}

export function splitIntoHourlyBlocks(
  startTime: string,
  endTime: string
): Array<{ startTime: string; endTime: string }> {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return [];
  const blocks: Array<{ startTime: string; endTime: string }> = [];
  for (let t = start; t < end; t += BLOCK_DURATION_MINUTES) {
    blocks.push({
      startTime: minutesToTime(t),
      endTime: minutesToTime(t + BLOCK_DURATION_MINUTES),
    });
  }
  return blocks;
}

export function getHourlySlotsOverlapping(
  startTime: string,
  endTime: string
): Array<{ startTime: string; endTime: string }> {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return [];

  const blocks: Array<{ startTime: string; endTime: string }> = [];
  for (let t = Math.floor(start / BLOCK_DURATION_MINUTES) * BLOCK_DURATION_MINUTES; t < end; t += BLOCK_DURATION_MINUTES) {
    blocks.push({
      startTime: minutesToTime(t),
      endTime: minutesToTime(t + BLOCK_DURATION_MINUTES),
    });
  }
  return blocks;
}

/**
 * Standard half-open interval overlap check: [startA, endA) overlaps [startB, endB)
 * iff startA < endB && endA > startB.
 * Adjacent slots (e.g., 10:00–11:00 and 11:00–12:00) do NOT overlap.
 */
export function sessionsOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const a1 = timeToMinutes(startA);
  const a2 = timeToMinutes(endA);
  const b1 = timeToMinutes(startB);
  const b2 = timeToMinutes(endB);
  if ([a1, a2, b1, b2].some((v) => Number.isNaN(v))) return false;
  return a1 < b2 && a2 > b1;
}
