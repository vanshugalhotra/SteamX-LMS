import { useParams } from 'react-router';
import { Card } from '@/components/ui/card';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { SchoolCounts } from '../components/SchoolCounts';
import { SchoolDetailsCard } from '../components/SchoolDetailsCard';
import { SchoolFormLayout } from '../components/SchoolFormLayout';
import { SchoolSetupLinks } from '../components/SchoolSetupLinks';
import { useSchool } from '../queries';

/** School overview: its details, and how much of everything it has. */
export function SchoolPage() {
  const { id = '' } = useParams();
  const { data: school, isPending, error, refetch } = useSchool(id);

  let content;
  if (isPending) {
    content = (
      <div
        className="h-64 rounded-xl bg-gray-100 motion-safe:animate-pulse"
        role="status"
        aria-label="Loading school"
      />
    );
  } else if (error) {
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
      <div className="space-y-5">
        <SchoolCounts schoolId={school.id} />
        <SchoolDetailsCard school={school} />
        {/* The API refuses new records for an inactive school. */}
        {school.status === 'ACTIVE' && (
          <Card className="space-y-4">
            <h2 className="text-lg font-semibold">Add to this school</h2>
            <SchoolSetupLinks schoolId={school.id} />
          </Card>
        )}
      </div>
    );
  }

  return (
    <SchoolFormLayout
      title={school?.name ?? 'School'}
      subtitle="School details and its active records."
      tag={school?.code}
    >
      {content}
    </SchoolFormLayout>
  );
}
