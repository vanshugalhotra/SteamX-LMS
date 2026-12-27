/** Top of the dashboard: greets the student and offers the one thing to do next. */
import type { ReactNode } from 'react';
import { ArrowRight, ClipboardList } from 'lucide-react';
import { Link } from 'react-router';
import studentHero from '@/assets/student-hero.webp';
import { useSession } from '@/features/auth/queries';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import type { StudentDashboardAssignments, StudentDashboardCourse } from '../model/dashboard-types';

function NextStepLink({
  to,
  leading,
  hint,
  title,
  detail,
}: {
  to: string;
  leading: ReactNode;
  hint: string;
  title: string;
  detail?: string;
}) {
  return (
    <Link
      to={to}
      className="mt-5 inline-flex max-w-full items-center gap-3.5 rounded-[26px] bg-white py-2 pr-2 pl-2.5 shadow-lg outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-4 focus-visible:ring-ring/60 motion-reduce:transition-none"
    >
      <span className="relative grid size-12.5 shrink-0 place-items-center">{leading}</span>{' '}
      <span className="grid min-w-0 pr-1.5 leading-snug">
        <span className="text-[11.5px] font-medium text-gray-600">{hint}</span>{' '}
        <strong className="wrap-break-word text-[15px]">{title}</strong>{' '}
        {detail && <span className="wrap-break-word text-xs text-gray-600">{detail}</span>}
      </span>
      <span className="grid size-10.5 shrink-0 place-items-center rounded-full bg-brand-coral">
        <ArrowRight className="size-5" aria-hidden="true" />
      </span>
    </Link>
  );
}

function ProgressRing({ percent }: { percent: number }) {
  return (
    <>
      <svg className="absolute inset-0 size-12.5 -rotate-90" viewBox="0 0 50 50" aria-hidden="true">
        <circle cx="25" cy="25" r="21" fill="none" stroke="#f5f5f5" strokeWidth="5" />
        <circle
          cx="25"
          cy="25"
          r="21"
          fill="none"
          stroke="#ff6955"
          strokeWidth="5"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray={`${String(percent)} 200`}
        />
      </svg>
      <strong className="text-xs">{percent}%</strong>
    </>
  );
}

function Message({ children, showCourses = false }: { children: string; showCourses?: boolean }) {
  return (
    <>
      <p className="mt-3 max-w-lg text-sm font-medium">{children}</p>
      {showCourses && (
        <Link
          to={PATHS.student.courses}
          className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold outline-none hover:bg-gray-50 focus-visible:ring-4 focus-visible:ring-ring/50"
        >
          See my courses
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </>
  );
}

function CourseLink({ course }: { course: StudentDashboardCourse }) {
  const { completedLessons, courseTitle, deliveryId, nextLesson, progressPercent } = course;
  const leading = <ProgressRing percent={progressPercent} />;
  if (!nextLesson) {
    return (
      <NextStepLink
        to={PATHS.student.course(deliveryId)}
        leading={leading}
        hint="Continue where you left off"
        title={courseTitle}
      />
    );
  }
  return (
    <NextStepLink
      to={PATHS.student.lesson(deliveryId, nextLesson.lessonId)}
      leading={leading}
      hint={completedLessons === 0 ? 'Start your first lesson' : 'Continue with your next lesson'}
      title={nextLesson.title}
      detail={courseTitle}
    />
  );
}

interface NextStepProps {
  courses: StudentDashboardCourse[];
  assignments: StudentDashboardAssignments | undefined;
  assignmentsPending: boolean;
}

function NextStep({ courses, assignments, assignmentsPending }: NextStepProps) {
  if (courses.length === 0) {
    return <Message>You&apos;re not in any course yet. Ask your teacher to add you.</Message>;
  }
  const openCourses = courses.filter(({ state }) => state !== 'ACCESS_ENDED');
  if (openCourses.length === 0) {
    return <Message showCourses>Access to your courses has ended. Ask your teacher.</Message>;
  }
  // The API sends the last used course first.
  const current = openCourses.find(({ state }) => state === 'IN_PROGRESS');
  if (current) return <CourseLink course={current} />;

  // Wait for the list, or "up to date" would flash before the next assignment.
  if (assignmentsPending) return <Loading />;
  const assignment = assignments?.items.at(0);
  if (assignment) {
    return (
      <NextStepLink
        to={PATHS.student.assignment(assignment.deliveryId, assignment.assignmentId)}
        leading={<ClipboardList className="size-6" aria-hidden="true" />}
        hint="Next assignment"
        title={assignment.title}
        detail={describeDueDate(assignment.dueAt)}
      />
    );
  }
  if (openCourses.every(({ state }) => state === 'NOTHING_RELEASED')) {
    return <Message>Your teacher hasn&apos;t released any lessons yet.</Message>;
  }
  return (
    <Message showCourses>
      You&apos;ve done all released lessons. Your teacher may release more.
    </Message>
  );
}

function Loading() {
  return (
    <p role="status" className="mt-3 text-sm font-medium">
      Loading your next step…
    </p>
  );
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

  return (
    <section
      aria-labelledby="student-welcome-title"
      className="relative mt-3.5 flex flex-col justify-center rounded-[22px] bg-brand-teal px-5 py-6 text-brand-navy sm:min-h-56 sm:rounded-[28px] sm:px-9"
    >
      <div className="relative z-10 w-full min-w-0 max-w-2xl sm:max-lg:pr-44 lg:max-w-[calc(100%-250px)]">
        <h2
          id="student-welcome-title"
          className="text-[22px] leading-tight font-semibold sm:text-[26px]"
        >
          Welcome back{firstName ? `, ${firstName}` : ''}
        </h2>
        {coursesPending && <Loading />}
        {courses && (
          <NextStep
            courses={courses}
            assignments={assignments}
            assignmentsPending={assignmentsPending}
          />
        )}
      </div>
      {/* Hidden on a phone, so the to-do list is near the top. */}
      <img
        src={studentHero}
        alt=""
        width={620}
        height={652}
        className="pointer-events-none absolute right-6 bottom-0 h-44 w-auto opacity-90 max-sm:hidden lg:right-8 lg:h-52 xl:right-12"
      />
    </section>
  );
}
