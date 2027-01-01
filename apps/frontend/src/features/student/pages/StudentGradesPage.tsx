import { ClipboardList } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { StudentCourseFilter } from '../components/StudentCourseFilter';
import { StudentEndedCourses } from '../components/StudentEndedCourses';
import { StudentGradeResults } from '../components/StudentGradeResults';
import { StudentPageBanner } from '../components/StudentPageBanner';
import { ACCESS_ENDED_MESSAGE, getCourseProblem } from '../model/course-problem';
import type { StudentLearningCourse } from '../model/types';
import { useAllStudentCourses, useStudentGradeHistory } from '../queries';
import { loadingClass, pageClass } from '../components/student-styles';
import { usePageTitle } from '@/lib/use-page-title';

function CourseGrades({ course }: { course: StudentLearningCourse }) {
  const query = useStudentGradeHistory(course.deliveryId);

  if (query.error && getCourseProblem(query.error) === 'ended') {
    return (
      <Alert variant="info" title={course.course.title}>
        {ACCESS_ENDED_MESSAGE}
      </Alert>
    );
  }
  if (!query.data) {
    return query.isError ? (
      <ErrorState
        error={query.error}
        context="We couldn't load your grades."
        onRetry={() => void query.refetch()}
      />
    ) : (
      <div role="status" aria-label="Loading grades" className={pageClass}>
        <div className={`${loadingClass} h-36`} />
        <div className={`${loadingClass} h-64`} />
      </div>
    );
  }
  if (query.data.assignments.length === 0) {
    return <EmptyState icon={ClipboardList} title="No assignments in this course yet" />;
  }
  return <StudentGradeResults course={course} history={query.data} />;
}

const TIPS = [
  'Your average counts graded work only.',
  'Multiple-choice results appear after the due date.',
  'If you resubmit, your old answers, grade and feedback are deleted.',
  'Is a grade missing? Ask your teacher. Your work is kept.',
];

export function StudentGradesPage() {
  usePageTitle('Grades');
  const list = useUrlListParams();
  const [courseId, setCourseId] = list.id('course');
  const coursesQuery = useAllStudentCourses();
  const courses = coursesQuery.data ?? [];
  const active = courses.filter((course) => course.subscriptionActive);
  const ended = courses.filter((course) => !course.subscriptionActive);
  // An old link can name a course that ended or that the student has left.
  const selected = active.find(({ deliveryId }) => deliveryId === courseId) ?? active.at(0);

  return (
    <section className={pageClass} aria-labelledby="student-grades-title">
      <StudentPageBanner scene="grades" titleId="student-grades-title" title="Grades" tips={TIPS}>
        Your marks and teacher feedback for each course.
      </StudentPageBanner>
      {active.length > 1 && (
        <StudentCourseFilter
          courses={active}
          selectedId={selected?.deliveryId}
          onSelect={setCourseId}
        />
      )}

      {coursesQuery.isPending ? (
        <div role="status" aria-label="Loading courses" className={`${loadingClass} h-44`} />
      ) : coursesQuery.isError && !coursesQuery.data ? (
        <ErrorState error={coursesQuery.error} onRetry={() => void coursesQuery.refetch()} />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="You're not in any course yet"
          description="Ask your teacher to add you."
        />
      ) : selected ? (
        <>
          <CourseGrades key={selected.deliveryId} course={selected} />
          <StudentEndedCourses courses={ended} />
        </>
      ) : (
        <Alert variant="info" title={ended.map(({ course }) => course.title).join(', ')}>
          {ACCESS_ENDED_MESSAGE}
        </Alert>
      )}
    </section>
  );
}
