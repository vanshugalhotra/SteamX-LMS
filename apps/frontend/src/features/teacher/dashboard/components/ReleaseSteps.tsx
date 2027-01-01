import { COURSE_THUMBNAILS, type CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { cn } from '@/lib/utils';

/** More blocks than this would be too thin to count. */
const MAX_BLOCKS = 20;

/** Lessons released, one block per lesson; a long course gets one bar. Decorative. */
export function ReleaseSteps({
  released,
  total,
  thumbnail,
}: {
  released: number;
  total: number;
  thumbnail: CourseThumbnailKey | undefined;
}) {
  const colour = thumbnail ? COURSE_THUMBNAILS[thumbnail].bar : 'bg-neutral-500';

  if (total > MAX_BLOCKS) {
    return (
      <span aria-hidden="true" className="block h-2 overflow-hidden rounded-full bg-neutral-200">
        <span
          className={cn('block h-full rounded-full', colour)}
          style={{ width: `${String(Math.min(100, (released / total) * 100))}%` }}
        />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="flex h-2 gap-1">
      {Array.from({ length: Math.max(total, 1) }, (_, index) => (
        <span
          key={index}
          className={cn('flex-1 rounded-full', index < released ? colour : 'bg-neutral-200')}
        />
      ))}
    </span>
  );
}
