import { useNavigate } from 'react-router';
import { PATHS } from '@/lib/paths';
import { ClassSectionForm } from '../components/ClassSectionForm';
import { ClassSectionFormLayout } from '../components/ClassSectionFormLayout';

export function ClassSectionCreatePage() {
  const navigate = useNavigate();
  const backToList = () => {
    void navigate(PATHS.admin.classSections);
  };

  return (
    <ClassSectionFormLayout
      title="Add class section"
      subtitle="Create a class (and optionally a section) inside a school."
      tag="New"
    >
      <ClassSectionForm onDone={backToList} onCancel={backToList} />
    </ClassSectionFormLayout>
  );
}
