import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { StudentForm } from '../components/StudentForm';
import { StudentFormLayout } from '../components/StudentFormLayout';

export function StudentCreatePage() {
  const navigate = useNavigate();
  const backToList = () => {
    void navigate(PATHS.admin.students, { replace: true });
  };

  return (
    <StudentFormLayout
      title="Add new student"
      subtitle="Create a student account for a school."
      tag="New"
    >
      <StudentForm onDone={backToList} onCancel={backToList} />
    </StudentFormLayout>
  );
}
