import { useNavigate, useParams } from 'react-router';
import { ButtonLink } from '@/components/ui/button-link';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { isStatus404 } from '@/lib/api-errors';
import { CourseForm } from '../components/CourseForm';
import { CourseFormLayout } from '../components/CourseFormLayout';
import { useCourse } from '../queries';

export function CourseEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: course, isPending, error, refetch } = useCourse(id);
  const backToList = () => {
    void navigate(PATHS.admin.courses, { replace: true });
  };

  let content;
  if (isPending) {
    content = (
      <div
        className="h-48 animate-pulse rounded-xl bg-gray-100"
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
      subtitle="Update the course details and manage its publication status."
      action={
        course && (
          <ButtonLink to={PATHS.admin.courseCurriculum(course.id)} variant="secondary">
            Open curriculum
          </ButtonLink>
        )
      }
    >
      {content}
    </CourseFormLayout>
  );
}
