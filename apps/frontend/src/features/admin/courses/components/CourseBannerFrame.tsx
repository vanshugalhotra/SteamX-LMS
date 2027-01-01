import type { ReactNode } from 'react';
import { CourseCover } from '@/components/course/CourseCover';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { CourseStatusBadge } from '@/components/ui/CourseStatusBadge';
import { cn } from '@/lib/utils';
import type { CourseOutline } from '../model/types';

/** The cover of the course's card, so the page is recognisable as the course that was clicked. */
export function CourseBannerFrame({
  course,
  tips,
  children,
}: {
  course: CourseOutline['course'];
  /** Beside the status badge. */
  tips?: ReactNode;
  /** Totals and buttons, below the description. */
  children: ReactNode;
}) {
  const thumbnail = courseThumbnailKey(course);
  const isArchived = course.status === 'ARCHIVED';

  return (
    <header className="relative isolate overflow-hidden rounded-lg border border-border text-neutral-900">
      {/* Turned grey the same way as the cover, so the two always match. */}
      <div
        className={cn(
          'absolute inset-0 -z-20',
          COURSE_THUMBNAILS[thumbnail].sky,
          isArchived && 'grayscale',
        )}
        aria-hidden="true"
      />
      <div className="p-5 sm:p-6 xl:min-h-60 xl:max-w-3/5 xl:p-8 xl:pb-12">
        <div className="flex items-center gap-1">
          <span className="inline-flex rounded-sm bg-white">
            <CourseStatusBadge status={course.status} />
          </span>
          {tips}
        </div>
        <h1 className="mt-3 wrap-anywhere text-xl font-semibold sm:text-2xl">{course.title}</h1>
        <p className="mt-1 line-clamp-3 max-w-2xl wrap-anywhere text-sm text-neutral-800">
          {course.description?.length ? course.description : 'No description added'}
        </p>
        {children}
      </div>
      {/* Below the text until there is room for both side by side. */}
      <CourseCover
        thumbnail={thumbnail}
        muted={isArchived}
        scene="banner"
        className="h-32 xl:absolute xl:inset-x-0 xl:bottom-0 xl:-z-10 xl:h-52"
      />
    </header>
  );
}
