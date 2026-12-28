/** Shows what archiving a course affects. Mount it only while the archive dialog is open. */
import { Alert } from '@/components/ui/alert';
import { useDeliveries } from '@/features/admin/deliveries/queries';
import { useSubscriptions } from '@/features/admin/subscriptions/queries';
import { useCourseOutline } from '../queries';

const isPublished = ({ status }: { status: string }) => status === 'ACTIVE';

export function CourseArchiveImpact({ courseId }: { courseId: string }) {
  // Only `total` is used, so ask for a single row.
  const active = { page: 1, limit: 1, courseId, status: 'ACTIVE' } as const;
  const subscriptions = useSubscriptions(active);
  const deliveries = useDeliveries(active);
  const outline = useCourseOutline(courseId);

  if (subscriptions.isPending || deliveries.isPending || outline.isPending) {
    return (
      <p role="status" className="text-sm text-neutral-600">
        Checking what uses this course…
      </p>
    );
  }

  const modules = outline.data?.modules;
  // A count that failed to load is left out: it must not block archiving.
  const counts = [
    // Terms of one school and course cannot overlap, so this total is also the number of schools.
    { label: 'Schools with an active subscription', total: subscriptions.data?.total },
    { label: 'Active deliveries', total: deliveries.data?.total },
    { label: 'Published modules', total: modules?.filter(isPublished).length },
    {
      label: 'Published lessons',
      total: modules?.flatMap((module) => module.lessons).filter(isPublished).length,
    },
  ].filter(({ total }) => total !== undefined);
  if (counts.length === 0) return null;
  const inUse = Boolean(subscriptions.data?.total) || Boolean(deliveries.data?.total);

  return (
    <div className="space-y-3">
      {inUse && (
        <Alert variant="warning" title="Schools are using this course">
          Students keep the lessons they have, but teachers can’t release the rest and subscriptions
          can’t be renewed. To only stop offering it, don’t create new subscriptions.
        </Alert>
      )}
      <dl className="space-y-1 rounded-lg bg-neutral-100 px-4 py-3 text-sm">
        {counts.map(({ label, total }) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-neutral-600">{label}</dt>
            <dd className="font-semibold">{total?.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
