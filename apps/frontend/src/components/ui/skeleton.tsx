import { cn } from '@/lib/utils';

/** Grey placeholder block for content that is loading. Size it with className.
 * Pass a `label` such as "Loading course" when no element around it announces the loading. */
export function Skeleton({ label, className }: { label?: string; className?: string }) {
  return (
    <div
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(
        'animate-pulse rounded-lg bg-neutral-200 motion-reduce:animate-none',
        className,
      )}
    />
  );
}
