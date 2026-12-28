import { SALON_TIMEZONE } from './config';

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * Returns today's calendar date (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getTodayIst(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SALON_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Converts a UTC/ISO timestamp to its YYYY-MM-DD calendar date in Asia/Kolkata.
 */
export function toIstDateString(iso: string): string {
  return getTodayIst(new Date(iso));
}

/**
 * Adds whole calendar days to a YYYY-MM-DD date string safely (timezone-independent).
 */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Returns day-of-week (0 = Sunday .. 6 = Saturday) for a YYYY-MM-DD calendar date.
 */
export function getDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Builds an ISO timestamptz string representing a wall-clock date+time in Asia/Kolkata (+05:30).
 * IST does not observe Daylight Saving Time, so +05:30 is exact year-round.
 */
export function istDateTimeToIso(dateStr: string, timeHHMM: string): string {
  const normalized = timeHHMM.length === 5 ? `${timeHHMM}:00` : timeHHMM;
  return new Date(`${dateStr}T${normalized}+05:30`).toISOString();
}

/**
 * Formats an ISO timestamp as a readable time in Asia/Kolkata, e.g. "10:30 AM".
 */
export function formatTimeIst(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: SALON_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(new Date(iso))
    .toUpperCase();
}

/**
 * Formats an HH:MM 24-hour time string into 12-hour format, e.g. "21:00" -> "9:00 PM".
 */
export function formatWallTime(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr ?? '0');
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/**
 * Formats a YYYY-MM-DD date string nicely, e.g. "Mon, 28 Dec 2026".
 */
export function formatDateLong(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: SALON_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

/**
 * Formats a YYYY-MM-DD date string with Today / Tomorrow labels when helpful.
 */
export function formatDateLabel(dateStr: string, todayIst: string = getTodayIst()): string {
  if (dateStr === todayIst) return 'Today';
  if (dateStr === addDays(todayIst, 1)) return 'Tomorrow';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: SALON_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

/**
 * Formats an ISO timestamp date part in Asia/Kolkata, e.g. "Tue, 29 Dec 2026".
 */
export function formatIsoDateLong(iso: string): string {
  return formatDateLong(toIstDateString(iso));
}

/**
 * Formats a time range in Asia/Kolkata, e.g. "10:30 AM – 11:00 AM".
 */
export function formatTimeRangeIst(startIso: string, endIso: string): string {
  return `${formatTimeIst(startIso)} – ${formatTimeIst(endIso)}`;
}

/**
 * Returns an array of YYYY-MM-DD dates from today (inclusive) for `horizonDays` days.
 */
export function getBookingDates(horizonDays: number, todayIst: string = getTodayIst()): string[] {
  const count = Math.max(1, Math.min(60, horizonDays));
  return Array.from({ length: count }, (_, i) => addDays(todayIst, i));
}

/**
 * Returns "HH:MM" in 24-hour Asia/Kolkata time for an ISO string.
 */
export function isoToIstHHMM(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: SALON_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(iso));
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour === '24' ? '00' : hour}:${minute}`;
}
