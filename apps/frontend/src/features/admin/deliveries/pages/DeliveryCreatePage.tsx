import { useLocation, useNavigate } from 'react-router';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { usePresetCourse } from '@/features/admin/courses/use-preset-course';
import { usePresetSchool } from '@/features/admin/schools/use-preset-school';
import { getReturnPath } from '@/features/auth/model/redirects';
import { PATHS } from '@/lib/paths';
import { DeliveryForm } from '../components/DeliveryForm';
import { usePageTitle } from '@/lib/use-page-title';

export function DeliveryCreatePage() {
  usePageTitle('Add delivery', 'Deliveries');
  const navigate = useNavigate();
  const { state } = useLocation() as { state: unknown };
  const backTo = getReturnPath(state) ?? PATHS.admin.deliveries;
  const presetSchool = usePresetSchool();
  const presetCourse = usePresetCourse();

  return (
    <FormPageLayout
      title="Create delivery"
      subtitle="Start a course for one class of a school."
      backTo={backTo}
      backLabel="Deliveries"
      bare
    >
      {presetSchool.isLoading || presetCourse.isLoading ? (
        <div role="status" aria-label="Loading form">
          <Skeleton className="h-150" />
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
