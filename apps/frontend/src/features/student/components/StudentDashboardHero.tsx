/** Top of the dashboard: greets the student and offers the one thing to do next. */
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { CourseCover } from '@/components/course/CourseCover';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { ButtonLink } from '@/components/ui/button-link';
import { useSession } from '@/features/auth/queries';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import type { StudentDashboardAssignments, StudentDashboardCourse } from '../model/dashboard-types';
import { StudentDueDate } from './StudentDueDate';
import { StudentWelcomeScene } from './StudentWelcomeScene';
import { loadingClass } from './student-styles';

function NextStep({
  to,
  picture,
  hint,
  title,
  detail,
  action,
  children,
}: {
  to: string;
  picture: ReactNode;
  hint: string;
  title: string;
  detail: string;
  action: string;
  /** Extra room between the text and the button, for the progress. */
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-center lg:gap-8">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        {picture}
        <div className="min-w-0">
          <p className="text-sm text-neutral-600">{hint}</p>
          <h2 className="line-clamp-2 wrap-break-word text-lg leading-snug font-semibold text-heading">
            {title}
          </h2>
          <p className="wrap-break-word text-sm text-neutral-600">{detail}</p>
        </div>
      </div>
      {children}
      <ButtonLink to={to} aria-label={`${action}: ${title}`} className="shrink-0 lg:min-w-36">
        {action}
        <ArrowRight aria-hidden="true" />
      </ButtonLink>
    </div>
  );
}

function CourseStep({ course }: { course: StudentDashboardCourse }) {
  const { completedLessons, courseTitle, deliveryId, nextLesson, releasedLessons } = course;
  const thumbnail = courseThumbnailKey({ id: course.courseId, thumbnail: course.courseThumbnail });
  const isFirst = completedLessons === 0;
  return (
    <NextStep
      to={
        nextLesson
          ? PATHS.student.lesson(deliveryId, nextLesson.lessonId)
          : PATHS.student.course(deliveryId)
      }
      picture={
        <CourseCover thumbnail={thumbnail} className="size-16 shrink-0 rounded-lg sm:size-20" />
      }
      hint={isFirst ? 'Your first lesson' : 'Carry on with'}
      title={nextLesson?.title ?? courseTitle}
      detail={nextLesson ? courseTitle : course.deliveryLabel}
      action={isFirst ? 'Start' : 'Continue'}
    >
      <div className="lg:w-56 lg:shrink-0">
        <p className="text-sm text-neutral-800">
          {completedLessons} of {releasedLessons} released lessons done
        </p>
        {/* The text above says the same. */}
        <div aria-hidden="true" className="mt-2 h-2.5 overflow-hidden rounded-full bg-neutral-200">
          <span
            className={cn('block h-full rounded-full', COURSE_THUMBNAILS[thumbnail].bar)}
            style={{ width: `${String(course.progressPercent)}%` }}
          />
        </div>
      </div>
    </NextStep>
  );
}

/** The sentence under the greeting, and the step it is about. */
function getNextStep(
  courses: StudentDashboardCourse[] | undefined,
  assignments: StudentDashboardAssignments | undefined,
  isPending: { courses: boolean; assignments: boolean },
): { sentence?: string; step?: ReactNode } {
  const loading = {
    step: (
      <div
        role="status"
        aria-label="Loading your next step"
        className={`${loadingClass} h-16 sm:h-20`}
      />
    ),
  };
  if (isPending.courses) return loading;
  // The courses section shows the error.
  if (!courses) return {};
  if (courses.length === 0) {
    return { sentence: "You're not in any course yet. Ask your teacher to add you." };
  }
  const openCourses = courses.filter(({ state }) => state !== 'ACCESS_ENDED');
  if (openCourses.length === 0) {
    return {
      sentence: 'Access to your courses has ended. Ask your teacher.',
      step: (
        <ButtonLink to={PATHS.student.courses} variant="secondary">
          See my courses
          <ArrowRight aria-hidden="true" />
        </ButtonLink>
      ),
    };
  }
  // The API sends the last used course first.
  const current = openCourses.find(({ state }) => state === 'IN_PROGRESS');
  if (current) {
    return {
      sentence:
        current.completedLessons === 0
          ? 'Your first lesson is ready.'
          : 'Ready for your next lesson?',
      step: <CourseStep course={current} />,
    };
  }

  // Wait for the list, or "all done" would flash before the next assignment.
  if (isPending.assignments) return loading;
  const nothingReleased = openCourses.every(({ state }) => state === 'NOTHING_RELEASED');
  const assignment = assignments?.items.at(0);
  if (assignment) {
    const { assignmentId, courseTitle, deliveryId, dueAt, status, title } = assignment;
    return {
      sentence: nothingReleased
        ? 'You have work to hand in.'
        : 'All lessons done. You still have work to hand in.',
      step: (
        <NextStep
          to={PATHS.student.assignment(deliveryId, assignmentId)}
          picture={<StudentDueDate dueAt={dueAt} overdue={status === 'OVERDUE'} />}
          hint="Your next assignment"
          title={title}
          detail={`${courseTitle} · ${describeDueDate(dueAt)}`}
          action="Open"
        />
      ),
    };
  }
  return {
    sentence: nothingReleased
      ? "Your teacher hasn't released any lessons yet."
      : "You've done all released lessons. Your teacher may release more.",
  };
}

export function StudentDashboardHero({
  courses,
  coursesPending,
  assignments,
  assignmentsPending,
}: {
  courses: StudentDashboardCourse[] | undefined;
  coursesPending: boolean;
  assignments: StudentDashboardAssignments | undefined;
  assignmentsPending: boolean;
}) {
  const firstName = useSession()?.name.trim().split(/\s+/)[0];
  const { sentence, step } = getNextStep(courses, assignments, {
    courses: coursesPending,
    assignments: assignmentsPending,
  });

  return (
    <header className="overflow-hidden rounded-lg border border-border bg-white">
      <div className="relative isolate bg-secondary text-secondary-foreground">
        <div className="p-4 sm:p-6 lg:flex lg:min-h-56 lg:max-w-1/2 lg:flex-col lg:justify-center lg:pb-14">
          <h1
            id="student-dashboard-title"
            tabIndex={-1}
            className="text-xl font-semibold wrap-break-word text-white sm:text-2xl"
          >
            Welcome back{firstName ? `, ${firstName}` : ''}
          </h1>
          {/* Keeps its height while loading, so the page does not jump. */}
          <p className="mt-2 min-h-6 text-base font-medium">{sentence}</p>
        </div>
        {/* Below the text until there is room for both side by side. */}
        <StudentWelcomeScene className="block h-44 w-full lg:absolute lg:inset-0 lg:-z-10 lg:h-full" />
      </div>
      {step && <div className="p-4 sm:p-6">{step}</div>}
    </header>
  );
}
