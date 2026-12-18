import {
  useAllStudentCourses,
  useStudentDashboardAssignments,
  useStudentDashboardCourses,
  useStudentDashboardRecentGrades,
} from '../queries';
import {
  StudentDashboardCourses,
  StudentDashboardHero,
  StudentDashboardOverview,
  StudentDashboardSummaryCards,
} from '../components/StudentDashboardWidgets';

export function StudentDashboardPage() {
  const coursesQuery = useStudentDashboardCourses();
  const courseDetailsQuery = useAllStudentCourses();
  const assignmentsQuery = useStudentDashboardAssignments();
  const gradesQuery = useStudentDashboardRecentGrades();
  const courses = coursesQuery.data;
  const assignments = assignmentsQuery.data;
  const grades = gradesQuery.data;

  return (
    <section
      className="mx-auto w-full max-w-360 space-y-6"
      aria-labelledby="student-dashboard-title"
    >
      <h1
        id="student-dashboard-title"
        tabIndex={-1}
        className="text-[22px] font-semibold text-brand-navy sm:text-2xl"
      >
        Dashboard
      </h1>
      <StudentDashboardHero
        courses={courses}
        isPending={coursesQuery.isPending}
        isError={coursesQuery.isError}
      />
      <StudentDashboardSummaryCards
        assignments={assignments}
        assignmentsError={assignmentsQuery.error}
        onRetryAssignments={() => void assignmentsQuery.refetch()}
        grades={grades}
        gradesError={gradesQuery.error}
        onRetryGrades={() => void gradesQuery.refetch()}
      />
      <StudentDashboardCourses
        courses={courses}
        isPending={coursesQuery.isPending}
        isError={coursesQuery.isError}
        error={coursesQuery.error}
        onRetry={() => void coursesQuery.refetch()}
        details={courseDetailsQuery.data}
        detailsPending={courseDetailsQuery.isPending}
        detailsError={courseDetailsQuery.isError ? courseDetailsQuery.error : undefined}
        onRetryDetails={() => void courseDetailsQuery.refetch()}
      />
      <StudentDashboardOverview
        assignments={assignments}
        assignmentsError={assignmentsQuery.error}
        onRetryAssignments={() => void assignmentsQuery.refetch()}
        grades={grades}
        gradesError={gradesQuery.error}
        onRetryGrades={() => void gradesQuery.refetch()}
        courses={courses}
        coursesError={coursesQuery.error}
        onRetryCourses={() => void coursesQuery.refetch()}
      />
    </section>
  );
}
