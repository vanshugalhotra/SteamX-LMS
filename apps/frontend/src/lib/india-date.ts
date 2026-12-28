/** Date-only maths (YYYY-MM-DD) for terms. UTC inside, so no time zone can shift the day. */

const DAY_MS = 86_400_000;

function toUtc(value: string) {
  return Date.parse(`${value}T00:00:00Z`);
}

function fromUtc(time: number) {
  return new Date(time).toISOString().slice(0, 10);
}

/** Terms start and end on India dates, whatever the admin's own time zone is. */
export function todayInIndia() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function addDays(value: string, days: number) {
  return fromUtc(toUtc(value) + days * DAY_MS);
}

/** The last day of a one-year term that starts on this date. */
export function oneYearTermEnd(startDate: string) {
  const end = new Date(toUtc(startDate));
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  return addDays(end.toISOString().slice(0, 10), -1);
}

export function daysBetween(from: string, to: string) {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}
