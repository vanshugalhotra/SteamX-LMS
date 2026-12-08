import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { TeacherForm } from '../components/TeacherForm';
import { TeacherFormLayout } from '../components/TeacherFormLayout';

export function TeacherCreatePage() {
  const navigate = useNavigate();
  const backToList = () => {
    void navigate(PATHS.admin.teachers);
  };

  return (
    <TeacherFormLayout
      title="Add new teacher"
      subtitle="Create a teacher account for a school."
      tag="New"
    >
      <TeacherForm onDone={backToList} onCancel={backToList} />
    </TeacherFormLayout>
  );
}
