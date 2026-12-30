import { useSchoolNames } from '../../schools/queries';
import { UserEditPage } from '../../users/components/UserEditPage';
import { TeacherForm } from '../components/TeacherForm';

export function TeacherEditPage() {
  const schoolNames = useSchoolNames();

  return (
    <UserEditPage role="teacher">
      {(user, backToList) => (
        <TeacherForm
          teacher={user}
          schoolName={schoolNames.get(user.schoolId ?? '') ?? ''}
          onCancel={backToList}
        />
      )}
    </UserEditPage>
  );
}
