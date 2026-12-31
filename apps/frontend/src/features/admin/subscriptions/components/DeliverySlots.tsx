import { cn } from '@/lib/utils';

const MAX_SLOTS = 6;

/** One block per delivery the school may run, or a single bar when they would not fit. */
export function DeliverySlots({
  used,
  max,
  barClass,
}: {
  used: number;
  max: number;
  barClass: string;
}) {
  if (max > MAX_SLOTS) {
    return (
      <span
        aria-hidden="true"
        className="h-2.5 w-28 shrink-0 overflow-hidden rounded-full bg-neutral-200"
      >
        <span
          className={cn('block h-full rounded-full', barClass)}
          style={{ width: `${String(Math.min(100, (used / max) * 100))}%` }}
        />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="flex shrink-0 gap-1">
      {Array.from({ length: max }, (_, index) => (
        <span
          key={index}
          className={cn('h-2.5 w-5 rounded-full', index < used ? barClass : 'bg-neutral-200')}
        />
      ))}
    </span>
  );
}
