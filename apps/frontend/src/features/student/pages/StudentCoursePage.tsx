import { useEffect } from 'react';
import { ArrowRight, BookOpen } from 'lucide-react';
import { useParams } from 'react-router';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';
import { StudentCourseAssignments } from '../components/StudentAssignments';
import { StudentCourseProblem } from '../components/StudentCourseProblem';
import { StudentLearningOutline } from '../components/StudentLearningOutline';
import { getCourseProblem } from '../model/course-problem';
import { getOutlineProgress } from '../model/course-progress';
import { useAllStudentCourses, useStudentDeliveryOutline } from '../queries';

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
      <div
        role="status"
        aria-label="Loading course"
        className="h-52 animate-pulse rounded-3xl bg-gray-100"
      />
    );
  }

  const { course, modules } = outline;
  const { completed, next } = getOutlineProgress(modules);

  return (
    <section className="space-y-5" aria-labelledby="student-course-title">
      <Breadcrumb
        items={[{ label: 'Courses', to: PATHS.student.courses }, { label: course.title }]}
      />
      <header className="space-y-2">
        <h1
          id="student-course-title"
          tabIndex={-1}
          className="wrap-break-word text-[22px] font-semibold sm:text-2xl"
        >
          {course.title}
        </h1>
        {details && (
          <p className="text-sm text-gray-600">
            {details.label} · {details.academicYear}
          </p>
        )}
        {details?.course.description && (
          <p className="max-w-3xl wrap-break-word text-sm text-gray-700">
            {details.course.description}
          </p>
        )}
        {next && (
          <ButtonLink
            to={PATHS.student.lesson(deliveryId, next.id)}
            className="mt-2 h-auto min-h-11 max-w-full bg-brand-coral py-2 whitespace-normal text-brand-navy hover:bg-brand-coral hover:brightness-95"
          >
            {completed === 0 ? 'Start' : 'Continue'}: {next.title}
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </ButtonLink>
        )}
      </header>
      <StudentCourseAssignments deliveryId={deliveryId} modules={modules} />
      {modules.length > 0 ? (
        <StudentLearningOutline
          heading="Lessons"
          courseTitle={course.title}
          modules={modules}
          deliveryId={deliveryId}
        />
      ) : (
        <div className="grid justify-items-center gap-3 rounded-3xl border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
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
