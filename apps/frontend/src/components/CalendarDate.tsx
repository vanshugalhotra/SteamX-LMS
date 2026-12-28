import { useEffect, useState } from 'react';
import { DateTile } from './DateTile';

const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
  date.toLocaleDateString('en-GB', options);

export function CalendarDate() {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => {
      setToday(new Date());
    }, 60_000);
    return () => {
      window.clearInterval(interval);
    };
  }, []);

  const weekday = format(today, { weekday: 'long' });
  const longDate = format(today, { day: 'numeric', month: 'long', year: 'numeric' });
  const isoDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');

  return (
    <time
      dateTime={isoDate}
      aria-label={`${weekday}, ${longDate}`}
      className="flex min-w-0 items-center gap-3"
    >
      <DateTile date={today} />
      <span className="hidden min-w-0 leading-tight sm:block">
        <span className="block text-sm font-medium text-neutral-900">{weekday}</span>
        <span className="block truncate text-xs text-neutral-600">{longDate}</span>
      </span>
    </time>
  );
}
