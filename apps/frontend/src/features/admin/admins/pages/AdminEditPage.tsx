import { UserEditPage } from '../../users/components/UserEditPage';
import { AdminForm } from '../components/AdminForm';

export function AdminEditPage() {
  return (
    <UserEditPage role="admin">
      {(user, backToList) => <AdminForm admin={user} onCancel={backToList} />}
    </UserEditPage>
  );
}
