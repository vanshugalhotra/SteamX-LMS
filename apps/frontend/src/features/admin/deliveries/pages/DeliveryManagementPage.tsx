import { useLocation, useParams } from 'react-router';
import { Breadcrumb } from '@/components/ui/breadcrumb';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { useSchool } from '@/features/admin/schools/queries';
import { getReturnPath } from '@/features/auth/model/redirects';
import { DeliveryBanner } from '@/features/deliveries/components/DeliveryBanner';
import { DeliveryTabs } from '@/features/deliveries/components/DeliveryTabs';
import { isNotFoundError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { DeliverySetupHint } from '../components/DeliverySetupHint';
import { DeliveryStudentsPanel } from '../components/DeliveryStudentsPanel';
import { DeliveryTeachersPanel } from '../components/DeliveryTeachersPanel';
import { useDelivery } from '@/features/deliveries/queries';
import { usePageTitle } from '@/lib/use-page-title';

export function DeliveryManagementPage() {
  const { id = '', kind = '' } = useParams();
  const { state } = useLocation() as { state: unknown };
  const backTo = getReturnPath(state) ?? PATHS.admin.deliveries;
  const { data: delivery, isPending, error, refetch } = useDelivery(id);
  const school = useSchool(delivery?.schoolId ?? '');
  const isTeacherPage = kind === 'teachers';
  const validKind = isTeacherPage || kind === 'students';
  const tabName = isTeacherPage ? 'Teachers' : 'Students';
  usePageTitle(validKind ? tabName : 'Page not found', delivery?.label ?? 'Deliveries');

  let content;
  if (validKind && isPending) {
    content = (
      <div role="status" aria-label="Loading delivery" className="space-y-6">
        <Skeleton className="h-44" />
        <Skeleton className="h-11" />
        <Skeleton className="h-36" />
        <Skeleton className="h-64" />
      </div>
    );
  } else if (!validKind || !delivery || isNotFoundError(error)) {
    // A failed background refetch keeps the panel, so picked students are not lost.
    content = (
      <RecordError
        resource={validKind ? 'Delivery' : 'Page'}
        error={validKind ? error : null}
        backTo={backTo}
        backLabel="Back to deliveries"
        onRetry={() => void refetch()}
      />
    );
  } else {
    content = (
      <>
        <DeliveryBanner delivery={delivery} schoolName={school.data?.name} />
        <DeliveryTabs
          tabs={[
            { label: 'Teachers', to: PATHS.admin.deliveryTeachers(id) },
            { label: 'Students', to: PATHS.admin.deliveryStudents(id) },
          ]}
          state={state}
        />
        <DeliverySetupHint
          delivery={delivery}
          tab={isTeacherPage ? 'teachers' : 'students'}
          state={state}
        />
        {isTeacherPage ? (
          <DeliveryTeachersPanel delivery={delivery} />
        ) : (
          <DeliveryStudentsPanel delivery={delivery} />
        )}
      </>
    );
  }

  return (
    <div className="max-w-7xl space-y-6">
      <Breadcrumb
        items={[{ label: 'Deliveries', to: backTo }, { label: delivery?.label ?? 'Delivery' }]}
      />
      {content}
    </div>
  );
}
