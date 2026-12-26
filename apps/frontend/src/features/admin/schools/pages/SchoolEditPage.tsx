import { useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { useSession } from '@/features/auth/queries';
import { isStatus404 } from '@/lib/api-errors';
import { SchoolDeleteAction } from '../components/SchoolDeleteAction';
import { SchoolPurgeAction } from '../components/SchoolPurgeAction';
import { SchoolForm } from '../components/SchoolForm';
import { SchoolFormLayout } from '../components/SchoolFormLayout';
import { useSchool } from '../queries';

export function SchoolEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const session = useSession();
  const { data: school, isPending, error, refetch } = useSchool(id);
  const backToSchool = () => {
    void navigate(PATHS.admin.schoolView(id), { replace: true });
  };
  const leaveDeletedSchool = () => {
    void navigate(PATHS.admin.schools, { replace: true, state: { discardChanges: true } });
  };

  let content;
  if (isPending) {
    content = (
      <div
        className="h-64 animate-pulse rounded-xl bg-gray-100"
        role="status"
        aria-label="Loading school"
      />
    );
    // A failed background refetch keeps the loaded form, unless the school is gone.
  } else if (error && (!school || isStatus404(error))) {
    content = (
      <RecordError
        resource="School"
        error={error}
        backTo={PATHS.admin.schools}
        backLabel="Back to schools"
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = (
      <>
        <SchoolForm key={school.id} school={school} onCancel={backToSchool} />
        {session?.roleKey === 'admin' && (
          <>
            <SchoolDeleteAction school={school} onDeleted={leaveDeletedSchool} />
            <SchoolPurgeAction school={school} onPurged={leaveDeletedSchool} />
          </>
        )}
      </>
    );
  }

  return (
    <SchoolFormLayout
      title="Edit school"
      subtitle="Update the school's information and contact details."
      tag={school?.code}
      tagVariant="warning"
    >
      {content}
    </SchoolFormLayout>
  );
}
