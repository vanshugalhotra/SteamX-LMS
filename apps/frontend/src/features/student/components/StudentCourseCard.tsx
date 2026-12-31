/**
 * One course as a card. The top has the picture and colour that teachers see for it too, and opens the
 * course. Below it are the two things a student comes for, each with its own link: the next lesson and
 * the work that is due.
 */
import type { ReactNode } from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { Link } from 'react-router';
import { CourseCover } from '@/components/course/CourseCover';
import { CourseTint } from '@/components/course/CourseTint';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { stretchedLinkClass } from '@/components/ui/stretched-link';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { getProgressPercentage } from '../model/course-progress';
import type { StudentDashboardCourse } from '../model/dashboard-types';
import type { StudentLearningCourse } from '../model/types';

const isPastDue = (dueAt: string | null) => dueAt !== null && new Date(dueAt) < new Date();

/** `nextDueAt` is the earliest date only, so late work must not read as if all of it is late. */
function describeDue({ assignmentsToDo, nextDueAt }: StudentDashboardCourse) {
  const due = describeDueDate(nextDueAt);
  return assignmentsToDo > 1 && isPastDue(nextDueAt)
    ? `Oldest was ${due.replace('Due', 'due')}`
    : due;
}

function CourseProgress({
  title,
  completed,
  total,
  percent,
  barClass,
}: {
  title: string;
  completed: number;
  total: number;
  percent: number;
  barClass: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <p className="text-neutral-800">
          {completed} of {total} released lessons done
        </p>
        <span
          aria-hidden="true"
          className="flex shrink-0 items-center gap-1 font-heading font-semibold text-neutral-900"
        >
          {/* The gold star that ends the progress bar on the course page. */}
          {completed === total && (
            <Star className="size-5 fill-yellow-500 text-secondary" strokeWidth={1.5} />
          )}
          {percent}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${title} progress`}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-2.5 overflow-hidden rounded-full bg-white"
      >
        <span
          className={cn('block h-full rounded-full', barClass)}
          style={{ width: `${String(percent)}%` }}
        />
      </div>
    </div>
  );
}

/** The two colours of a course that its rows use. */
interface CourseColors {
  sky: string;
  solid: string;
}

const NO_COLOR = 'fill-neutral-300';

/** A row below the coloured top. Without `to` it only says something and cannot be opened. */
function CourseRow({
  to,
  icon,
  tone,
  arrowClass,
  children,
}: {
  to?: string;
  icon: IconName;
  /** The second colour of the icon. */
  tone: string;
  arrowClass?: string;
  children: ReactNode;
}) {
  const className = 'flex min-h-16 min-w-0 items-center gap-3 rounded-lg px-2 py-2 text-sm';
  const content = (
    <>
      <PortalIcon name={icon} tone={tone} className="size-10 [&>svg]:size-8" />
      <span className="min-w-0 flex-1">{children}</span>
    </>
  );
  if (!to) return <div className={className}>{content}</div>;
  return (
    <Link
      to={to}
      className={cn(
        className,
        'group transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none',
      )}
    >
      {content}
      <span
        aria-hidden="true"
        className={cn('grid size-9 shrink-0 place-items-center rounded-full', arrowClass)}
      >
        <ArrowRight
          className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5"
          strokeWidth={2}
        />
      </span>
    </Link>
  );
}

const rowTitleClass = 'line-clamp-2 wrap-break-word font-semibold text-neutral-900';
const rowHintClass = 'block text-xs text-neutral-600';

function LessonRow({
  course,
  isNext,
  colors: { sky, solid },
}: {
  course: StudentDashboardCourse;
  isNext: boolean;
  colors: CourseColors;
}) {
  const { completedLessons, courseTitle, deliveryId, nextLesson, state } = course;

  if (nextLesson) {
    return (
      <CourseRow
        to={PATHS.student.lesson(deliveryId, nextLesson.lessonId)}
        icon="courses"
        tone={solid}
        // Navy, because blue clashes with most course colours.
        arrowClass={isNext ? 'bg-secondary text-secondary-foreground' : cn(sky, 'text-neutral-900')}
      >
        <span className={rowHintClass}>
          {completedLessons === 0 ? 'Start with' : 'Carry on with'}
        </span>{' '}
        <span className={rowTitleClass}>{nextLesson.title}</span>
        <span className="sr-only"> in {courseTitle}</span>
      </CourseRow>
    );
  }
  if (state === 'NOTHING_RELEASED') {
    return (
      <CourseRow icon="courses" tone={NO_COLOR}>
        <span className={rowTitleClass}>No lessons yet</span>
        <span className={rowHintClass}>Your teacher hasn&apos;t released any lessons yet.</span>
      </CourseRow>
    );
  }
  return (
    // The medal keeps its own gold.
    <CourseRow icon="grades" tone="fill-yellow-500">
      <span className={rowTitleClass}>All lessons done</span>
      <span className={rowHintClass}>Your teacher may release more.</span>
    </CourseRow>
  );
}

function AssignmentsRow({
  course,
  colors: { sky, solid },
}: {
  course: StudentDashboardCourse;
  colors: CourseColors;
}) {
  const { assignmentsToDo, courseTitle, deliveryId, nextDueAt } = course;

  if (assignmentsToDo === 0) {
    return (
      <CourseRow icon="assignments" tone={NO_COLOR}>
        <span className="text-neutral-600">No assignments to do</span>
      </CourseRow>
    );
  }
  return (
    <CourseRow
      // The Assignments page, showing only this course.
      to={`${PATHS.student.assignments}?course=${deliveryId}`}
      icon="assignments"
      tone={solid}
      arrowClass={cn(sky, 'text-neutral-900')}
    >
      <span className={rowTitleClass}>
        {plural(assignmentsToDo, 'assignment')} to do
        <span className="sr-only"> in {courseTitle}</span>
      </span>
      <span className={cn(rowHintClass, isPastDue(nextDueAt) && 'font-medium text-danger-ink')}>
        {describeDue(course)}
      </span>
    </CourseRow>
  );
}

/** `details` adds the year and the progress of an ended course. The card also works without it. */
export function StudentCourseCard({
  course,
  details,
  heading: Heading,
  isNext = false,
}: {
  course: StudentDashboardCourse;
  details: StudentLearningCourse | undefined;
  heading: 'h2' | 'h3' | 'h4';
  /** The one course to carry on with. Only its lesson gets the dark arrow. */
  isNext?: boolean;
}) {
  const { courseTitle, deliveryId } = course;
  const thumbnail = courseThumbnailKey({ id: course.courseId, thumbnail: course.courseThumbnail });
  const colors = COURSE_THUMBNAILS[thumbnail];
  const ended = course.state === 'ACCESS_ENDED';
  // The dashboard sends no progress for ended courses; the course list still has it.
  const completed = ended ? (details?.completedLessons ?? 0) : course.completedLessons;
  const total = ended ? (details?.totalLessons ?? 0) : course.releasedLessons;
  const percent = ended ? getProgressPercentage(completed, total) : course.progressPercent;

  return (
    <article
      className={cn(
        'flex min-w-0 flex-col rounded-lg border border-border bg-white',
        !ended && 'transition-colors hover:border-neutral-400 motion-reduce:transition-none',
      )}
    >
      <div className="group relative isolate flex flex-1 flex-col gap-4 rounded-t-lg p-4">
        <CourseTint className={cn('opacity-50', ended ? 'bg-neutral-200' : colors.sky)} />
        <div className="flex min-w-0 items-center gap-4">
          <CourseCover
            thumbnail={thumbnail}
            muted={ended}
            className="size-20 shrink-0 rounded-lg"
          />
          <div className="min-w-0 flex-1">
            <Heading
              title={courseTitle}
              className="line-clamp-2 wrap-break-word text-lg leading-snug font-semibold text-heading"
            >
              {ended ? (
                courseTitle
              ) : (
                <Link
                  to={PATHS.student.course(deliveryId)}
                  className={cn(
                    stretchedLinkClass,
                    'group-hover:underline group-hover:underline-offset-4 focus-visible:after:-outline-offset-2',
                  )}
                >
                  {courseTitle}
                </Link>
              )}
            </Heading>
            <p className="mt-0.5 wrap-break-word text-sm text-neutral-700">
              {[course.deliveryLabel, details?.academicYear].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>
        {total > 0 && (
          // At the bottom, so the bars of a row of cards line up.
          <div className="mt-auto">
            <CourseProgress
              title={courseTitle}
              completed={completed}
              total={total}
              percent={percent}
              barClass={ended ? 'bg-neutral-400' : colors.bar}
            />
          </div>
        )}
      </div>
      <div className="p-2">
        {ended ? (
          <CourseRow icon="resets" tone={NO_COLOR}>
            <span className={rowTitleClass}>Access ended</span>
            <span className={rowHintClass}>Ask your teacher. Your work is kept.</span>
          </CourseRow>
        ) : (
          <>
            <LessonRow course={course} isNext={isNext} colors={colors} />
            <AssignmentsRow course={course} colors={colors} />
          </>
        )}
      </div>
    </article>
  );
}
