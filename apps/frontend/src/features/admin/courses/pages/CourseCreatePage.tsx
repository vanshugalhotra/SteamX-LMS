import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { CourseForm } from '../components/CourseForm';
import { CourseFormLayout } from '../components/CourseFormLayout';

export function CourseCreatePage() {
  const navigate = useNavigate();
  const openCurriculum = (createdCourseId: string) => {
    // The curriculum page reads this to open its "Add module" dialog.
    void navigate(PATHS.admin.courseCurriculum(createdCourseId), {
      replace: true,
      state: { addModule: true },
    });
  };
  const cancel = () => {
    void navigate(PATHS.admin.courses, { replace: true });
  };

  return (
    <CourseFormLayout
      title="Add course"
      subtitle="Create a course, then add modules and lessons to build its curriculum."
    >
      <CourseForm onDone={openCurriculum} onCancel={cancel} />
    </CourseFormLayout>
  );
}
