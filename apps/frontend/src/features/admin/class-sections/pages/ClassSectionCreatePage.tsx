import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { usePresetSchool } from '@/features/admin/schools/use-preset-school';
import { ClassSectionForm } from '../components/ClassSectionForm';
import { ClassSectionFormLayout } from '../components/ClassSectionFormLayout';

export function ClassSectionCreatePage() {
  const navigate = useNavigate();
  const preset = usePresetSchool();
  const backToList = () => {
    void navigate(PATHS.admin.classSections, { replace: true });
  };

  return (
    <ClassSectionFormLayout
      title="Add class section"
      subtitle="Create a class (and optionally a section) inside a school."
      tag="New"
    >
      {preset.isLoading ? (
        <div
          className="h-64 rounded-xl bg-gray-100 motion-safe:animate-pulse"
          role="status"
          aria-label="Loading school"
        />
      ) : (
        <ClassSectionForm presetSchool={preset.school} onDone={backToList} onCancel={backToList} />
      )}
    </ClassSectionFormLayout>
  );
}
