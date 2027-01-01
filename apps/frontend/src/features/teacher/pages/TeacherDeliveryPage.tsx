import { useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { courseThumbnailKey, COURSE_THUMBNAILS } from '@/components/course/course-thumbnails';
import { TeacherDeliveryLayout } from '../components/TeacherDeliveryLayout';
import { DeliveryReleaseOutline } from '@/features/deliveries/components/DeliveryReleaseOutline';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useDelivery, useDeliveryReleaseOutline } from '@/features/deliveries/queries';
import { usePageTitle } from '@/lib/use-page-title';

const TIPS = [
  'Missing a lesson? STEAMX may have archived it. Students who already had it can still open it.',
  'Unreleasing a lesson also hides its assignments, submitted work and grades until you release it again.',
  'Releasing late? Check the due dates of its assignments first, or students may be overdue at once.',
  'STEAMX can update a lesson at any time. Look through it before class.',
];

export function TeacherDeliveryPage() {
  const { id = '' } = useParams();
  const deliveryQuery = useDelivery(id);
  const outlineQuery = useDeliveryReleaseOutline(id);
  const delivery = deliveryQuery.data;
  usePageTitle(delivery?.label ?? 'Delivery', 'My deliveries');
  const outline = outlineQuery.data;
  const error = getLoadError(deliveryQuery) ?? getLoadError(outlineQuery);
  const retry = () => {
    void Promise.all([deliveryQuery.refetch(), outlineQuery.refetch()]);
  };

  let content;
  if (!id) {
    content = <Alert>Delivery not found.</Alert>;
  } else if (deliveryQuery.isPending || outlineQuery.isPending) {
    content = (
      <div role="status" aria-label="Loading lessons" className="space-y-4">
        <Skeleton className="h-20" />
        <Skeleton className="h-64" />
        <Skeleton className="h-20" />
      </div>
    );
  } else if (error) {
    content = (
      <RecordError
        resource="Delivery"
        error={error}
        backTo={PATHS.teacher.deliveries}
        backLabel="Back to deliveries"
        onRetry={retry}
      />
    );
  } else if (!delivery || !outline) {
    content = <Alert>Delivery details could not be loaded.</Alert>;
  } else {
    content = (
      <DeliveryReleaseOutline
        key={id}
        deliveryId={id}
        outline={outline}
        colors={COURSE_THUMBNAILS[courseThumbnailKey(delivery.course)]}
        releaseDisabled={isDeliveryBlocked(delivery)}
        lessonHref={(lessonId) => PATHS.teacher.deliveryLesson(id, lessonId)}
      />
    );
  }

  return (
    <TeacherDeliveryLayout
      deliveryId={id}
      delivery={delivery}
      isPending={deliveryQuery.isPending}
      subtitle="Students see only the lessons you release. Lessons added later must be released too."
      tips={TIPS}
    >
      {content}
    </TeacherDeliveryLayout>
  );
}
