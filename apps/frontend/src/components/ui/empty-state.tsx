import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { StateIcon } from './state-icon';

interface EmptyStateProps {
  icon: LucideIcon;
  /** Colours of the icon circle. */
  iconClass?: string;
  /** Say what the page is for, e.g. "No students yet". */
  title: string;
  /** One level below the heading this sits under. */
  heading?: 'h2' | 'h3' | 'h4';
  description?: ReactNode;
  /** The next step, usually one Button or ButtonLink. */
  action?: ReactNode;
  /** For a panel or dialog that already has its own frame. */
  compact?: boolean;
  /** Without the cheerful dots, for errors and searches that found nothing. */
  plain?: boolean;
  className?: string;
}

export function EmptyState({
  icon,
  iconClass,
  title,
  heading: Heading = 'h3',
  description,
  action,
  compact = false,
  plain = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center px-6 text-center',
        compact ? 'py-8' : 'rounded-lg border border-border bg-white py-12',
        className,
      )}
    >
      <StateIcon icon={icon} className={iconClass} plain={compact || plain} />
      <Heading className="mt-4 text-base font-semibold">{title}</Heading>
      {description && <p className="mt-1 max-w-sm text-sm text-neutral-600">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
