import { classSectionLabel } from '@/features/class-sections/types';
import { useClassSection } from '@/features/class-sections/queries';
import { useSchoolNames } from '../../schools/queries';
import { UserEditPage } from '../../users/components/UserEditPage';
import type { User } from '../../users/model/types';
import { StudentForm } from '../components/StudentForm';

interface EditFormProps {
  student: User;
  schoolName: string;
  onCancel: () => void;
}

/** Own component: the class can only be looked up once the student is loaded. */
function EditForm({ student, schoolName, onCancel }: EditFormProps) {
  const section = useClassSection(student.profile?.classSectionId ?? '');

  return (
    <StudentForm
      student={student}
      schoolName={schoolName}
      classLabel={section.data ? classSectionLabel(section.data) : ''}
      onCancel={onCancel}
    />
  );
}

export function StudentEditPage() {
  const schoolNames = useSchoolNames();

  return (
    <UserEditPage role="student">
      {(user, backToList) => (
        <EditForm
          student={user}
          schoolName={schoolNames.get(user.schoolId ?? '') ?? ''}
          onCancel={backToList}
        />
      )}
    </UserEditPage>
  );
}
