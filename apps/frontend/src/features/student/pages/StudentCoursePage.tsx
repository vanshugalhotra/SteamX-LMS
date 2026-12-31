import { useEffect } from 'react';
import { BookOpen } from 'lucide-react';
import { useParams } from 'react-router';
import { EmptyState } from '@/components/ui/empty-state';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { PATHS } from '@/lib/paths';
import { StudentCourseAssignments } from '../components/StudentAssignments';
import { StudentCourseBanner } from '../components/StudentCourseBanner';
import { StudentCourseProblem } from '../components/StudentCourseProblem';
import { StudentCourseTree } from '../components/StudentCourseTree';
import { getCourseProblem } from '../model/course-problem';
import { useAllStudentCourses, useStudentDeliveryOutline } from '../queries';
import { loadingClass, pageClass, sectionTitleClass } from '../components/student-styles';

export function StudentCoursePage() {
  const { deliveryId = '' } = useParams();
  const outlineQuery = useStudentDeliveryOutline(deliveryId);
  const details = useAllStudentCourses().data?.find((item) => item.deliveryId === deliveryId);
  const { data: outline, error } = outlineQuery;
  const courseTitle = outline?.course.title;
  // No dependencies: the layout resets the title on every navigation.
  useEffect(() => {
    if (courseTitle) document.title = `${courseTitle} · SteamX LMS`;
  });

  // A failed background reload keeps the page; lost access does not.
  if (error && (!outline || getCourseProblem(error) !== 'failed')) {
    return (
      <StudentCourseProblem
        deliveryId={deliveryId}
        error={error}
        onRetry={() => void outlineQuery.refetch()}
      />
    );
  }

  if (!outline) {
    return (
      <div role="status" aria-label="Loading course" className={pageClass}>
        <div className={`${loadingClass} h-5 w-48`} />
        <div className={`${loadingClass} h-60`} />
        <div className={`${loadingClass} h-80`} />
      </div>
    );
  }

  const { course, modules } = outline;

  return (
    <section className={pageClass} aria-labelledby="student-course-title">
      <Breadcrumb
        items={[{ label: 'Courses', to: PATHS.student.courses }, { label: course.title }]}
      />
      <StudentCourseBanner outline={outline} details={details} />
      {/* Two columns only when the course has assignments. */}
      <div className="grid min-w-0 items-start gap-6 xl:has-[>aside]:grid-cols-[minmax(0,1fr)_22rem]">
        {modules.length > 0 ? (
          <section
            aria-labelledby="student-course-lessons"
            className="min-w-0 overflow-hidden rounded-lg border border-border bg-white"
          >
            <h2
              id="student-course-lessons"
              className={`${sectionTitleClass} border-b border-border px-4 py-3`}
            >
              Lessons
            </h2>
            <StudentCourseTree outline={outline} />
          </section>
        ) : (
          <EmptyState
            icon={BookOpen}
            iconClass="bg-teal-100 text-teal-900"
            heading="h2"
            title="No lessons yet"
            description="Your teacher hasn't released any lessons yet."
          />
        )}
        <StudentCourseAssignments outline={outline} />
      </div>
    </section>
  );
}
