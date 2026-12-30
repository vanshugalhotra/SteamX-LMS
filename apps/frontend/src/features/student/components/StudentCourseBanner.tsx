/** Top of the course page: which course, the one next step, and progress as stars. */
import { ArrowRight } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';
import { getOutlineProgress } from '../model/course-progress';
import type { StudentLearningCourse, StudentLearningOutline } from '../model/types';
import { StudentStarProgress } from './StudentStarProgress';
import { pageTitleClass } from './student-styles';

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
  const action = completed === 0 ? 'Start' : 'Continue';

  return (
    <div className="relative isolate overflow-hidden rounded-lg bg-teal-500 p-4 text-neutral-900 sm:p-6">
      {/* The circles of `BrandBackdrop`, drifting slowly. Still for people who ask for less motion. */}
      <span
        aria-hidden="true"
        className="absolute -top-12 -right-10 size-48 animate-drift rounded-full bg-coral-500 motion-reduce:animate-none"
      />
      <span
        aria-hidden="true"
        className="absolute top-14 right-28 size-24 animate-drift-back rounded-full bg-yellow-500 motion-reduce:animate-none max-sm:hidden"
      />
      <header className="relative">
        <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:gap-6">
          <div className="min-w-0 flex-1">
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
          {lessons.length > 0 && (
            <div className="flex min-w-0 flex-col justify-center border-neutral-900/20 max-lg:border-t max-lg:pt-4 lg:w-2/5 lg:shrink-0 lg:border-l lg:pl-6">
              {next ? (
                <>
                  <p className="text-xs font-medium">
                    {completed === 0 ? 'Your first lesson' : 'Your next lesson'}
                  </p>
                  <p className="mt-0.5 line-clamp-2 wrap-break-word text-base font-semibold">
                    {next.title}
                  </p>
                  <ButtonLink
                    to={PATHS.student.lesson(deliveryId, next.id)}
                    aria-label={`${action}: ${next.title}`}
                    className="mt-3 w-full bg-white/85 text-coral-700 hover:border-coral-700 hover:bg-white hover:text-coral-700"
                  >
                    {action}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </ButtonLink>
                </>
              ) : (
                <p className="text-sm font-medium">
                  All released lessons done. Your teacher may release more.
                </p>
              )}
            </div>
          )}
        </div>
        {lessons.length > 0 && (
          <div className="mt-4 border-t border-neutral-900/20 pt-3">
            <p className="text-sm font-medium">
              {completed} of {lessons.length} released lessons done
            </p>
            <StudentStarProgress title={course.title} modules={modules} />
          </div>
        )}
      </header>
    </div>
  );
}
