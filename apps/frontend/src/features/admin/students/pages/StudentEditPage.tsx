import { useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { getErrorKind } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useClassSection } from '../../class-sections/queries';
import { classSectionLabel } from '../../class-sections/model/types';
import { useSchoolNames } from '../../schools/queries';
import { useUser } from '../../users/queries';
import { StudentForm } from '../components/StudentForm';
import { StudentFormLayout } from '../components/StudentFormLayout';

export function StudentEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: user, isPending, error, refetch } = useUser(id);
  const classId = user?.profile?.classSectionId ?? '';
  const section = useClassSection(classId);
  const schoolNames = useSchoolNames();
  const backToList = () => {
    void navigate(PATHS.admin.students, { replace: true });
  };

  // A teacher's id must not open the student form.
  const wrongType = user !== undefined && user.userType !== 'STUDENT';
  const schoolName = user?.schoolId ? (schoolNames.get(user.schoolId) ?? '') : '';
  const classLabel = section.data ? classSectionLabel(section.data) : '';

  // A failed background refetch keeps the form, with whatever is typed or shown in it.
  const failed = wrongType || !user || getErrorKind(error) === 'not-found';

  let content;
  if (isPending) {
    content = (
      <div
        className="h-150 rounded-lg bg-neutral-200 motion-safe:animate-pulse"
        role="status"
        aria-label="Loading student"
      />
    );
  } else if (failed) {
    content = (
      <RecordError
        resource="Student"
        error={error}
        backTo={PATHS.admin.students}
        backLabel="Back to students"
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = (
      <StudentForm
        key={user.id}
        student={user}
        schoolName={schoolName}
        classLabel={classLabel}
        onCancel={backToList}
      />
    );
  }

  return (
    <StudentFormLayout
      title="Edit student"
      subtitle="Update the student's details and account status."
      tag={user?.steamxId}
      tagVariant="neutral"
    >
      {content}
    </StudentFormLayout>
  );
}
