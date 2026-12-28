import { useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { RecordError } from '@/components/ui/record-error';
import { TeacherDeliveryLayout } from '../components/TeacherDeliveryLayout';
import { DeliveryReleaseOutline } from '@/features/deliveries/components/DeliveryReleaseOutline';
import { DeliveryStudentLessonProgress } from '@/features/deliveries/components/DeliveryStudentLessonProgress';
import { getStudentLessonReleaseProgress } from '@/features/deliveries/model/release-progress';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useDelivery, useDeliveryReleaseOutline } from '@/features/deliveries/queries';

export function TeacherDeliveryPage() {
  const { id = '' } = useParams();
  const deliveryQuery = useDelivery(id);
  const outlineQuery = useDeliveryReleaseOutline(id);
  const delivery = deliveryQuery.data;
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
      <p role="status" className="p-8 text-center text-sm text-gray-600">
        Loading delivery details…
      </p>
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
      <div className="space-y-7">
        <section
          aria-label="Student lesson release progress"
          className="rounded-3xl bg-gray-50 p-5"
        >
          <DeliveryStudentLessonProgress {...getStudentLessonReleaseProgress(outline)} />
        </section>
        <section aria-label="Course modules">
          <DeliveryReleaseOutline
            key={id}
            deliveryId={id}
            outline={outline}
            releaseDisabled={isDeliveryBlocked(delivery)}
            lessonHref={(lessonId) => PATHS.teacher.deliveryLesson(id, lessonId)}
          />
        </section>
      </div>
    );
  }

  return (
    <TeacherDeliveryLayout
      deliveryId={id}
      delivery={delivery}
      subtitle="Students see only the lessons you release. Lessons added later must be released too."
    >
      {content}
    </TeacherDeliveryLayout>
  );
}
