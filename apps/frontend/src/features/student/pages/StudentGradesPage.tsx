import { PageTips } from '@/components/ui/page-tips';
import { ClipboardList } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Select } from '@/components/ui/select';
import { useUrlListParams } from '@/lib/use-url-list-params';
import { StudentGradeResults } from '../components/StudentGradeResults';
import { StudentGradeSummary } from '../components/StudentGradeSummary';
import { ACCESS_ENDED_MESSAGE, getCourseProblem } from '../model/course-problem';
import type { StudentLearningCourse } from '../model/types';
import { useAllStudentCourses, useStudentGradeHistory } from '../queries';
import { loadingClass, pageClass, pageTitleClass } from '../components/student-styles';

function CourseOptions({ label, courses }: { label: string; courses: StudentLearningCourse[] }) {
  if (courses.length === 0) return null;
  return (
    <optgroup label={label}>
      {courses.map(({ deliveryId, course, label: section, academicYear }) => (
        <option key={deliveryId} value={deliveryId}>
          {course.title} · {section} · {academicYear}
        </option>
      ))}
    </optgroup>
  );
}

function CourseGrades({ course }: { course: StudentLearningCourse }) {
  const { deliveryId, subscriptionActive } = course;
  const query = useStudentGradeHistory(deliveryId, subscriptionActive);

  if (!subscriptionActive || (query.error && getCourseProblem(query.error) === 'ended')) {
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
      <div role="status" aria-label="Loading grades" className={`${loadingClass} h-28`} />
    );
  }
  if (query.data.assignments.length === 0) {
    return <EmptyState icon={ClipboardList} title="No assignments in this course yet" />;
  }
  return (
    <>
      <StudentGradeSummary course={course} history={query.data} />
      <StudentGradeResults deliveryId={deliveryId} history={query.data} />
    </>
  );
}

const TIPS = [
  'Your average counts graded work only.',
  'Multiple-choice results appear after the due date.',
  'If you resubmit, your old answers, grade and feedback are deleted.',
  'Is a grade missing? Ask your teacher. Your work is kept.',
];

export function StudentGradesPage() {
  const list = useUrlListParams();
  const [courseId, setCourseId] = list.id('course');
  const coursesQuery = useAllStudentCourses();
  const courses = coursesQuery.data ?? [];
  const active = courses.filter((course) => course.subscriptionActive);
  const ended = courses.filter((course) => !course.subscriptionActive);
  const selected =
    courses.find(({ deliveryId }) => deliveryId === courseId) ?? active.at(0) ?? ended.at(0);

  return (
    <section className={pageClass} aria-labelledby="student-grades-title">
      <header>
        <div className="flex items-center gap-1">
          <h1 id="student-grades-title" tabIndex={-1} className={pageTitleClass}>
            Grades
          </h1>
          <PageTips tips={TIPS} />
        </div>
        <p className="mt-1 text-sm text-gray-600">
          Your marks and teacher feedback for each course.
        </p>
      </header>

      {coursesQuery.isPending ? (
        <div role="status" aria-label="Loading courses" className={`${loadingClass} h-32`} />
      ) : coursesQuery.isError && !coursesQuery.data ? (
        <ErrorState error={coursesQuery.error} onRetry={() => void coursesQuery.refetch()} />
      ) : !selected ? (
        <EmptyState
          icon={ClipboardList}
          title="You're not in any course yet"
          description="Ask your teacher to add you."
        />
      ) : (
        <>
          {courses.length > 1 && (
            <Select
              aria-label="Course"
              value={selected.deliveryId}
              onChange={(event) => {
                setCourseId(event.target.value);
              }}
              className="max-w-full"
            >
              <CourseOptions label="Active" courses={active} />
              <CourseOptions label="Access ended" courses={ended} />
            </Select>
          )}
          <CourseGrades course={selected} />
        </>
      )}
    </section>
  );
}
