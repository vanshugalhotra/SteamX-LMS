import { cn } from '@/lib/utils';

/**
 * A soft wash of the course colour behind a header or card, so a page is not plain white. The parent
 * needs `relative isolate`.
 */
export function CourseTint({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('absolute inset-0 -z-10 rounded-[inherit] opacity-30', className)}
    />
  );
}
