import { PageTips } from '@/components/ui/page-tips';
import { ErrorState } from '@/components/ui/error-state';
import { StudentCourseCards } from '../components/StudentCourseCards';
import { useAllStudentCourses, useStudentDashboardCourses } from '../queries';
import {
  courseGridClass,
  loadingClass,
  pageClass,
  pageTitleClass,
} from '../components/student-styles';

const TIPS = [
  'You see only the lessons your teacher has released.',
  'Is something missing, or does it say “Access ended”? Ask your teacher. Your work is kept.',
  'Your name and SteamX ID appear on PDFs and videos, so don’t share them.',
];

export function StudentCoursesPage() {
  const coursesQuery = useStudentDashboardCourses();
  const detailsQuery = useAllStudentCourses();

  return (
    <section className={pageClass} aria-labelledby="student-courses-title">
      <header>
        <div className="flex items-center gap-1">
          <h1 id="student-courses-title" tabIndex={-1} className={pageTitleClass}>
            Courses
          </h1>
          <PageTips tips={TIPS} />
        </div>
        <p className="mt-1 text-sm text-neutral-600">
          Open a course or carry on where you stopped.
        </p>
      </header>
      {coursesQuery.data ? (
        <StudentCourseCards
          courses={coursesQuery.data}
          details={detailsQuery.data}
          headingLevel={2}
        />
      ) : coursesQuery.isError ? (
        <ErrorState
          error={coursesQuery.error}
          context="We couldn't load your courses."
          onRetry={() => void coursesQuery.refetch()}
        />
      ) : (
        <div
          role="status"
          aria-label="Loading your courses"
          aria-busy="true"
          className={courseGridClass}
        >
          {[0, 1, 2].map((item) => (
            <div key={item} aria-hidden="true" className={`${loadingClass} min-h-96`} />
          ))}
        </div>
      )}
    </section>
  );
}
