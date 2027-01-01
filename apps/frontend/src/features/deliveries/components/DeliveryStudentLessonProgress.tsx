import { ProgressBar } from '@/components/ui/progress-bar';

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
  return (
    <div className={compact ? 'space-y-2' : 'space-y-3'}>
      <p className={compact ? 'text-xs text-neutral-600' : 'text-sm font-medium'}>
        {total === 0
          ? 'No lessons to release yet'
          : `${String(released)} of ${String(total)} ${compact ? 'lessons' : 'student lessons'} released`}
      </p>
      {total > 0 && (
        <ProgressBar
          label="Student lesson release progress"
          value={released}
          max={total}
          barClass={barClass}
        />
      )}
    </div>
  );
}
