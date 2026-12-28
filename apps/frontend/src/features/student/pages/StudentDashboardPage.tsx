import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ErrorState } from '@/components/ui/error-state';
import { PATHS } from '@/lib/paths';
import { StudentCourseCards } from '../components/StudentCourseCards';
import { StudentDashboardGrades } from '../components/StudentDashboardGrades';
import { StudentDashboardHero } from '../components/StudentDashboardHero';
import { StudentDashboardToDo } from '../components/StudentDashboardToDo';
import {
  useStudentDashboardAssignments,
  useStudentDashboardCourses,
  useStudentDashboardRecentGrades,
} from '../queries';
import { cardClass } from '@/components/ui/card-styles';
import {
  loadingClass,
  pageClass,
  pageTitleClass,
  sectionTitleClass,
} from '../components/student-styles';

interface SectionContentProps<T> {
  data: T | undefined;
  error: unknown;
  /** Completes "We couldn't load …" and "Loading …". */
  name: string;
  onRetry: () => void;
  children: (data: T) => ReactNode;
}

/** Each section loads on its own. A failed background reload keeps what is already shown. */
function SectionContent<T>({ data, error, name, onRetry, children }: SectionContentProps<T>) {
  if (data !== undefined) return children(data);
  if (error) {
    return (
      <ErrorState
        error={error}
        context={`We couldn't load ${name}.`}
        onRetry={onRetry}
        className="mt-4"
      />
    );
  }
  return (
    <div role="status" aria-label={`Loading ${name}`} className={`${loadingClass} mt-4 min-h-32`} />
  );
}

export function StudentDashboardPage() {
  const courses = useStudentDashboardCourses();
  const assignments = useStudentDashboardAssignments();
  const grades = useStudentDashboardRecentGrades();
  const openCourses = courses.data?.filter(({ state }) => state !== 'ACCESS_ENDED');
  const toDoTotal = assignments.data?.total ?? 0;

  return (
    <section className={pageClass} aria-labelledby="student-dashboard-title">
      <h1 id="student-dashboard-title" tabIndex={-1} className={pageTitleClass}>
        Dashboard
      </h1>
      <StudentDashboardHero
        courses={courses.data}
        coursesPending={courses.isPending}
        assignments={assignments.data}
        assignmentsPending={assignments.isPending}
      />
      {/* Without an open course there is no work, and the top block says why. */}
      {openCourses?.length !== 0 && (
        <>
          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <section aria-labelledby="student-to-do-title" className={`${cardClass} min-w-0`}>
              <h2 id="student-to-do-title" className={sectionTitleClass}>
                To do{toDoTotal > 0 && ` · ${toDoTotal.toLocaleString()}`}
              </h2>
              <SectionContent
                data={assignments.data}
                error={assignments.error}
                name="your assignments"
                onRetry={() => void assignments.refetch()}
              >
                {(data) => <StudentDashboardToDo data={data} />}
              </SectionContent>
            </section>
            <section aria-labelledby="student-grades-title" className={`${cardClass} min-w-0`}>
              <h2 id="student-grades-title" className={sectionTitleClass}>
                Latest grades
              </h2>
              <SectionContent
                data={grades.data}
                error={grades.error}
                name="your latest grades"
                onRetry={() => void grades.refetch()}
              >
                {(data) => <StudentDashboardGrades data={data} />}
              </SectionContent>
            </section>
          </div>
          <section aria-labelledby="student-courses-title" className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="student-courses-title" className={sectionTitleClass}>
                My courses
              </h2>
              <Link
                to={PATHS.student.courses}
                className="rounded-lg text-sm font-medium underline decoration-brand-coral decoration-2 underline-offset-4 outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
              >
                See all courses
              </Link>
            </div>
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
