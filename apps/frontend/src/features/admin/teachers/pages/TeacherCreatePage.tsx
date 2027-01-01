import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { usePresetSchool } from '@/features/admin/schools/use-preset-school';
import { UserFormLayout } from '../../users/components/UserFormLayout';
import { TeacherForm } from '../components/TeacherForm';
import { usePageTitle } from '@/lib/use-page-title';

export function TeacherCreatePage() {
  usePageTitle('Add teacher', 'Teachers');
  const navigate = useNavigate();
  const preset = usePresetSchool();
  const backToList = () => {
    void navigate(PATHS.admin.teachers, { replace: true });
  };

  return (
    <UserFormLayout
      role="teacher"
      title="Add new teacher"
      subtitle="Create a teacher account for a school."
      tag="New"
    >
      {preset.isLoading ? (
        <div
          className="h-64 rounded-lg bg-neutral-200 motion-safe:animate-pulse"
          role="status"
          aria-label="Loading school"
        />
      ) : (
        <TeacherForm presetSchool={preset.school} onDone={backToList} onCancel={backToList} />
      )}
    </UserFormLayout>
  );
}
