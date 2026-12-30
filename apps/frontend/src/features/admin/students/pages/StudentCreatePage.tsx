import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { UserFormLayout } from '../../users/components/UserFormLayout';
import { StudentForm } from '../components/StudentForm';

export function StudentCreatePage() {
  const navigate = useNavigate();
  const backToList = () => {
    void navigate(PATHS.admin.students, { replace: true });
  };

  return (
    <UserFormLayout
      role="student"
      title="Add new student"
      subtitle="Create a student account for a school."
      tag="New"
    >
      <StudentForm onDone={backToList} onCancel={backToList} />
    </UserFormLayout>
  );
}
