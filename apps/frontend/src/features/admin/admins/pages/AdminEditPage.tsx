import { useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { getErrorKind } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useUser } from '../../users/queries';
import { AdminForm } from '../components/AdminForm';
import { AdminFormLayout } from '../components/AdminFormLayout';

export function AdminEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: user, isPending, error, refetch } = useUser(id);
  const backToList = () => {
    void navigate(PATHS.admin.admins, { replace: true });
  };

  // A teacher's or student's id must not open the admin form.
  const wrongType = user !== undefined && user.userType !== 'PLATFORM_STAFF';

  // A failed background refetch keeps the form, with whatever is typed or shown in it.
  const failed = wrongType || !user || getErrorKind(error) === 'not-found';

  let content;
  if (isPending) {
    content = (
      <div
        className="h-150 rounded-lg bg-neutral-200 motion-safe:animate-pulse"
        role="status"
        aria-label="Loading admin"
      />
    );
  } else if (failed) {
    content = (
      <RecordError
        resource="Admin"
        error={error}
        backTo={PATHS.admin.admins}
        backLabel="Back to admins"
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = <AdminForm key={user.id} admin={user} onCancel={backToList} />;
  }

  return (
    <AdminFormLayout
      title="Edit admin"
      subtitle="Update the admin's details and account status."
      tag={user?.steamxId}
      tagVariant="warning"
    >
      {content}
    </AdminFormLayout>
  );
}
