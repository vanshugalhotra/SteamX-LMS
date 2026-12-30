import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
  {
    variants: {
      variant: {
        neutral: 'bg-neutral-100 text-neutral-700 ring-neutral-300',
        success: 'bg-success-tint text-success-ink ring-success/25',
        warning: 'bg-warning-tint text-warning-ink ring-warning/25',
        danger: 'bg-danger-tint text-danger-ink ring-danger/25',
        info: 'bg-info-tint text-info-ink ring-info/25',
        accent: 'bg-accent-tint text-accent-ink ring-accent/25',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;
type BadgeProps = VariantProps<typeof badgeVariants> & {
  /** For the status of a record. Leave it out for tags such as "Teacher only" or "New". */
  dot?: boolean;
  className?: string;
  children: ReactNode;
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  // Hollow, so "off" also differs from "on" without the colour.
  neutral: 'border-[1.5px] border-neutral-500',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
  accent: 'bg-accent',
};

export function Badge({ variant, dot = false, className, children }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)}>
      {dot && (
        <span
          aria-hidden="true"
          className={cn('size-1.5 shrink-0 rounded-full', DOT_CLASSES[variant ?? 'neutral'])}
        />
      )}
      {children}
    </span>
  );
}

/** The guide's status words. Each one always gets the same badge, on every screen. */
export type Status = 'Active' | 'Inactive' | 'Draft' | 'Archived' | 'Published' | 'Expired';

const STATUS_VARIANT: Record<Status, BadgeVariant> = {
  Active: 'success',
  Published: 'success',
  Draft: 'warning',
  Expired: 'danger',
  Inactive: 'neutral',
  Archived: 'neutral',
};

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  return (
    <Badge dot variant={STATUS_VARIANT[status]} className={className}>
      {status}
    </Badge>
  );
}
