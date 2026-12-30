import { TriangleAlert } from 'lucide-react';
import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import type { School } from '../model/types';
import { SchoolDeleteAction } from './SchoolDeleteAction';
import { SchoolPurgeAction } from './SchoolPurgeAction';

/** On the overview page, so the admin sees what the school contains before deleting it. */
export function SchoolDangerZone({ school }: { school: School }) {
  const navigate = useNavigate();
  const leave = () => {
    void navigate(PATHS.admin.schools, { replace: true });
  };

  return (
    <section
      aria-labelledby="school-danger-zone-title"
      className="overflow-hidden rounded-lg border border-danger/40 bg-white"
    >
      <h2
        id="school-danger-zone-title"
        className="flex items-center gap-2 bg-danger-tint px-4 py-3 text-base font-semibold text-danger-ink sm:px-6"
      >
        <TriangleAlert className="size-5" strokeWidth={1.75} aria-hidden="true" />
        Danger zone
      </h2>
      <div className="divide-y divide-border px-4 sm:px-6">
        <SchoolDeleteAction school={school} onDeleted={leave} />
        <SchoolPurgeAction school={school} onPurged={leave} />
      </div>
    </section>
  );
}
