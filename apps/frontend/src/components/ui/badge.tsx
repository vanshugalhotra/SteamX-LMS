import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral: 'bg-neutral-100 text-neutral-700',
        success: 'bg-success-tint text-success-ink',
        warning: 'bg-warning-tint text-warning-ink',
        danger: 'bg-danger-tint text-danger-ink',
        info: 'bg-info-tint text-info-ink',
        accent: 'bg-accent-tint text-accent-ink',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;
type BadgeProps = VariantProps<typeof badgeVariants> & { className?: string; children: ReactNode };

export function Badge({ variant, className, children }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)}>{children}</span>;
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
    <Badge variant={STATUS_VARIANT[status]} className={className}>
      {status}
    </Badge>
  );
}
