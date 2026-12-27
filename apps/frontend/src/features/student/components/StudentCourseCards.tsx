/** The student's courses as cards, shared by the dashboard and the Courses page. */
import { useId } from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { Link } from 'react-router';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { getCourseAccent } from '@/lib/course-accent';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { getProgressPercentage } from '../model/course-progress';
import type { StudentDashboardCourse, StudentDashboardCourseState } from '../model/dashboard-types';
import type { StudentLearningCourse } from '../model/types';

const STATE_LABEL: Record<StudentDashboardCourseState, string> = {
  IN_PROGRESS: 'In progress',
  NOTHING_RELEASED: 'No lessons yet',
  UP_TO_DATE: 'Up to date',
  ACCESS_ENDED: 'Access ended',
};

const OPEN_STATES = ['IN_PROGRESS', 'NOTHING_RELEASED', 'UP_TO_DATE'] as const;

const actionClass =
  'relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-coral px-4 py-2 text-sm font-semibold text-brand-navy outline-none hover:brightness-95 focus-visible:ring-4 focus-visible:ring-ring/50';

/** `nextDueAt` is the earliest date only, so late work must not read as if all of it is late. */
function describeWork({ assignmentsToDo, nextDueAt }: StudentDashboardCourse) {
  const due = describeDueDate(nextDueAt);
  const isPast = nextDueAt !== null && new Date(nextDueAt) < new Date();
  const detail = assignmentsToDo > 1 && isPast ? `oldest was ${due.replace('Due', 'due')}` : due;
  return `${plural(assignmentsToDo, 'assignment')} to do · ${detail}`;
}

function CourseCard({
  course,
  details,
  isNext = false,
}: {
  course: StudentDashboardCourse;
  details: StudentLearningCourse | undefined;
  isNext?: boolean;
}) {
  const { courseTitle, deliveryId, nextLesson } = course;
  const ended = course.state === 'ACCESS_ENDED';
  // The dashboard sends no progress for ended courses; the course list still has it.
  const completed = ended ? (details?.completedLessons ?? 0) : course.completedLessons;
  const total = ended ? (details?.totalLessons ?? 0) : course.releasedLessons;
  const percent = ended ? getProgressPercentage(completed, total) : course.progressPercent;
  const action = completed === 0 ? 'Start' : 'Continue';

  return (
    <article
      className={cn(
        'relative isolate flex min-w-0 flex-col overflow-hidden rounded-3xl border border-gray-200 bg-white text-gray-900 shadow-sm',
        ended
          ? 'border-dashed bg-gray-50'
          : 'transition-shadow hover:shadow-lg motion-reduce:transition-none',
      )}
    >
      <div
        className={cn(
          'relative grid h-32 shrink-0 place-items-center overflow-hidden',
          getCourseAccent(course.courseId),
          ended && 'grayscale',
        )}
      >
        <span
          aria-hidden="true"
          className="absolute -bottom-8 -left-7 size-28 rounded-full bg-white/30"
        />
        <span
          aria-hidden="true"
          className="absolute -right-6 -top-8 size-24 rounded-full bg-white/25"
        />
        <BookOpen className="relative size-11" aria-hidden="true" />
        {isNext && (
          <span className="absolute left-4 top-4 rounded-full bg-brand-navy px-3 py-1 text-xs font-semibold text-white shadow-sm">
            Up next
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <h3 className="min-w-0 wrap-break-word text-base leading-snug font-semibold">
            {ended ? (
              courseTitle
            ) : (
              <Link
                to={PATHS.student.course(deliveryId)}
                className={cn(
                  stretchedLinkClass,
                  'after:rounded-3xl focus-visible:after:-outline-offset-2',
                )}
              >
                {courseTitle}
              </Link>
            )}
          </h3>
          <span
            className={cn(
              'shrink-0 rounded-full px-3 py-1 text-xs font-semibold',
              ended ? 'bg-gray-200 text-gray-700' : 'bg-teal-100 text-teal-900',
            )}
          >
            {STATE_LABEL[course.state]}
          </span>
        </div>
        {details?.course.description && (
          <p className="line-clamp-2 wrap-break-word text-[13px] text-gray-600">
            {details.course.description}
          </p>
        )}
        <p className="wrap-break-word text-xs font-medium text-gray-600">
          {[course.deliveryLabel, details?.academicYear].filter(Boolean).join(' · ')}
        </p>
        <div className="mt-auto space-y-3 pt-2">
          {course.state === 'NOTHING_RELEASED' && (
            <p className="text-sm text-gray-600">
              Your teacher hasn&apos;t released any lessons yet.
            </p>
          )}
          {total > 0 && (
            <div>
              <p className="mb-1.5 text-xs text-gray-600">
                {completed} of {total} released lessons done
              </p>
              <div
                role="progressbar"
                aria-label={`${courseTitle} progress`}
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 overflow-hidden rounded-full bg-gray-100"
              >
                <span
                  className={cn(
                    'block h-full rounded-full',
                    ended ? 'bg-gray-400' : 'bg-brand-teal',
                  )}
                  style={{ width: `${String(percent)}%` }}
                />
              </div>
            </div>
          )}
          {course.assignmentsToDo > 0 && (
            <p className="text-sm font-medium">{describeWork(course)}</p>
          )}
          {ended && <p className="text-sm text-gray-600">Ask your teacher.</p>}
        </div>
        {nextLesson && (
          <div className="flex min-w-0 items-center justify-between gap-3 border-t border-gray-200 pt-3">
            <span className="min-w-0 wrap-break-word text-xs text-gray-600">
              Next: {nextLesson.title}
            </span>
            <Link
              to={PATHS.student.lesson(deliveryId, nextLesson.lessonId)}
              aria-label={`${action} ${courseTitle}: ${nextLesson.title}`}
              className={actionClass}
            >
              {action}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </article>
  );
}

/** `details` adds the description, year and ended-course progress. Cards also work without it. */
export function StudentCourseCards({
  courses,
  details,
}: {
  courses: StudentDashboardCourse[];
  details?: StudentLearningCourse[];
}) {
  const endedHeadingId = useId();
  const detailsByDelivery = new Map(details?.map((item) => [item.deliveryId, item]));
  const open = OPEN_STATES.flatMap((state) => courses.filter((course) => course.state === state));
  const ended = courses.filter((course) => course.state === 'ACCESS_ENDED');

  if (courses.length === 0) {
    return (
      <div className="grid justify-items-center gap-3 rounded-3xl border border-dashed border-gray-200 px-6 py-12 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-yellow-100 text-gray-900">
          <BookOpen className="size-7" aria-hidden="true" />
        </span>
        <h3 className="text-lg font-semibold">You&apos;re not in any course yet</h3>
        <p className="text-sm text-gray-600">Ask your teacher to add you.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {open.length > 0 ? (
        <div className="grid min-w-0 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {open.map((course, index) => (
            <CourseCard
              key={course.deliveryId}
              course={course}
              details={detailsByDelivery.get(course.deliveryId)}
              isNext={index === 0 && course.state === 'IN_PROGRESS'}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-600">No open courses right now. Ask your teacher.</p>
      )}
      {ended.length > 0 && (
        <section aria-labelledby={endedHeadingId} className="space-y-3">
          <h3 id={endedHeadingId} className="text-base font-semibold">
            Access ended
          </h3>
          <div className="grid min-w-0 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {ended.map((course) => (
              <CourseCard
                key={course.deliveryId}
                course={course}
                details={detailsByDelivery.get(course.deliveryId)}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
