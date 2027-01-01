import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { usePresetSchool } from '@/features/admin/schools/use-preset-school';
import { ClassSectionForm } from '../components/ClassSectionForm';
import { ClassSectionFormLayout } from '../components/ClassSectionFormLayout';
import { usePageTitle } from '@/lib/use-page-title';

export function ClassSectionCreatePage() {
  usePageTitle('Add class', 'Classes');
  const navigate = useNavigate();
  const preset = usePresetSchool();
  const backToList = () => {
    void navigate(PATHS.admin.classSections, { replace: true });
  };

  return (
    <ClassSectionFormLayout
      title="Add class section"
      subtitle="Create a class in a school, then add students to it."
      tag="New"
    >
      {preset.isLoading ? (
        <div
          className="h-100 rounded-lg bg-neutral-200 motion-safe:animate-pulse"
          role="status"
          aria-label="Loading school"
        />
      ) : (
        <ClassSectionForm presetSchool={preset.school} onDone={backToList} onCancel={backToList} />
      )}
    </ClassSectionFormLayout>
  );
}
