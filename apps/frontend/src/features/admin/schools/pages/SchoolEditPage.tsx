import { useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { isStatus404 } from '@/lib/api-errors';
import { SchoolForm } from '../components/SchoolForm';
import { SchoolFormLayout } from '../components/SchoolFormLayout';
import { useSchool } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

export function SchoolEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: school, isPending, error, refetch } = useSchool(id);
  usePageTitle(school ? `Edit ${school.name}` : 'Edit school', 'Schools');
  const backToSchool = () => {
    void navigate(PATHS.admin.schoolView(id), { replace: true });
  };

  let content;
  if (isPending) {
    content = (
      <div
        className="h-150 rounded-lg bg-neutral-200 motion-safe:animate-pulse"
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
    content = <SchoolForm key={school.id} school={school} onCancel={backToSchool} />;
  }

  return (
    <SchoolFormLayout
      title="Edit school"
      subtitle="Update the school's information and contact details."
      tag={school?.code}
      tagVariant="neutral"
    >
      {content}
    </SchoolFormLayout>
  );
}
