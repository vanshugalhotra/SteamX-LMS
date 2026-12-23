import { useParams } from 'react-router';
import { RecordError } from '@/components/ui/record-error';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { PATHS } from '@/lib/paths';
import { DeliveryStudentsPanel } from '../components/DeliveryStudentsPanel';
import { DeliveryTeachersPanel } from '../components/DeliveryTeachersPanel';
import { useDelivery } from '../queries';

export function DeliveryManagementPage() {
  const { id = '', kind = '' } = useParams();
  const { data: delivery, isPending, error, refetch } = useDelivery(id);
  const isTeacherPage = kind === 'teachers';
  const validKind = isTeacherPage || kind === 'students';
  const title = isTeacherPage ? 'Assign teachers' : 'Enroll students';
  const subtitle = isTeacherPage
    ? 'Assign teachers from this school to the delivery.'
    : 'Enroll active students from this school in the delivery.';

  let content;
  if (!validKind || error) {
    content = (
      <RecordError
        resource={validKind ? 'Delivery' : 'Page'}
        error={validKind ? error : null}
        backTo={PATHS.admin.deliveries}
        backLabel="Back to deliveries"
        onRetry={() => void refetch()}
      />
    );
  } else if (isPending) {
    content = (
      <p role="status" className="p-8 text-center text-sm text-gray-600">
        Loading delivery…
      </p>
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
      title={title}
      subtitle={delivery ? `${delivery.displayName} · ${subtitle}` : subtitle}
      backTo={PATHS.admin.deliveries}
      backLabel="Deliveries"
      tag={
        delivery
          ? delivery.subscriptionActive
            ? 'Subscription active'
            : 'Subscription inactive'
          : undefined
      }
      tagVariant={delivery?.subscriptionActive ? 'success' : 'warning'}
    >
      {content}
    </FormPageLayout>
  );
}
