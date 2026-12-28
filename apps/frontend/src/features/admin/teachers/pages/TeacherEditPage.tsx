import { useNavigate, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { isStatus404 } from '@/lib/api-errors';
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
    void navigate(PATHS.admin.teachers, { replace: true });
  };

  // A student's id must not open the teacher form.
  const wrongType = user !== undefined && user.userType !== 'SCHOOL_STAFF';
  const schoolName = user?.schoolId ? (schoolNames.get(user.schoolId) ?? '') : '';

  // A failed background refetch keeps the loaded form, unless the teacher is gone.
  const failed = wrongType || (error && (!user || isStatus404(error)));
  let content;
  if (isPending) {
    content = (
      <div
        className="h-64 rounded-xl bg-gray-100 motion-safe:animate-pulse"
        role="status"
        aria-label="Loading teacher"
      />
    );
  } else if (failed) {
    content = (
      <RecordError
        resource="Teacher"
        error={error}
        backTo={PATHS.admin.teachers}
        backLabel="Back to teachers"
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = (
      <TeacherForm key={user.id} teacher={user} schoolName={schoolName} onCancel={backToList} />
    );
  }

  if (isPending || failed) {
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
