/** How many of the lessons that can be released to students are released. */
export function DeliveryStudentLessonProgress({
  released,
  total,
  compact = false,
}: {
  released: number;
  total: number;
  compact?: boolean;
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
          className="h-2 overflow-hidden rounded-full bg-neutral-100"
        >
          <div
            className="h-full rounded-full bg-teal-500 transition-[width]"
            style={{ width: `${String(progress)}%` }}
          />
        </div>
      )}
    </div>
  );
}
