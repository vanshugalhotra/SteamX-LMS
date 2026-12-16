import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { CalendarDays, ClipboardList, Eye, EyeOff, Pencil } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Pagination } from '@/components/ui/pagination';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { ListToolbar } from '@/components/list/ListToolbar';
import { useDelivery, useDeliveryReleaseOutline } from '@/features/deliveries/queries';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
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
import { AssignmentLifecycleActions } from '../components/AssignmentLifecycleActions';

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(value))
    : 'No due date';
}

function statusBadge(status: DeliveryAssignmentStatus) {
  if (status === 'PUBLISHED') return <Badge variant="success">Open</Badge>;
  if (status === 'DRAFT') return <Badge variant="warning">Draft</Badge>;
  return <Badge variant="neutral">Closed</Badge>;
}

function relativeDueDate(value: string | null) {
  if (!value) return null;
  const due = new Date(value);
  const now = new Date();
  const days = Math.ceil((due.getTime() - now.getTime()) / 86_400_000);
  if (days > 1) return `In ${String(days)} days`;
  if (days === 1) return 'In 1 day';
  if (days === 0) return 'Due today';
  if (days === -1) return '1 day overdue';
  return `${String(Math.abs(days))} days overdue`;
}

export function TeacherAssignmentsPage() {
  const { id = '' } = useParams();
  const { filter, setFilter, page, setPage } = useListParams<DeliveryAssignmentStatusFilter>('ALL');
  const delivery = useDelivery(id);
  const releaseOutline = useDeliveryReleaseOutline(id);
  const assignments = useDeliveryAssignments(id, {
    page,
    limit: TEACHER_ASSIGNMENT_PAGE_SIZE,
    ...(filter === 'ALL' ? {} : { status: filter }),
  });

  useEffect(() => {
    if (!assignments.data) return;
    const maxPage = Math.max(1, Math.ceil(assignments.data.total / assignments.data.limit));
    if (page > maxPage) setPage(maxPage);
  }, [assignments.data, page, setPage]);

  const onRetry = () => {
    void Promise.all([delivery.refetch(), assignments.refetch(), releaseOutline.refetch()]);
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
    const releasedLessons =
      releaseOutline.data?.modules.flatMap((module) =>
        module.lessons
          .filter((lesson) => lesson.released)
          .map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            releasedAt: lesson.releasedAt,
          })),
      ) ?? [];
    content = (
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section
          aria-label="Assignment results"
          className="overflow-hidden rounded-2xl border border-gray-200 bg-white"
        >
          {data.items.length ? (
            <div className="divide-y divide-gray-200">
              {data.items.map((assignment: DeliveryAssignmentSummary) => (
                <article key={assignment.id} className="p-5">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-100 text-brand-navy">
                      <ClipboardList className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link
                            to={PATHS.teacher.deliveryAssignment(id, assignment.id)}
                            state={{ from: PATHS.teacher.deliveryAssignments(id) }}
                            className="text-sm font-semibold text-brand-navy underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
                          >
                            {assignment.title}
                          </Link>
                          <p className="mt-1 text-xs text-gray-600">
                            {delivery.data.course.title} - {delivery.data.academicYear}
                          </p>
                        </div>
                        {statusBadge(assignment.status)}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-600">
                        {assignment.dueAt ? (
                          <>
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays className="size-3.5" aria-hidden="true" />
                              Due {formatDate(assignment.dueAt)}
                            </span>
                            {relativeDueDate(assignment.dueAt) && (
                              <span className="font-medium text-brand-navy">
                                {relativeDueDate(assignment.dueAt)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <CalendarDays className="size-3.5" aria-hidden="true" />
                            No due date
                          </span>
                        )}
                        {assignment.status === 'PUBLISHED' ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-teal-700">
                            <Eye className="size-3.5" aria-hidden="true" />
                            Visible to students
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <EyeOff className="size-3.5" aria-hidden="true" />
                            {assignment.status === 'DRAFT'
                              ? 'Hidden from students until published'
                              : 'Hidden from students'}
                          </span>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {assignment.submissionCount > 0 && (
                          <ButtonLink
                            to={PATHS.teacher.deliveryAssignmentSubmissions(id, assignment.id)}
                            variant="brand"
                            size="sm"
                            className="rounded-lg"
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            Grade submissions
                          </ButtonLink>
                        )}
                        <ButtonLink
                          to={PATHS.teacher.deliveryAssignmentEdit(id, assignment.id)}
                          variant="outline"
                          size="sm"
                          className="rounded-lg"
                          aria-label={`Edit ${assignment.title}`}
                        >
                          Edit
                        </ButtonLink>
                        <AssignmentLifecycleActions
                          deliveryId={id}
                          assignmentId={assignment.id}
                          title={assignment.title}
                          status={assignment.status}
                          submissionCount={assignment.submissionCount}
                          className="contents"
                        />
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="px-6 py-14 text-center">
              <div className="mx-auto grid size-16 place-items-center rounded-full bg-teal-100">
                <span className="relative grid size-9 place-items-center rounded-full bg-teal-400 text-brand-navy">
                  <span aria-hidden="true" className="text-lg font-bold">
                    +
                  </span>
                </span>
              </div>
              <p className="mt-5 text-sm font-semibold">
                {hasFilter
                  ? 'No assignments match this status.'
                  : 'No assignments for this class yet'}
              </p>
              {!hasFilter && (
                <p className="mx-auto mt-1 max-w-md text-sm text-gray-600">
                  Create one from scratch, or start from an active template for this delivery.
                </p>
              )}
              {!hasFilter && (
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <ButtonLink
                    to={PATHS.teacher.deliveryAssignmentNew(id)}
                    variant="brand"
                    size="sm"
                    className="rounded-xl"
                  >
                    Create assignment
                  </ButtonLink>
                  <ButtonLink
                    to={PATHS.teacher.deliveryAssignmentTemplate(id)}
                    variant="coralOutline"
                    size="sm"
                    className="rounded-xl"
                  >
                    Use template
                  </ButtonLink>
                </div>
              )}
            </div>
          )}
          {data.total > 0 && (
            <div className="border-t border-gray-200 p-3">
              <Pagination
                page={data.page}
                limit={data.limit}
                total={data.total}
                onPageChange={setPage}
              />
            </div>
          )}
        </section>
        <aside
          aria-label="Lesson release"
          className="h-fit rounded-2xl border border-gray-200 bg-white p-5"
        >
          <h2 className="text-sm font-semibold">Lesson release</h2>
          <p className="mt-1 text-xs text-gray-600">
            {String(releasedLessons.length)} lessons released
          </p>
          {releaseOutline.isPending ? (
            <p role="status" className="mt-4 text-xs text-gray-600">
              Loading released lessons…
            </p>
          ) : releaseOutline.isError ? (
            <div className="mt-4 space-y-2">
              <Alert>We couldn&apos;t load lesson release.</Alert>
              <Button variant="secondary" size="sm" onClick={() => void releaseOutline.refetch()}>
                Retry
              </Button>
            </div>
          ) : releasedLessons.length ? (
            <ul className="mt-4 space-y-4">
              {releasedLessons.slice(0, 6).map((lesson) => (
                <li key={lesson.id} className="flex gap-3">
                  <span className="mt-1 size-2 shrink-0 rounded-full bg-teal-400" />
                  <div>
                    <p className="text-xs font-semibold">{lesson.title}</p>
                    {lesson.releasedAt && (
                      <p className="mt-1 text-[11px] text-gray-600">
                        Released{' '}
                        {new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(
                          new Date(lesson.releasedAt),
                        )}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-xs text-gray-600">No lessons have been released.</p>
          )}
        </aside>
      </div>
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
      {delivery.data && (
        <BrandBackdrop className="mb-5 rounded-3xl p-6 text-brand-navy lg:p-8">
          <div className="relative max-w-2xl">
            <h2 className="text-2xl font-semibold">{delivery.data.displayName}</h2>
            <p className="mt-1 text-sm">
              {delivery.data.course.title}: {delivery.data.academicYear}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Badge variant={delivery.data.status === 'ACTIVE' ? 'success' : 'neutral'}>
                {delivery.data.status}
              </Badge>
              <Badge variant={delivery.data.subscriptionActive ? 'success' : 'warning'}>
                {delivery.data.subscriptionActive ? 'Subscription active' : 'Subscription inactive'}
              </Badge>
            </div>
          </div>
        </BrandBackdrop>
      )}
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
        <div className="ml-auto flex flex-wrap gap-2">
          <ButtonLink
            to={PATHS.teacher.deliveryAssignmentTemplate(id)}
            variant="coralOutline"
            size="sm"
            className="rounded-full"
          >
            Use template
          </ButtonLink>
          <ButtonLink
            to={PATHS.teacher.deliveryAssignmentNew(id)}
            variant="brand"
            size="sm"
            className="rounded-full"
          >
            Create assignment
          </ButtonLink>
        </div>
      </div>
      {content}
    </FormPageLayout>
  );
}
