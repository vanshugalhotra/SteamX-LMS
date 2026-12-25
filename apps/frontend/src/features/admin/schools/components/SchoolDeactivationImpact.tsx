/** Shows what is still running in a school. Mount it only while the deactivate dialog is open. */
import { useQuery } from '@tanstack/react-query';
import { deliveriesQueryOptions } from '@/features/admin/deliveries/queries';
import { subscriptionsQueryOptions } from '@/features/admin/subscriptions/queries';
import { usersQueryOptions } from '@/features/admin/users/queries';

export function SchoolDeactivationImpact({ schoolId }: { schoolId: string }) {
  // Only `total` is used, so ask for a single row.
  const active = { page: 1, limit: 1, schoolId, status: 'ACTIVE' } as const;
  const users = useQuery(usersQueryOptions({ ...active, q: '' }));
  const subscriptions = useQuery(subscriptionsQueryOptions(active));
  const deliveries = useQuery(deliveriesQueryOptions(active));

  if (users.isPending || subscriptions.isPending || deliveries.isPending) {
    return (
      <p role="status" className="text-sm text-neutral-600">
        Checking what is active in this school…
      </p>
    );
  }

  // A count that failed to load is left out: it must not block the deactivation.
  const counts = [
    { label: 'Active users', total: users.data?.total },
    { label: 'Active subscriptions', total: subscriptions.data?.total },
    { label: 'Active deliveries', total: deliveries.data?.total },
  ].filter(({ total }) => total !== undefined);
  if (counts.length === 0) return null;

  return (
    <dl className="space-y-1 rounded-lg bg-neutral-100 px-4 py-3 text-sm">
      {counts.map(({ label, total }) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="text-neutral-600">{label}</dt>
          <dd className="font-semibold">{total?.toLocaleString()}</dd>
        </div>
      ))}
    </dl>
  );
}
