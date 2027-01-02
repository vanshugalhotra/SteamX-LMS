/**
 * Top of the course page: the picture of the course's card, so the page is recognisable as the course that
 * was clicked, then progress as stars and the one next step.
 */
import { ArrowRight, CircleCheck } from 'lucide-react';
import { CourseCover } from '@/components/course/CourseCover';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { getOutlineProgress } from '../../model/course-progress';
import type { StudentLearningCourse, StudentLearningOutline } from '../../model/types';
import { StudentStarProgress } from './StudentStarProgress';
import { pageTitleClass } from '../student-styles';

/** `details` adds the class, year and description. The banner also works without it. */
export function StudentCourseBanner({
  outline,
  details,
}: {
  outline: StudentLearningOutline;
  details: StudentLearningCourse | undefined;
}) {
  const { course, deliveryId, modules } = outline;
  const { lessons, completed, next } = getOutlineProgress(modules);
  const thumbnail = courseThumbnailKey(course);
  const { sky, bar } = COURSE_THUMBNAILS[thumbnail];
  const action = completed === 0 ? 'Start' : 'Continue';

  return (
    <header className="overflow-hidden rounded-lg border border-border bg-white text-neutral-900">
      <div className={cn('relative isolate', sky)}>
        <div className="p-4 sm:p-6 lg:min-h-44 lg:max-w-3/5">
          <h1 id="student-course-title" tabIndex={-1} className={pageTitleClass}>
            {course.title}
          </h1>
          {details && (
            <p className="mt-1 wrap-break-word text-sm font-medium">
              {details.label} · {details.academicYear}
            </p>
          )}
          {details?.course.description && (
            <p className="mt-3 max-w-[70ch] wrap-break-word text-sm">
              {details.course.description}
            </p>
          )}
        </div>
        {/* Below the text until there is room for both side by side. */}
        <CourseCover
          thumbnail={thumbnail}
          scene="banner"
          className="h-24 lg:absolute lg:inset-x-0 lg:bottom-0 lg:-z-10 lg:h-40"
        />
      </div>
      {lessons.length > 0 && (
        <div className="flex min-w-0 flex-col gap-4 p-4 sm:p-6 lg:flex-row lg:items-center lg:gap-8">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              {completed} of {lessons.length} released lessons done
            </p>
            <StudentStarProgress title={course.title} barClass={bar} modules={modules} />
          </div>
          <div className="min-w-0 border-border max-lg:border-t max-lg:pt-4 lg:w-80 lg:shrink-0 lg:border-l lg:pl-8">
            {next ? (
              <>
                <p className="text-xs font-medium text-neutral-600">
                  {completed === 0 ? 'Your first lesson' : 'Your next lesson'}
                </p>
                <p className="mt-0.5 line-clamp-2 wrap-break-word text-base font-semibold">
                  {next.title}
                </p>
                <ButtonLink
                  to={PATHS.student.lesson(deliveryId, next.id)}
                  aria-label={`${action}: ${next.title}`}
                  className="mt-3 w-full"
                >
                  {action}
                  <ArrowRight aria-hidden="true" />
                </ButtonLink>
              </>
            ) : (
              <p className="flex items-start gap-3 text-sm">
                <CircleCheck
                  className="size-5 shrink-0 text-teal-700"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  <strong className="block font-semibold">All released lessons done</strong>
                  Your teacher may release more.
                </span>
              </p>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
