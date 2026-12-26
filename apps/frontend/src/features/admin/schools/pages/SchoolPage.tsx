import { useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Card } from '@/components/ui/card';
import { RecordError } from '@/components/ui/record-error';
import { PATHS } from '@/lib/paths';
import { SchoolBanner } from '../components/SchoolBanner';
import { SchoolCounts } from '../components/SchoolCounts';
import { SchoolDetailsCard } from '../components/SchoolDetailsCard';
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
        className="h-52 rounded-3xl bg-neutral-100 motion-safe:animate-pulse"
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
    const isActive = school.status === 'ACTIVE';
    content = (
      <>
        <SchoolBanner school={school} />
        {!isActive && (
          <Alert variant="warning" title="This school is inactive">
            Its users can&apos;t sign in and nothing new can be added. Edit the school to activate
            it again.
          </Alert>
        )}
        <SchoolCounts schoolId={school.id} />
        <div className="grid items-start gap-6 lg:grid-cols-5">
          <div className={isActive ? 'lg:col-span-3' : 'lg:col-span-5'}>
            <SchoolDetailsCard school={school} />
          </div>
          {/* The API refuses new records for an inactive school. */}
          {isActive && (
            <Card className="lg:col-span-2">
              <h2 className="mb-4 text-lg font-semibold">Add to this school</h2>
              <SchoolSetupLinks schoolId={school.id} />
            </Card>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="max-w-7xl space-y-6">
      <Breadcrumb
        items={[{ label: 'Schools', to: PATHS.admin.schools }, { label: school?.name ?? 'School' }]}
        backFallback={PATHS.admin.schools}
      />
      {content}
    </div>
  );
}
