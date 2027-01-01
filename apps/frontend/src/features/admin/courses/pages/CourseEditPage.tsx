import { useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { isStatus404 } from '@/lib/api-errors';
import { CourseForm } from '../components/CourseForm';
import { CourseFormLayout } from '../components/CourseFormLayout';
import { useCourse } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

export function CourseEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: course, isPending, error, refetch } = useCourse(id);
  usePageTitle(course ? `Edit ${course.title}` : 'Edit course', 'Courses & Lessons');
  const backToList = () => {
    void navigate(PATHS.admin.courses, { replace: true });
  };

  let content;
  if (isPending) {
    content = (
      <div
        className="h-150 rounded-lg bg-neutral-200 motion-safe:animate-pulse"
        role="status"
        aria-label="Loading course"
      />
    );
    // A failed background refetch keeps the loaded form, unless the course is gone.
  } else if (error && (!course || isStatus404(error))) {
    content = (
      <RecordError
        resource="Course"
        error={error}
        backTo={PATHS.admin.courses}
        backLabel="Back to courses"
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = <CourseForm key={course.id} course={course} onCancel={backToList} />;
  }

  return (
    <CourseFormLayout
      title="Edit course"
      subtitle="Changes reach every school that uses this course."
    >
      {content}
    </CourseFormLayout>
  );
}
