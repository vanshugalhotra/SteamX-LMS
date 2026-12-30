import { cva, type VariantProps } from 'class-variance-authority';
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const alertVariants = cva('flex items-start gap-3 rounded-lg border px-4 py-3 text-sm', {
  variants: {
    variant: {
      error: 'border-danger/30 bg-danger-tint text-danger-ink',
      warning: 'border-warning/30 bg-warning-tint text-warning-ink',
      success: 'border-success/30 bg-success-tint text-success-ink',
      info: 'border-info/30 bg-info-tint text-info-ink',
    },
  },
  defaultVariants: { variant: 'error' },
});

type AlertVariant = NonNullable<VariantProps<typeof alertVariants>['variant']>;

const ICONS: Record<AlertVariant, LucideIcon> = {
  error: CircleAlert,
  warning: TriangleAlert,
  success: CircleCheck,
  info: Info,
};

type AlertProps = VariantProps<typeof alertVariants> & {
  className?: string;
  title?: string;
  /** Optional button on the right, e.g. Retry. */
  action?: ReactNode;
  children: ReactNode;
};

export function Alert({ variant, className, title, action, children }: AlertProps) {
  const tone = variant ?? 'error';
  const Icon = ICONS[tone];

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(alertVariants({ variant: tone }), className)}
    >
      <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {/* The button wraps below the text when there is no room beside it. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-48">
          {title && <p className="font-semibold">{title}</p>}
          <div>{children}</div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </div>
  );
}
