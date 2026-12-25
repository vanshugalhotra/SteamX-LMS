import { useState } from 'react';
import { Link } from 'react-router';
import { ErrorState } from '@/components/ui/error-state';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { DeliveryStatusBadges } from '@/features/deliveries/components/DeliveryStatusBadges';
import { PATHS } from '@/lib/paths';
import { useDeliveries } from '../../deliveries/queries';

const PAGE_SIZE = 5;

/** Read-only: teachers are added and removed on the delivery itself. */
export function TeacherDeliveriesPanel({ teacherId }: { teacherId: string }) {
  const [page, setPage] = useState(1);
  const { data, isPending, error, refetch } = useDeliveries({ page, limit: PAGE_SIZE, teacherId });

  let content;
  if (isPending) {
    content = (
      <div role="status" aria-label="Loading deliveries">
        <Skeleton className="h-16" />
      </div>
    );
  } else if (error) {
    content = <ErrorState error={error} onRetry={() => void refetch()} />;
  } else if (data.total === 0) {
    content = <p className="text-sm text-gray-600">Not assigned to any delivery yet.</p>;
  } else {
    content = (
      <>
        <ul className="divide-y divide-gray-200">
          {data.items.map((delivery) => (
            <li
              key={delivery.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0">
                <Link
                  to={PATHS.admin.deliveryTeachers(delivery.id)}
                  className="text-sm font-semibold underline-offset-2 hover:underline"
                >
                  {delivery.displayName}
                </Link>
                <p className="text-xs text-gray-600">{delivery.course.title}</p>
              </div>
              <DeliveryStatusBadges
                status={delivery.status}
                subscriptionActive={delivery.subscriptionActive}
              />
            </li>
          ))}
        </ul>
        {data.total > PAGE_SIZE && (
          <Pagination
            page={data.page}
            limit={data.limit}
            total={data.total}
            onPageChange={setPage}
          />
        )}
      </>
    );
  }

  return (
    <section
      aria-labelledby="teacher-deliveries-title"
      className="rounded-2xl border border-gray-200 bg-white p-5 lg:p-6"
    >
      <h2 id="teacher-deliveries-title" className="mb-3 text-lg font-semibold">
        Assigned deliveries
      </h2>
      {content}
    </section>
  );
}
