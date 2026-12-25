import { CircleCheck } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button-link';
import { Card } from '@/components/ui/card';
import { PATHS } from '@/lib/paths';
import type { School } from '../model/types';
import { SchoolSetupLinks } from './SchoolSetupLinks';

/** Replaces the create form once the school exists. */
export function SchoolCreatedPanel({ school }: { school: School }) {
  return (
    <Card className="space-y-5">
      <div className="flex items-start gap-3">
        <CircleCheck className="mt-0.5 size-6 shrink-0 text-success-ink" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="wrap-break-word text-lg font-semibold">{school.name} was created</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Next, add its classes, teachers and a subscription.
          </p>
        </div>
      </div>
      <SchoolSetupLinks schoolId={school.id} />
      <ButtonLink to={PATHS.admin.schoolView(school.id)}>Open school</ButtonLink>
    </Card>
  );
}
