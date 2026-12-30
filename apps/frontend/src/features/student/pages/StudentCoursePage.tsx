import { useEffect } from 'react';
import { BookOpen } from 'lucide-react';
import { useParams } from 'react-router';
import { EmptyState } from '@/components/ui/empty-state';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { PATHS } from '@/lib/paths';
import { StudentCourseAssignments } from '../components/StudentAssignments';
import { StudentCourseBanner } from '../components/StudentCourseBanner';
import { StudentCourseProblem } from '../components/StudentCourseProblem';
import { StudentLearningOutline } from '../components/StudentLearningOutline';
import { getCourseProblem } from '../model/course-problem';
import { useAllStudentCourses, useStudentDeliveryOutline } from '../queries';
import { loadingClass, pageClass } from '../components/student-styles';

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
    return <div role="status" aria-label="Loading course" className={`${loadingClass} h-52`} />;
  }

  const { course, modules } = outline;

  return (
    <section className={pageClass} aria-labelledby="student-course-title">
      <Breadcrumb
        items={[{ label: 'Courses', to: PATHS.student.courses }, { label: course.title }]}
      />
      <StudentCourseBanner outline={outline} details={details} />
      <StudentCourseAssignments deliveryId={deliveryId} modules={modules} />
      {modules.length > 0 ? (
        <StudentLearningOutline
          courseTitle={course.title}
          modules={modules}
          deliveryId={deliveryId}
        />
      ) : (
        <EmptyState
          icon={BookOpen}
          iconClass="bg-teal-100 text-teal-900"
          heading="h2"
          title="No lessons yet"
          description="Your teacher hasn't released any lessons yet."
        />
      )}
    </section>
  );
}
