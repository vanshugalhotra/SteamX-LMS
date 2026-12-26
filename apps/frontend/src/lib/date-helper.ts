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

/** For example "Fri, Dec 25, 3:05 PM" (en-US, no year). */
export function formatWeekdayDateTime(date: string): string {
  return formatDate(date, 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}
