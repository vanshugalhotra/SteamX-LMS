import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { UserFormLayout } from '../../users/components/UserFormLayout';
import { AdminForm } from '../components/AdminForm';
import { usePageTitle } from '@/lib/use-page-title';

export function AdminCreatePage() {
  usePageTitle('Add admin', 'Admins');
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
