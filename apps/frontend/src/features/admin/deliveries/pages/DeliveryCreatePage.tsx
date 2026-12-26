import { useLocation, useNavigate } from 'react-router';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { usePresetCourse } from '@/features/admin/courses/use-preset-course';
import { usePresetSchool } from '@/features/admin/schools/use-preset-school';
import { getReturnPath } from '@/features/auth/model/redirects';
import { PATHS } from '@/lib/paths';
import { DeliveryForm } from '../components/DeliveryForm';

export function DeliveryCreatePage() {
  const navigate = useNavigate();
  const { state } = useLocation() as { state: unknown };
  const backTo = getReturnPath(state) ?? PATHS.admin.deliveries;
  const presetSchool = usePresetSchool();
  const presetCourse = usePresetCourse();

  return (
    <FormPageLayout
      showBack
      title="Create delivery"
      subtitle="Assign a published course to a school for an academic year."
      backTo={backTo}
      backLabel="Deliveries"
    >
      {presetSchool.isLoading || presetCourse.isLoading ? (
        <div role="status" aria-label="Loading form">
          <Skeleton className="h-64" />
        </div>
      ) : (
        <DeliveryForm
          mode="create"
          presetSchool={presetSchool.school}
          presetCourseId={presetCourse.course?.id}
          onCreated={(delivery) => {
            void navigate(PATHS.admin.deliveryTeachers(delivery.id), { replace: true, state });
          }}
          onCancel={() => {
            void navigate(backTo, { replace: true });
          }}
        />
      )}
    </FormPageLayout>
  );
}
