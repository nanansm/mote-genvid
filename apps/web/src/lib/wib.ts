import { fromZonedTime, toZonedTime, formatInTimeZone } from 'date-fns-tz';

const WIB = 'Asia/Jakarta';

/**
 * Convert a WIB wall-clock (e.g. "2025-06-01T14:30:00") to a UTC Date.
 * Input may be a string ("yyyy-MM-ddTHH:mm") or a Date interpreted in WIB.
 */
export function wibToUtc(wibInput: string | Date): Date {
  return fromZonedTime(wibInput, WIB);
}

/**
 * Convert a UTC Date back to a WIB wall-clock Date (with timezone offset
 * baked out — only the "what does the clock in Jakarta read" matters).
 */
export function utcToWibClock(utc: Date): Date {
  return toZonedTime(utc, WIB);
}

export function formatWib(date: Date | string, pattern = 'd MMM yyyy, HH:mm'): string {
  return `${formatInTimeZone(date, WIB, pattern)} WIB`;
}

/**
 * Validate that a scheduled time is between now+5min and now+3days.
 * Returns an Indonesian error message if invalid, else null.
 */
export function validateScheduleWindow(scheduledUtc: Date): string | null {
  const now = Date.now();
  const t = scheduledUtc.getTime();
  if (t < now + 5 * 60 * 1000) {
    return 'Jadwal harus minimal 5 menit dari sekarang';
  }
  if (t > now + 3 * 24 * 60 * 60 * 1000) {
    return 'Jadwal maksimal 3 hari ke depan';
  }
  return null;
}
