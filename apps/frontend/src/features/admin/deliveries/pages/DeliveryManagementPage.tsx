import { useLocation, useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { useSchool } from '@/features/admin/schools/queries';
import { getReturnPath } from '@/features/auth/model/redirects';
import { getDeliveryStatus } from '@/features/deliveries/model/status';
import { isNotFoundError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { DeliveryStudentsPanel } from '../components/DeliveryStudentsPanel';
import { DeliveryTabs } from '../components/DeliveryTabs';
import { DeliveryTeachersPanel } from '../components/DeliveryTeachersPanel';
import { useDelivery } from '../queries';

export function DeliveryManagementPage() {
  const { id = '', kind = '' } = useParams();
  const { state } = useLocation() as { state: unknown };
  const backTo = getReturnPath(state) ?? PATHS.admin.deliveries;
  const { data: delivery, isPending, error, refetch } = useDelivery(id);
  const school = useSchool(delivery?.schoolId ?? '');
  const isTeacherPage = kind === 'teachers';
  const validKind = isTeacherPage || kind === 'students';
  const status = delivery && getDeliveryStatus(delivery);

  let content;
  if (validKind && isPending) {
    content = (
      <p role="status" className="p-8 text-center text-sm text-neutral-600">
        Loading delivery…
      </p>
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
    content = isTeacherPage ? (
      <DeliveryTeachersPanel delivery={delivery} />
    ) : (
      <DeliveryStudentsPanel delivery={delivery} />
    );
  }

  return (
    <FormPageLayout
      title={delivery?.displayName ?? 'Delivery'}
      subtitle={school.data?.name ?? 'Assign teachers and enroll students.'}
      backTo={backTo}
      backLabel="Deliveries"
      tag={status?.label}
      tagVariant={status?.variant}
      tabs={delivery && validKind ? <DeliveryTabs deliveryId={id} state={state} /> : undefined}
    >
      {content}
    </FormPageLayout>
  );
}
