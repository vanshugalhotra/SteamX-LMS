import { cn } from '@/lib/utils';

interface ProgressBarProps {
  /** Read by screen readers, e.g. "Upload progress". */
  label: string;
  value: number;
  max?: number;
  /** Spacing and the colour of the empty part. */
  className?: string;
  /** Colour of the filled part. */
  barClass?: string;
}

export function ProgressBar({ label, value, max = 100, className, barClass }: ProgressBarProps) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn('h-2 overflow-hidden rounded-full bg-neutral-200', className)}
    >
      <div
        className={cn(
          'h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none',
          barClass,
        )}
        style={{ width: `${String((value / max) * 100)}%` }}
      />
    </div>
  );
}
