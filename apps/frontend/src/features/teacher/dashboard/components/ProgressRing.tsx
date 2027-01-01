import { COURSE_THUMBNAILS, type CourseThumbnailKey } from '@/components/course/course-thumbnails';

/** A share as a ring with the number inside. Decorative: the text beside it says the same. */
export function ProgressRing({
  percent,
  thumbnail,
}: {
  percent: number;
  thumbnail: CourseThumbnailKey | undefined;
}) {
  return (
    <span aria-hidden="true" className="relative grid size-16 shrink-0 place-items-center">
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
      <span className="text-sm font-semibold text-neutral-900">{percent}%</span>
    </span>
  );
}
