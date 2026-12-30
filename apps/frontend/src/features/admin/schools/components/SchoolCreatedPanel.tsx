import { CircleCheck } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';
import { schoolPalette } from '../config/school-palettes';
import type { School } from '../model/types';
import { SchoolIllustration } from './SchoolIllustration';
import { SchoolSetupLinks } from './SchoolSetupLinks';

/** Replaces the create form once the school exists. */
export function SchoolCreatedPanel({ school }: { school: School }) {
  const palette = schoolPalette(school);

  return (
    <div className="max-w-3xl overflow-hidden rounded-lg border border-border bg-white">
      <SchoolIllustration palette={palette} active className="h-36" />
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <CircleCheck
            className="mt-0.5 size-6 shrink-0 text-success"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="wrap-anywhere text-lg font-semibold">{school.name} was created</h2>
            <p className="mt-1 text-sm text-neutral-600">
              Next, add its classes, teachers and a subscription.
            </p>
          </div>
        </div>
        <SchoolSetupLinks schoolId={school.id} tint={palette.tint} />
        <ButtonLink to={PATHS.admin.schoolView(school.id)}>Open school</ButtonLink>
      </div>
    </div>
  );
}
