import { cn } from '@/lib/utils';
import { COURSE_THUMBNAILS, type CourseThumbnailKey } from './course-thumbnails';
import { THUMBNAIL_ART } from './thumbnail-art';

// Both scenes are wider than the space they get, so only the sides are cut. The banner scene keeps
// the picture on the right and leaves room for text on the left.
const SCENES = {
  card: { viewBox: '0 0 800 128', preserveAspectRatio: 'xMidYMax slice' },
  banner: { viewBox: '-1200 0 1800 128', preserveAspectRatio: 'xMaxYMax slice' },
} as const;

interface CourseCoverProps {
  /** From `courseThumbnailKey(course)`, so a course looks the same on every page. */
  thumbnail: CourseThumbnailKey;
  /** Greyed out, e.g. for an archived course. */
  muted?: boolean;
  scene?: keyof typeof SCENES;
  /** Set the height here; the width fills the parent. */
  className?: string;
}

/** The thumbnail of a course. Decorative: always show the course title next to it. */
export function CourseCover({
  thumbnail,
  muted = false,
  scene = 'card',
  className,
}: CourseCoverProps) {
  const { sky, hill, solid } = COURSE_THUMBNAILS[thumbnail];
  const Art = THUMBNAIL_ART[thumbnail];

  return (
    <svg
      {...SCENES[scene]}
      aria-hidden="true"
      className={cn('block h-32 w-full', sky, muted && 'grayscale', className)}
    >
      <g className={hill}>
        <ellipse cx="-900" cy="156" rx="360" ry="58" />
        <ellipse cx="-330" cy="160" rx="370" ry="72" />
        <ellipse cx="210" cy="152" rx="230" ry="62" />
        <ellipse cx="600" cy="156" rx="240" ry="78" />
      </g>
      <rect x="-1200" y="116" width="2000" height="12" className={solid} />
      <Art solid={solid} />
    </svg>
  );
}
