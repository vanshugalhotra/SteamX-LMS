import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { CourseForm } from '../components/CourseForm';
import { CourseFormLayout } from '../components/CourseFormLayout';

export function CourseCreatePage() {
  const navigate = useNavigate();
  const openCourse = (createdCourseId: string) => {
    void navigate(PATHS.admin.courseEdit(createdCourseId));
  };
  const cancel = () => {
    void navigate(PATHS.admin.courses);
  };

  return (
    <CourseFormLayout
      title="Add course"
      subtitle="Create a course, then add modules and lessons to build its curriculum."
    >
      <CourseForm onDone={openCourse} onCancel={cancel} />
    </CourseFormLayout>
  );
}
