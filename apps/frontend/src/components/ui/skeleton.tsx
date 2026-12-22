import { cn } from '@/lib/utils';

/** Grey placeholder block for content that is loading. Size it with className. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-lg bg-neutral-200 motion-reduce:animate-none',
        className,
      )}
    />
  );
}
