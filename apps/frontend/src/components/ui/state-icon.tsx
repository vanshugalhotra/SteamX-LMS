import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Round icon above an empty or error message, with three dots in the category colours. */
export function StateIcon({
  icon: Icon,
  className = 'bg-primary-tint text-primary-dark',
  plain = false,
}: {
  icon: LucideIcon;
  /** Colours of the circle. */
  className?: string;
  /** Without the dots, for errors and small panels. */
  plain?: boolean;
}) {
  return (
    <span aria-hidden="true" className={cn('relative inline-flex', !plain && 'mx-6')}>
      <span className={cn('grid size-14 place-items-center rounded-full', className)}>
        <Icon className="size-6" strokeWidth={1.75} />
      </span>
      {!plain && (
        <>
          <span className="absolute top-1 -left-4 size-2 rounded-full bg-yellow-500" />
          <span className="absolute -top-1 -right-3 size-2.5 rounded-full bg-coral-500" />
          <span className="absolute -right-5 bottom-3 size-1.5 rounded-full bg-teal-500" />
        </>
      )}
    </span>
  );
}
