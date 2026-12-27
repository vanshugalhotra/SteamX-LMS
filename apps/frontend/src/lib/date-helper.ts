export function formatDate(
  date: string,
  locales?: Intl.LocalesArgument,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' },
): string {
  return new Intl.DateTimeFormat(locales, options).format(new Date(date));
}

/** For example "Dec 25, 2026, 3:05 PM". Returns the input unchanged if it is not a date. */
export function formatDateTime(value: string): string {
  return Number.isNaN(new Date(value).getTime())
    ? value
    : formatDate(value, undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * For example "25 Dec 2026", from a date without a time (YYYY-MM-DD), read as local midnight.
 * Returns other input unchanged.
 */
export function formatDayMonthYear(value: string): string {
  const dateTime = `${value}T00:00:00`;
  return Number.isNaN(new Date(dateTime).getTime())
    ? value
    : formatDate(dateTime, 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** For example "25 Dec, 3:05 pm" (en-IN, no year). */
export function formatDayMonthTime(date: string): string {
  return formatDate(date, 'en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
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
