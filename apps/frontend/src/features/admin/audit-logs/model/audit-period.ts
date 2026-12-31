/** The period filter. The URL holds its name, so a link to "Last 7 days" stays up to date. */
import { formatDate } from '@/lib/date-helper';

export const PERIODS = [
  { value: 'ANY', label: 'Any time' },
  { value: 'TODAY', label: 'Today', days: 1 },
  { value: 'WEEK', label: 'Last 7 days', days: 7 },
  { value: 'MONTH', label: 'Last 30 days', days: 30 },
  { value: 'CUSTOM', label: 'Custom dates' },
] as const;

export type Period = (typeof PERIODS)[number]['value'];

/** First and last day (YYYY-MM-DD) of a ready-made period, both included. Empty for no limits. */
export function periodDays(period: Period, now = new Date()): { from: string; to: string } {
  const option = PERIODS.find(({ value }) => value === period);
  if (!option || !('days' in option)) return { from: '', to: '' };
  const first = new Date(now);
  first.setDate(first.getDate() - option.days + 1);
  return { from: toDay(first), to: toDay(now) };
}

/** Local, because the list shows times in the admin's own time zone. "en-CA" writes YYYY-MM-DD. */
function toDay(date: Date) {
  return formatDate(date.toISOString(), 'en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}
