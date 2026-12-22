import { cn } from '@/lib/utils';

interface ProgressProps {
  /** 0 to 100. */
  value: number;
  /** Accessible name, e.g. "Course progress". */
  label: string;
  showValue?: boolean;
  className?: string;
}

/** Progress uses the accent colour: it is one of the guide's "highlight" moments. */
export function Progress({ value, label, showValue = false, className }: ProgressProps) {
  const percent = Math.round(Math.min(100, Math.max(0, value)));

  return (
    <div className={cn('flex items-center gap-3', className)}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 flex-1 overflow-hidden rounded-sm bg-neutral-200"
      >
        <div
          className="h-full rounded-sm bg-accent transition-[width] motion-reduce:transition-none"
          style={{ width: `${String(percent)}%` }}
        />
      </div>
      {showValue && (
        <span className="w-10 shrink-0 text-right text-sm text-neutral-600 tabular-nums">
          {percent}%
        </span>
      )}
    </div>
  );
}
