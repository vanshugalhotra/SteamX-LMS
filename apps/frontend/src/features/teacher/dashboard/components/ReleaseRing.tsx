import type { CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { COURSE_THUMBNAILS } from '@/components/course/course-thumbnails';

/** Share of lessons released, as a ring. Decorative: the text beside it says the same. */
export function ReleaseRing({
  released,
  total,
  thumbnail,
}: {
  released: number;
  total: number;
  thumbnail: CourseThumbnailKey | undefined;
}) {
  const percent = total === 0 ? 0 : Math.min(100, (released / total) * 100);
  return (
    <span aria-hidden="true" className="relative grid size-14 shrink-0 place-items-center">
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90 fill-none" strokeWidth="3.5">
        <circle cx="18" cy="18" r="16" className="stroke-neutral-200" />
        {percent > 0 && (
          <circle
            cx="18"
            cy="18"
            r="16"
            pathLength="100"
            strokeDasharray={`${String(percent)} 100`}
            strokeLinecap="round"
            className={thumbnail ? COURSE_THUMBNAILS[thumbnail].ring : 'stroke-neutral-500'}
          />
        )}
      </svg>
      <span className="text-xs font-semibold text-neutral-900">
        {released}/{total}
      </span>
    </span>
  );
}
