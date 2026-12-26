import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { AdminForm } from '../components/AdminForm';
import { AdminFormLayout } from '../components/AdminFormLayout';

export function AdminCreatePage() {
  const navigate = useNavigate();
  const backToList = () => {
    void navigate(PATHS.admin.admins, { replace: true });
  };

  return (
    <AdminFormLayout
      title="Add new admin"
      subtitle="Create a platform administrator account."
      tag="New"
    >
      <AdminForm onDone={backToList} onCancel={backToList} />
    </AdminFormLayout>
  );
}
