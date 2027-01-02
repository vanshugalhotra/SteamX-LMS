import { Skeleton } from '@/components/ui/skeleton';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { courseThumbnailKey } from '@/components/course/course-thumbnails';
import { ErrorState } from '@/components/ui/error-state';
import { PATHS } from '@/lib/paths';
import { cn } from '@/lib/utils';
import { StudentCourseCards } from '../components/course/StudentCourseCards';
import { StudentDashboardGrades } from '../components/dashboard/StudentDashboardGrades';
import { StudentDashboardHero } from '../components/dashboard/StudentDashboardHero';
import { StudentDashboardToDo } from '../components/dashboard/StudentDashboardToDo';
import {
  useStudentDashboardAssignments,
  useStudentDashboardCourses,
  useStudentDashboardRecentGrades,
} from '../queries';
import { pageClass, sectionTitleClass } from '../components/student-styles';
import { usePageTitle } from '@/lib/use-page-title';

interface SectionContentProps<T> {
  data: T | undefined;
  error: unknown;
  /** Completes "We couldn't load …" and "Loading …". */
  name: string;
  onRetry: () => void;
  /** Keeps the error and the placeholder off the edge of a panel. */
  inPanel?: boolean;
  children: (data: T) => ReactNode;
}

/** Each section loads on its own. A failed background reload keeps what is already shown. */
function SectionContent<T>({
  data,
  error,
  name,
  onRetry,
  inPanel = false,
  children,
}: SectionContentProps<T>) {
  if (data !== undefined) return children(data);
  if (error) {
    return (
      <ErrorState
        error={error}
        context={`We couldn't load ${name}.`}
        onRetry={onRetry}
        className={inPanel ? 'm-4' : undefined}
      />
    );
  }
  return <Skeleton label={`Loading ${name}`} className={cn('h-32', inPanel && 'm-4')} />;
}

/** A section's title with a link to its page. */
function SectionHeader({
  id,
  to,
  linkLabel,
  inPanel = false,
  children,
}: {
  id: string;
  to: string;
  /** Read out after "See all". */
  linkLabel: string;
  inPanel?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3',
        inPanel && 'border-b border-border px-4 py-3',
      )}
    >
      <h2 id={id} className={sectionTitleClass}>
        {children}
      </h2>
      <Link
        to={to}
        className="shrink-0 rounded-sm text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        See all<span className="sr-only"> {linkLabel}</span>
      </Link>
    </div>
  );
}

const panelClass = 'min-w-0 overflow-hidden rounded-lg border border-border bg-white';

export function StudentDashboardPage() {
  usePageTitle('Dashboard');
  const courses = useStudentDashboardCourses();
  const assignments = useStudentDashboardAssignments();
  const grades = useStudentDashboardRecentGrades();
  const openCourses = courses.data?.filter(({ state }) => state !== 'ACCESS_ENDED');
  const toDoTotal = assignments.data?.total ?? 0;
  const thumbnails = new Map(
    courses.data?.map(({ deliveryId, courseId, courseThumbnail }) => [
      deliveryId,
      courseThumbnailKey({ id: courseId, thumbnail: courseThumbnail }),
    ]),
  );

  return (
    <section className={pageClass} aria-labelledby="student-dashboard-title">
      <StudentDashboardHero
        courses={courses.data}
        coursesPending={courses.isPending}
        assignments={assignments.data}
        assignmentsPending={assignments.isPending}
      />
      {/* Without an open course there is no work, and the banner says why. */}
      {openCourses?.length !== 0 && (
        <>
          <div className="grid min-w-0 gap-6 lg:grid-cols-2">
            <section aria-labelledby="student-to-do-title" className={panelClass}>
              <SectionHeader
                id="student-to-do-title"
                to={PATHS.student.assignments}
                linkLabel="assignments"
                inPanel
              >
                To do{toDoTotal > 0 && ` · ${toDoTotal.toLocaleString()}`}
              </SectionHeader>
              <SectionContent
                data={assignments.data}
                error={assignments.error}
                name="your assignments"
                onRetry={() => void assignments.refetch()}
                inPanel
              >
                {(data) => <StudentDashboardToDo data={data} thumbnails={thumbnails} />}
              </SectionContent>
            </section>
            <section aria-labelledby="student-grades-title" className={panelClass}>
              <SectionHeader
                id="student-grades-title"
                to={PATHS.student.grades}
                linkLabel="grades"
                inPanel
              >
                Latest grades
              </SectionHeader>
              <SectionContent
                data={grades.data}
                error={grades.error}
                name="your latest grades"
                onRetry={() => void grades.refetch()}
                inPanel
              >
                {(data) => <StudentDashboardGrades data={data} thumbnails={thumbnails} />}
              </SectionContent>
            </section>
          </div>
          <section aria-labelledby="student-courses-title" className="space-y-4">
            <SectionHeader
              id="student-courses-title"
              to={PATHS.student.courses}
              linkLabel="courses"
            >
              My courses
            </SectionHeader>
            <SectionContent
              data={openCourses}
              error={courses.error}
              name="your courses"
              onRetry={() => void courses.refetch()}
            >
              {(data) => <StudentCourseCards courses={data} headingLevel={3} />}
            </SectionContent>
          </section>
        </>
      )}
    </section>
  );
}
