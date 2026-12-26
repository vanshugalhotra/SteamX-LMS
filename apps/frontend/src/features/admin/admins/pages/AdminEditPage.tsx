import { useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { getErrorKind } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useUser } from '../../users/queries';
import { AdminDirectory } from '../components/AdminDirectory';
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
        className="h-64 rounded-xl bg-gray-100 motion-safe:animate-pulse"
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

  if (isPending || failed) {
    content = (
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
        <div className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 lg:p-6">
          {content}
        </div>
        <div className="min-w-0 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
          <AdminDirectory currentId={user?.id} />
        </div>
      </div>
    );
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
