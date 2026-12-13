import { useEffect, useState } from 'react';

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
      <span
        aria-hidden="true"
        className="grid h-12 w-11 shrink-0 grid-rows-[16px_3px_1fr] overflow-hidden rounded-xl border border-gray-200 bg-white text-center shadow-sm"
      >
        <span className="bg-brand-navy text-[10px] leading-4 font-semibold text-white uppercase">
          {format(today, { month: 'short' })}
        </span>
        <span className="h-0.75 shrink-0 bg-spectrum-x" />
        <span className="grid flex-1 place-items-center text-[19px] leading-none font-bold text-brand-navy">
          {today.getDate()}
        </span>
      </span>
      <span className="hidden min-w-0 leading-tight sm:block">
        <span className="block text-xs font-semibold text-brand-navy">{weekday}</span>
        <span className="block truncate text-[11px] text-gray-600">{longDate}</span>
      </span>
    </time>
  );
}
