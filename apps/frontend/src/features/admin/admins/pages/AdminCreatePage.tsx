import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { UserFormLayout } from '../../users/components/UserFormLayout';
import { AdminForm } from '../components/AdminForm';

export function AdminCreatePage() {
  const navigate = useNavigate();
  const backToList = () => {
    void navigate(PATHS.admin.admins, { replace: true });
  };

  return (
    <UserFormLayout
      role="admin"
      title="Add new admin"
      subtitle="Create a platform administrator account."
      tag="New"
    >
      <AdminForm onDone={backToList} onCancel={backToList} />
    </UserFormLayout>
  );
}
