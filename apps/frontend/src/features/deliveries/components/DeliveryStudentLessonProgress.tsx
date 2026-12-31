import { cn } from '@/lib/utils';

/** How many of the lessons that can be released to students are released. */
export function DeliveryStudentLessonProgress({
  released,
  total,
  compact = false,
  barClass = 'bg-teal-500',
}: {
  released: number;
  total: number;
  compact?: boolean;
  /** Colour of the bar, e.g. the course's own. */
  barClass?: string;
}) {
  const progress = total === 0 ? 0 : Math.round((released / total) * 100);

  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <p className={compact ? 'text-xs text-neutral-600' : 'text-sm font-medium'}>
        {total === 0
          ? 'No lessons to release yet'
          : `${String(released)} of ${String(total)} ${compact ? 'lessons' : 'student lessons'} released`}
      </p>
      {total > 0 && (
        <div
          role="progressbar"
          aria-label="Student lesson release progress"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={released}
          className="h-2 overflow-hidden rounded-full bg-neutral-200"
        >
          <div
            className={cn('h-full rounded-full transition-[width]', barClass)}
            style={{ width: `${String(progress)}%` }}
          />
        </div>
      )}
    </div>
  );
}
