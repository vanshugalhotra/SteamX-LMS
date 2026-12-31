import { useState } from 'react';
import { ChevronRight, Presentation } from 'lucide-react';
import { Link } from 'react-router';
import { FormSection } from '@/components/form/FormSection';
import { ButtonLink } from '@/components/ui/button-link';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { DeliveryStatusBadge } from '@/features/deliveries/components/DeliveryStatusBadge';
import { PATHS } from '@/lib/paths';
import { useDeliveries } from '@/features/deliveries/queries';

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
    content = (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-4">
        <p className="min-w-0 flex-1 basis-56 text-sm text-neutral-600">
          Not on any delivery yet, so this teacher sees no courses.
        </p>
        <ButtonLink to={PATHS.admin.deliveries} variant="secondary" size="sm">
          Go to deliveries
        </ButtonLink>
      </div>
    );
  } else {
    content = (
      <>
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {data.items.map((delivery) => (
            <li key={delivery.id}>
              <Link
                to={PATHS.admin.deliveryTeachers(delivery.id)}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-neutral-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
              >
                <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="min-w-0 wrap-anywhere">
                    <span className="block text-sm font-semibold text-neutral-900">
                      {delivery.displayName}
                    </span>
                    <span className="block text-xs text-neutral-600">{delivery.course.title}</span>
                  </span>
                  <DeliveryStatusBadge
                    status={delivery.status}
                    subscriptionActive={delivery.subscriptionActive}
                  />
                </span>
                <ChevronRight
                  className="size-4 shrink-0 text-neutral-500"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </Link>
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
    <Card>
      <FormSection
        title="Assigned deliveries"
        description="Open a delivery to add or remove its teachers."
        icon={Presentation}
      >
        {content}
      </FormSection>
    </Card>
  );
}
