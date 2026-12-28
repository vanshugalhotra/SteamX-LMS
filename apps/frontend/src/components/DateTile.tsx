import { cn } from '@/lib/utils';

/** A small calendar page: month on top, day below. Decorative, so say the date in text too. */
export function DateTile({ date, overdue = false }: { date: Date; overdue?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="grid h-12 w-11 shrink-0 grid-rows-[16px_1fr] overflow-hidden rounded-lg border border-border bg-white text-center"
    >
      <span
        className={cn(
          'text-xs leading-4 font-medium',
          overdue ? 'bg-danger text-white' : 'bg-secondary text-secondary-foreground',
        )}
      >
        {date.toLocaleDateString('en-GB', { month: 'short' })}
      </span>
      <span className="grid place-items-center text-lg leading-none font-semibold text-neutral-900">
        {date.getDate()}
      </span>
    </span>
  );
}
