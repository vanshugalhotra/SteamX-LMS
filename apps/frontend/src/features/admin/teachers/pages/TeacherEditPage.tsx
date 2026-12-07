import { useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useSchoolNames } from '../../schools/queries';
import { useUser } from '../../users/queries';
import { TeacherDirectory } from '../components/TeacherDirectory';
import { TeacherForm } from '../components/TeacherForm';
import { TeacherFormLayout } from '../components/TeacherFormLayout';

export function TeacherEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { data: user, isPending, error, refetch } = useUser(id);
  const schoolNames = useSchoolNames();
  const backToList = () => {
    void navigate(PATHS.admin.teachers);
  };

  // A student's id must not open the teacher form.
  const notFound =
    (error instanceof ApiError && error.status === 404) ||
    (user !== undefined && user.userType !== 'SCHOOL_STAFF');
  const schoolName = user?.schoolId ? (schoolNames.get(user.schoolId) ?? '') : '';

  let content;
  if (isPending) {
    content = (
      <div
        className="h-64 rounded-xl bg-gray-100 motion-safe:animate-pulse"
        role="status"
        aria-label="Loading teacher"
      />
    );
  } else if (notFound) {
    content = <Alert>Teacher not found.</Alert>;
  } else if (error) {
    content = (
      <div className="space-y-3">
        <Alert>{getErrorMessage(error)}</Alert>
        <Button variant="secondary" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  } else {
    content = (
      // Remounts when the school name arrives so the read-only field shows it.
      <TeacherForm
        key={`${user.id}-${schoolName}`}
        teacher={user}
        schoolName={schoolName}
        onDone={backToList}
        onCancel={backToList}
      />
    );
  }

  if (isPending || notFound || error) {
    content = (
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
        <div className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 lg:p-6">
          {content}
        </div>
        <div className="min-w-0 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
          <TeacherDirectory currentId={user?.id} />
        </div>
      </div>
    );
  }

  return (
    <TeacherFormLayout
      title="Edit teacher"
      subtitle="Update the teacher's details and account status."
      tag={user?.steamxId}
      tagVariant="warning"
    >
      {content}
    </TeacherFormLayout>
  );
}
