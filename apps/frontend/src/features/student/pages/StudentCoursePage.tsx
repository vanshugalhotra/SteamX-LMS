import { useEffect } from 'react';
import { BookOpen } from 'lucide-react';
import { useParams } from 'react-router';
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
        <div className="grid justify-items-center gap-3 rounded-lg border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-teal-100 text-brand-navy">
            <BookOpen className="size-6" aria-hidden="true" />
          </span>
          <h2 className="text-base font-semibold">No lessons yet</h2>
          <p className="text-sm text-gray-600">
            Your teacher hasn&apos;t released any lessons yet.
          </p>
        </div>
      )}
    </section>
  );
}
