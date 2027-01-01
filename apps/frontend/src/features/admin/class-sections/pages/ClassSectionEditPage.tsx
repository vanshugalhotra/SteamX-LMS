import { useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { isStatus404 } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useSchoolNames } from '../../schools/queries';
import { ClassSectionForm } from '../components/ClassSectionForm';
import { ClassSectionFormLayout } from '../components/ClassSectionFormLayout';
import { classSectionLabel } from '../model/types';
import { useClassSection } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

export function ClassSectionEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: section, isPending, error, refetch } = useClassSection(id);
  usePageTitle(section ? `Edit ${classSectionLabel(section)}` : 'Edit class', 'Classes');
  const schoolNames = useSchoolNames();

  let content;
  if (isPending) {
    content = (
      <div
        className="h-100 rounded-lg bg-neutral-200 motion-safe:animate-pulse"
        role="status"
        aria-label="Loading class section"
      />
    );
    // A failed background refetch keeps the loaded form, unless the record is gone.
  } else if (error && (!section || isStatus404(error))) {
    content = (
      <RecordError
        resource="Class section"
        error={error}
        backTo={PATHS.admin.classSections}
        backLabel="Back to class sections"
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = (
      <ClassSectionForm
        key={section.id}
        section={section}
        schoolName={schoolNames.get(section.schoolId) ?? ''}
        onCancel={() => {
          void navigate(PATHS.admin.classSections, { replace: true });
        }}
      />
    );
  }

  return (
    <ClassSectionFormLayout
      title="Edit class section"
      subtitle="Rename the class or its section. Its students stay in it."
      tag={section ? classSectionLabel(section) : undefined}
      tagVariant="neutral"
    >
      {content}
    </ClassSectionFormLayout>
  );
}
