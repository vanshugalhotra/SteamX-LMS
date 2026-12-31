/** The course outline next to a lesson: course progress, and every module with its lessons. */
import { CourseTint } from '@/components/course/CourseTint';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { cn } from '@/lib/utils';
import { getOutlineProgress, getProgressPercentage } from '../model/course-progress';
import type { StudentLearningOutline as Outline } from '../model/types';
import { StudentCourseTree } from './StudentCourseTree';
import { sectionTitleClass } from './student-styles';

export function StudentLearningOutline({
  outline,
  currentLessonId,
}: {
  outline: Outline;
  currentLessonId: string;
}) {
  const { course, modules } = outline;
  const { sky, bar } = COURSE_THUMBNAILS[courseThumbnailKey(course)];
  const { lessons, completed } = getOutlineProgress(modules);
  const progress = getProgressPercentage(completed, lessons.length);

  return (
    <aside
      aria-label={`${course.title} course outline`}
      className="overflow-hidden rounded-lg border border-border bg-white"
    >
      <header className="relative isolate p-4 text-neutral-900">
        <CourseTint className={cn('opacity-50', sky)} />
        <h2 className={sectionTitleClass}>{course.title}</h2>
        <div
          role="progressbar"
          aria-label={`${course.title} progress`}
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-3 h-2.5 overflow-hidden rounded-full bg-white"
        >
          <span
            className={cn(
              'block h-full rounded-full transition-[width] motion-reduce:transition-none',
              bar,
            )}
            style={{ width: `${String(progress)}%` }}
          />
        </div>
        <p className="mt-2 text-xs font-medium">
          {completed === lessons.length
            ? 'All released lessons done. Your teacher may release more.'
            : `${String(completed)} of ${String(lessons.length)} released lessons done`}
        </p>
      </header>
      <StudentCourseTree outline={outline} currentLessonId={currentLessonId} />
    </aside>
  );
}
