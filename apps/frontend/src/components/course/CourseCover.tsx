import { cn } from '@/lib/utils';
import { COURSE_THUMBNAILS, type CourseThumbnailKey } from './course-thumbnails';
import { THUMBNAIL_ART } from './thumbnail-art';

interface CourseCoverProps {
  /** From `courseThumbnailKey(course)`, so a course looks the same on every page. */
  thumbnail: CourseThumbnailKey;
  /** Greyed out, e.g. for an archived course. */
  muted?: boolean;
  /** Set the height here; the width fills the parent. */
  className?: string;
}

/** The thumbnail of a course. Decorative: always show the course title next to it. */
export function CourseCover({ thumbnail, muted = false, className }: CourseCoverProps) {
  const { sky, hill, solid } = COURSE_THUMBNAILS[thumbnail];
  const Art = THUMBNAIL_ART[thumbnail];

  return (
    <svg
      viewBox="0 0 800 128"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={cn('block h-32 w-full', sky, muted && 'grayscale', className)}
    >
      <g className={hill}>
        <ellipse cx="210" cy="152" rx="230" ry="62" />
        <ellipse cx="600" cy="156" rx="240" ry="78" />
      </g>
      <rect y="116" width="800" height="12" className={solid} />
      <Art solid={solid} />
    </svg>
  );
}
