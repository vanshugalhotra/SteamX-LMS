import { CourseCover } from '@/components/course/CourseCover';
import type { CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import type { ContentStatus } from '@/lib/content-status';
import { cn } from '@/lib/utils';

interface CourseCardContentProps {
  title: string;
  description: string | null;
  thumbnail: CourseThumbnailKey;
  status: ContentStatus;
}

/** Cover, title and description of a course card. The form shows the same thing as its preview. */
export function CourseCardContent({
  title,
  description,
  thumbnail,
  status,
}: CourseCardContentProps) {
  return (
    <>
      <div className="relative overflow-hidden">
        <CourseCover
          thumbnail={thumbnail}
          muted={status === 'ARCHIVED'}
          className="h-36 transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none"
        />
        <span className="absolute top-3 left-3 flex rounded-sm bg-white">
          <CourseStatusBadge status={status} />
        </span>
      </div>
      <div className="flex-1 px-5 pt-4 pb-5">
        <h2 className="line-clamp-2 wrap-anywhere text-lg leading-snug font-semibold">{title}</h2>
        <p
          className={cn(
            'mt-1 line-clamp-2 wrap-anywhere text-sm',
            description ? 'text-neutral-600' : 'text-neutral-500',
          )}
        >
          {description ?? 'No description added'}
        </p>
      </div>
    </>
  );
}
