import { useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Card } from '@/components/ui/card';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/features/auth/queries';
import { isStatus404 } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { SchoolBanner } from '../components/SchoolBanner';
import { SchoolCounts } from '../components/SchoolCounts';
import { SchoolDangerZone } from '../components/SchoolDangerZone';
import { SchoolDetailsCard } from '../components/SchoolDetailsCard';
import { SchoolSetupLinks } from '../components/SchoolSetupLinks';
import { schoolPalette } from '../config/school-palettes';
import { useSchool } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

/** School overview: its details, and how much of everything it has. */
export function SchoolPage() {
  const { id = '' } = useParams();
  const session = useSession();
  const { data: school, isPending, error, refetch } = useSchool(id);
  usePageTitle(school?.name ?? 'School', 'Schools');

  let content;
  if (isPending) {
    content = (
      <div className="space-y-6" role="status" aria-label="Loading school">
        <Skeleton className="h-60" />
        <Skeleton className="h-44" />
        <Skeleton className="h-64" />
      </div>
    );
    // A failed background refetch keeps the page, and any open dialog, unless the school is gone.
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
    const isActive = school.status === 'ACTIVE';
    const { tint } = schoolPalette(school);
    content = (
      <>
        <SchoolBanner school={school} />
        {!isActive && (
          <Alert variant="warning" title="This school is inactive">
            Its users can&apos;t sign in and nothing new can be added. Edit the school to activate
            it again.
          </Alert>
        )}
        <SchoolCounts schoolId={school.id} tint={tint} />
        <div className="grid gap-6 lg:grid-cols-5">
          <div className={isActive ? 'lg:col-span-3' : 'lg:col-span-5'}>
            <SchoolDetailsCard school={school} tint={tint} />
          </div>
          {/* The API refuses new records for an inactive school. */}
          {isActive && (
            <Card className="lg:col-span-2">
              <h2 className="mb-2 text-lg font-semibold">Add to this school</h2>
              <SchoolSetupLinks schoolId={school.id} tint={tint} />
            </Card>
          )}
        </div>
        {session?.roleKey === 'admin' && <SchoolDangerZone school={school} />}
      </>
    );
  }

  return (
    <div className="max-w-7xl space-y-6">
      <Breadcrumb
        items={[{ label: 'Schools', to: PATHS.admin.schools }, { label: school?.name ?? 'School' }]}
      />
      {content}
    </div>
  );
}
