import { formatDate } from '@/lib/date-helper';

const DAY_MS = 86_400_000;

function startOfDay(date: Date) {
  return new Date(date).setHours(0, 0, 0, 0);
}

/**
 * "Due today, 3:05 PM", "Due in 5 days" or "Due 7 days ago". Never "overdue": late work is still
 * accepted.
 */
export function describeDueDate(dueAt: string | null, now = new Date()) {
  if (!dueAt) return 'No due date';
  const due = new Date(dueAt);
  // Calendar days between two local midnights; rounding absorbs daylight saving shifts.
  const days = Math.round((startOfDay(due) - startOfDay(now)) / DAY_MS);
  const time = formatDate(dueAt, undefined, { timeStyle: 'short' });
  if (days === 0) return `Due today, ${time}`;
  if (days === 1) return `Due tomorrow, ${time}`;
  if (days === -1) return `Due yesterday, ${time}`;
  return days > 0 ? `Due in ${String(days)} days` : `Due ${String(-days)} days ago`;
}

export function isDueWithinWeek(dueAt: string | null, now = new Date()) {
  if (!dueAt) return false;
  const wait = new Date(dueAt).getTime() - now.getTime();
  return wait >= 0 && wait <= 7 * DAY_MS;
}

/** Value of a datetime-local input, in local time. */
export function toDateTimeLocal(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function fromDateTimeLocal(value: string) {
  return value ? new Date(value).toISOString() : null;
}
