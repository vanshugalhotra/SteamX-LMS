import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { plural } from '@/lib/plural';
import { StudentCourseCards } from '../components/course/StudentCourseCards';
import { StudentPageBanner } from '../components/StudentPageBanner';
import type { StudentDashboardCourse } from '../model/dashboard-types';
import { useAllStudentCourses, useStudentDashboardCourses } from '../queries';
import { courseGridClass, pageClass } from '../components/student-styles';
import { usePageTitle } from '@/lib/use-page-title';

const TIPS = [
  'You see only the lessons your teacher has released.',
  'Is something missing, or does it say “Access ended”? Ask your teacher. Your work is kept.',
  'Your name and STEAMX ID appear on PDFs and videos, so don’t share them.',
];

function describeCourses(courses: StudentDashboardCourse[]) {
  const open = courses.filter(({ state }) => state !== 'ACCESS_ENDED');
  const released = open.reduce((sum, course) => sum + course.releasedLessons, 0);
  if (released === 0) return 'Your lessons show here when your teacher releases them.';
  const done = open.reduce((sum, course) => sum + course.completedLessons, 0);
  return `${plural(open.length, 'course')}, ${String(done)} of ${plural(released, 'lesson')} done`;
}

export function StudentCoursesPage() {
  usePageTitle('Courses');
  const coursesQuery = useStudentDashboardCourses();
  const detailsQuery = useAllStudentCourses();

  return (
    <section className={pageClass} aria-labelledby="student-courses-title">
      <StudentPageBanner
        scene="courses"
        titleId="student-courses-title"
        title="Courses"
        tips={TIPS}
      >
        {coursesQuery.data && describeCourses(coursesQuery.data)}
      </StudentPageBanner>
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
            <Skeleton key={item} className="min-h-72" />
          ))}
        </div>
      )}
    </section>
  );
}
