import { CourseCover } from '@/components/course/CourseCover';
import { courseThumbnailKey } from '@/components/course/course-thumbnails';
import type { Delivery } from '@/features/deliveries/model/types';
import { plural } from '@/lib/plural';

/** Beside a new assignment: which class gets it. Teachers often run the same course twice. */
export function AssignmentDeliveryCard({ delivery }: { delivery: Delivery }) {
  return (
    <section
      aria-label="Delivery"
      className="overflow-hidden rounded-lg border border-border bg-white"
    >
      <CourseCover thumbnail={courseThumbnailKey(delivery.course)} className="h-24" />
      <div className="p-4 sm:px-5">
        <p className="text-base font-semibold wrap-anywhere text-neutral-900">
          {delivery.displayName}
        </p>
        <p className="mt-0.5 text-sm text-neutral-600">
          {plural(delivery.activeStudentCount, 'active student')}
        </p>
      </div>
    </section>
  );
}
