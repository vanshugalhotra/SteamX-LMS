/**
 * One style for everyone, whatever language the browser is set to: "25 Dec 2026", "3:05 PM".
 * "en-IN" puts the day first and uses the 12-hour clock, but writes "pm" in small letters.
 */
export function formatDate(
  date: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' },
): string {
  return new Intl.DateTimeFormat('en-IN', options)
    .format(new Date(date))
    .replace(/[ap]m$/, (marker) => marker.toUpperCase());
}

/** For example "25 Dec 2026, 3:05 PM". Returns the input unchanged if it is not a date. */
export function formatDateTime(value: string): string {
  return Number.isNaN(new Date(value).getTime())
    ? value
    : formatDate(value, { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * For example "25 Dec 2026", from a date without a time (YYYY-MM-DD), read as local midnight.
 * Returns other input unchanged.
 */
export function formatDayMonthYear(value: string): string {
  const dateTime = `${value}T00:00:00`;
  return Number.isNaN(new Date(dateTime).getTime())
    ? value
    : formatDate(dateTime, { day: 'numeric', month: 'short', year: 'numeric' });
}

const DAY_MS = 86_400_000;

/** Calendar days between two local midnights, negative when `to` is earlier. */
export function calendarDaysBetween(from: Date, to: Date): number {
  const midnight = (date: Date) => new Date(date).setHours(0, 0, 0, 0);
  // Rounding absorbs daylight saving shifts.
  return Math.round((midnight(to) - midnight(from)) / DAY_MS);
}

/** "today", "yesterday" or "7 days ago". */
export function describeDaysAgo(value: string, now = new Date()): string {
  const days = calendarDaysBetween(new Date(value), now);
  if (days <= 0) return 'today';
  return days === 1 ? 'yesterday' : `${String(days)} days ago`;
}
