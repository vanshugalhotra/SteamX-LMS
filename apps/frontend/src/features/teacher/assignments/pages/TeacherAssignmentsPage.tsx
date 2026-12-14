import { Link, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Pagination } from '@/components/ui/pagination';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { ListToolbar } from '@/components/list/ListToolbar';
import { useDelivery } from '@/features/deliveries/queries';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import { useListParams } from '@/lib/use-list-params';
import { TEACHER_ASSIGNMENT_PAGE_SIZE, TEACHER_ASSIGNMENT_STATUS_FILTERS } from '../config';
import type {
  DeliveryAssignmentStatus,
  DeliveryAssignmentStatusFilter,
  DeliveryAssignmentSummary,
} from '../model/types';
import { useDeliveryAssignments } from '../queries';

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(value),
      )
    : 'No due date';
}

function statusBadge(status: DeliveryAssignmentStatus) {
  if (status === 'PUBLISHED') return <Badge variant="success">{status}</Badge>;
  if (status === 'DRAFT') return <Badge variant="warning">{status}</Badge>;
  return <Badge variant="neutral">{status}</Badge>;
}

export function TeacherAssignmentsPage() {
  const { id = '' } = useParams();
  const { filter, setFilter, page, setPage } = useListParams<DeliveryAssignmentStatusFilter>('ALL');
  const delivery = useDelivery(id);
  const assignments = useDeliveryAssignments(id, {
    page,
    limit: TEACHER_ASSIGNMENT_PAGE_SIZE,
    ...(filter === 'ALL' ? {} : { status: filter }),
  });

  const onRetry = () => {
    void Promise.all([delivery.refetch(), assignments.refetch()]);
  };

  let content;
  if (!id) {
    content = <Alert>Delivery not found.</Alert>;
  } else if (delivery.isPending || assignments.isPending) {
    content = (
      <p role="status" aria-label="Loading assignments" className="p-8 text-center text-sm">
        Loading assignments…
      </p>
    );
  } else if (delivery.isError || assignments.isError) {
    const error = assignments.error ?? delivery.error;
    const forbidden = error instanceof ApiError && error.status === 403;
    const notFound = error instanceof ApiError && error.status === 404;
    content = (
      <div role="alert" className="space-y-3">
        <Alert>
          {notFound
            ? 'Delivery not found.'
            : forbidden
              ? "You don't have access to these assignments."
              : "We couldn't load assignments. Please try again."}
        </Alert>
        {!forbidden && !notFound && (
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    );
  } else {
    const data = assignments.data;
    const hasFilter = filter !== 'ALL';
    content = (
      <section aria-label="Assignment results" className="space-y-3">
        {data.items.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {data.items.map((assignment: DeliveryAssignmentSummary) => (
              <article
                key={assignment.id}
                className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={PATHS.teacher.deliveryAssignment(id, assignment.id)}
                      state={{ from: PATHS.teacher.deliveryAssignments(id) }}
                      className="text-sm font-semibold text-brand-navy underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
                    >
                      {assignment.title}
                    </Link>
                    <p className="mt-1 text-xs text-gray-600">{formatDate(assignment.dueAt)}</p>
                  </div>
                  {statusBadge(assignment.status)}
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-gray-50 px-2 py-3">
                    <dt className="text-[10px] text-gray-600">Items</dt>
                    <dd className="mt-1 text-sm font-semibold">{assignment.itemCount}</dd>
                  </div>
                  <div className="rounded-xl bg-gray-50 px-2 py-3">
                    <dt className="text-[10px] text-gray-600">Submissions</dt>
                    <dd className="mt-1 text-sm font-semibold">{assignment.submissionCount}</dd>
                  </div>
                  <div className="rounded-xl bg-gray-50 px-2 py-3">
                    <dt className="text-[10px] text-gray-600">Graded</dt>
                    <dd className="mt-1 text-sm font-semibold">{assignment.gradedCount}</dd>
                  </div>
                </dl>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {assignment.hasRubric && <Badge variant="neutral">Rubric</Badge>}
                    {assignment.allowResubmission && <Badge variant="neutral">Resubmission</Badge>}
                  </div>
                  <ButtonLink
                    to={PATHS.teacher.deliveryAssignment(id, assignment.id)}
                    state={{ from: PATHS.teacher.deliveryAssignments(id) }}
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    aria-label={`View ${assignment.title}`}
                  >
                    View details
                  </ButtonLink>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-gray-50 px-6 py-12 text-center">
            <p className="text-sm font-semibold">
              {hasFilter
                ? 'No assignments match this status.'
                : 'No assignments exist for this delivery.'}
            </p>
          </div>
        )}
        {data.total > 0 && (
          <Pagination
            page={data.page}
            limit={data.limit}
            total={data.total}
            onPageChange={setPage}
          />
        )}
      </section>
    );
  }

  const title = delivery.data?.displayName ?? 'Assignments';
  return (
    <FormPageLayout
      title={title}
      subtitle="Assignments for this delivery"
      backTo={PATHS.teacher.delivery(id)}
      backLabel="Delivery"
      className="max-w-6xl"
    >
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-gray-600">Status</span>
        <ListToolbar
          variant="segmented"
          filters={TEACHER_ASSIGNMENT_STATUS_FILTERS}
          filter={filter}
          onFilterChange={(value) => {
            setFilter(value);
            setPage(1);
          }}
          filterLabel="Filter by assignment status"
        />
      </div>
      {content}
    </FormPageLayout>
  );
}
