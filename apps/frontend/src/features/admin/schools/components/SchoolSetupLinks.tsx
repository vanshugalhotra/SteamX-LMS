import { ButtonLink } from '@/components/ui/button-link';
import { PATHS, withSchool } from '@/lib/paths';

/** What a new school needs next. Each form opens with the school already chosen. */
export function SchoolSetupLinks({ schoolId }: { schoolId: string }) {
  return (
    <div className="flex flex-wrap gap-3">
      <ButtonLink variant="secondary" to={withSchool(PATHS.admin.classSectionNew, schoolId)}>
        Add class section
      </ButtonLink>
      <ButtonLink variant="secondary" to={withSchool(PATHS.admin.teacherNew, schoolId)}>
        Add teacher
      </ButtonLink>
      <ButtonLink variant="secondary" to={withSchool(PATHS.admin.subscriptionNew, schoolId)}>
        Add subscription
      </ButtonLink>
    </div>
  );
}
