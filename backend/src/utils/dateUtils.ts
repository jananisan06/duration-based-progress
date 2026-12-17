import { ValidationError } from '../types/errors';

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/**
 * Validates that a string is a strict YYYY-MM-DD calendar date (e.g., rejects 2026-02-30).
 */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_REGEX.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * Converts a valid YYYY-MM-DD string into a monotonic UTC day index.
 * Using day indices avoids DST shifts and timezone drift during date iteration.
 */
export function isoDateToDayIndex(isoDate: string): number {
  if (!isValidIsoDate(isoDate)) {
    throw new ValidationError(`Invalid ISO date "${isoDate}". Expected a valid YYYY-MM-DD date.`);
  }
  const [year, month, day] = isoDate.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

/**
 * Converts a UTC day index back into a YYYY-MM-DD string.
 */
export function dayIndexToIsoDate(dayIndex: number): string {
  const date = new Date(dayIndex * MS_PER_DAY);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the day of week (0 = Sunday .. 6 = Saturday) for a UTC day index.
 */
export function dayIndexToWeekday(dayIndex: number): number {
  // 1970-01-01 (dayIndex 0) was a Thursday (4)
  return (((dayIndex + 4) % 7) + 7) % 7;
}

/**
 * Validates an IANA timezone identifier.
 */
export function isValidTimezone(timezone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the current YYYY-MM-DD date in the specified IANA timezone.
 */
export function getCurrentDateInTimezone(timezone: string, referenceNow: Date = new Date()): string {
  const effectiveTimezone = isValidTimezone(timezone) ? timezone : 'UTC';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: effectiveTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(referenceNow);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;

  if (!year || !month || !day) {
    throw new Error(`Unable to format current date for timezone "${effectiveTimezone}"`);
  }

  return `${year}-${month}-${day}`;
}
