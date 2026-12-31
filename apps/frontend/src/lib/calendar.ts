/** Calendar maths on YYYY-MM-DD days. UTC inside, so no time zone can shift the day. */
import { addDays } from './india-date';

/** The same day of another month, or that month's last day when it is shorter. */
export function addMonths(day: string, months: number) {
  const [year, month, date] = day.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0));
  lastDay.setUTCDate(Math.min(date, lastDay.getUTCDate()));
  return lastDay.toISOString().slice(0, 10);
}

/** Six weeks from Monday that hold the whole month. Always six, so the calendar keeps its height. */
export function monthWeeks(day: string) {
  const first = `${day.slice(0, 7)}-01`;
  const monday = addDays(first, -((new Date(`${first}T00:00Z`).getUTCDay() + 6) % 7));
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, index) => addDays(monday, week * 7 + index)),
  );
}
