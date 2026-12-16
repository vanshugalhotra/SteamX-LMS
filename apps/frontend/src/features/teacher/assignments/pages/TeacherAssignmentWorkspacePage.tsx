import { useQueries } from '@tanstack/react-query';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useOutletContext } from 'react-router';
import { ClipboardList } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ListToolbar } from '@/components/list/ListToolbar';
import { Pagination } from '@/components/ui/pagination';
import { SearchBox } from '@/components/list/ListToolbar';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { useTeacherDeliverySearch } from '@/features/teacher/deliveries/queries';
import { ApiError } from '@/lib/api-client';
import type { TeacherOutletContext } from '../../components/TeacherLayout';
import { fetchAllDeliveryAssignments } from '../api/api';
import { PATHS } from '@/lib/paths';
import { useListParams } from '@/lib/use-list-params';
import { TEACHER_ASSIGNMENT_PAGE_SIZE, TEACHER_ASSIGNMENT_STATUS_FILTERS } from '../config';
import type { DeliveryAssignmentStatusFilter, DeliveryAssignmentSummary } from '../model/types';
import { AssignmentLifecycleActions } from '../components/AssignmentLifecycleActions';

interface WorkspaceAssignment {
  deliveryId: string;
  deliveryName: string;
  assignment: DeliveryAssignmentSummary;
}

function formatDueDate(value: string | null) {
  if (!value) return 'No due date';
  return `Due ${new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(value))}`;
}

export function TeacherAssignmentWorkspacePage() {
  const { search, setSearch, q, filter, setFilter, page, setPage } =
    useListParams<DeliveryAssignmentStatusFilter>('ALL');
  const outletContext = useOutletContext<TeacherOutletContext | null>();
  const headerSlot = outletContext?.headerSlot ?? null;
  const setHeaderSlotActive = outletContext?.setHeaderSlotActive;

  useEffect(() => {
    if (!setHeaderSlotActive) return;
    setHeaderSlotActive(true);
    return () => {
      setHeaderSlotActive(false);
    };
  }, [setHeaderSlotActive]);

  const deliveries = useTeacherDeliverySearch(undefined, true);
  const deliveryItems = deliveries.data ?? [];
  const assignmentQueries = useQueries({
    queries: deliveryItems.map((delivery) => ({
      queryKey: ['teacher-delivery-assignments', 'workspace', delivery.id, filter],
      queryFn: () =>
        fetchAllDeliveryAssignments(delivery.id, filter === 'ALL' ? undefined : filter),
    })),
  });

  const isPending = deliveries.isPending || assignmentQueries.some((query) => query.isPending);
  const isError = deliveries.isError || assignmentQueries.some((query) => query.isError);
  const forbidden =
    (deliveries.error instanceof ApiError && deliveries.error.status === 403) ||
    assignmentQueries.some(
      (query) => query.error instanceof ApiError && query.error.status === 403,
    );
  const rows: WorkspaceAssignment[] = deliveryItems.flatMap((delivery, index) =>
    (assignmentQueries[index]?.data ?? []).map((assignment) => ({
      deliveryId: delivery.id,
      deliveryName: delivery.displayName,
      assignment,
    })),
  );
  const normalizedSearch = q.toLowerCase();
  const visibleRows = normalizedSearch
    ? rows.filter((row) =>
        `${row.assignment.title} ${row.deliveryName}`.toLowerCase().includes(normalizedSearch),
      )
    : rows;
  const pageRows = visibleRows.slice(
    (page - 1) * TEACHER_ASSIGNMENT_PAGE_SIZE,
    page * TEACHER_ASSIGNMENT_PAGE_SIZE,
  );

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(visibleRows.length / TEACHER_ASSIGNMENT_PAGE_SIZE));
    if (page > maxPage) setPage(maxPage);
  }, [visibleRows.length, page, setPage]);
  const retry = () => {
    void Promise.all([deliveries.refetch(), ...assignmentQueries.map((query) => query.refetch())]);
  };

  return (
    <section className="space-y-6" aria-labelledby="teacher-assignment-workspace-title">
      {headerSlot &&
        createPortal(
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Search classes and assignments"
            label="Search classes and assignments"
            shortcut
            iconPosition="start"
          />,
          headerSlot,
        )}

      <BrandBackdrop className="rounded-3xl p-6 text-brand-navy lg:p-8">
        <div className="relative max-w-2xl">
          <h1 id="teacher-assignment-workspace-title" className="text-2xl font-semibold">
            Assignments
          </h1>
          <p className="mt-1 text-sm">Set work for your classes and track what is open.</p>
          <div className="mt-6">
            <p className="text-2xl font-semibold">{isPending ? '—' : visibleRows.length}</p>
            <p className="mt-1 text-xs">
              {filter === 'ALL' ? 'Open now' : `${filter.toLowerCase()} assignments`}
            </p>
          </div>
        </div>
      </BrandBackdrop>

      <div className="flex flex-wrap items-center justify-between gap-3">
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

      {isPending ? (
        <p role="status" aria-label="Loading assignments" className="p-8 text-center text-sm">
          Loading assignments…
        </p>
      ) : isError ? (
        <div role="alert" className="space-y-3">
          <Alert>
            {forbidden
              ? "You don't have access to these assignments."
              : "We couldn't load assignments. Please try again."}
          </Alert>
          {!forbidden && (
            <Button variant="secondary" onClick={retry}>
              Try again
            </Button>
          )}
        </div>
      ) : pageRows.length ? (
        <section aria-label="Assignment results" className="space-y-3">
          {pageRows.map(({ deliveryId, deliveryName, assignment }) => (
            <article
              key={assignment.id}
              className="rounded-2xl border border-gray-200 bg-white p-5"
            >
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-100 text-brand-navy">
                  <ClipboardList className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={PATHS.teacher.deliveryAssignment(deliveryId, assignment.id)}
                        state={{ from: PATHS.teacher.assignments }}
                        className="text-sm font-semibold text-brand-navy underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
                      >
                        {assignment.title}
                      </Link>
                      <p className="mt-1 text-xs text-gray-600">{deliveryName}</p>
                      <p className="mt-1 text-xs text-gray-600">
                        {formatDueDate(assignment.dueAt)}
                      </p>
                    </div>
                    <Badge
                      variant={
                        assignment.status === 'PUBLISHED'
                          ? 'success'
                          : assignment.status === 'DRAFT'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {assignment.status === 'PUBLISHED'
                        ? 'Open'
                        : assignment.status === 'DRAFT'
                          ? 'Draft'
                          : 'Closed'}
                    </Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {assignment.submissionCount > 0 && (
                      <Link
                        to={PATHS.teacher.deliveryAssignmentSubmissions(deliveryId, assignment.id)}
                        className="inline-flex h-9 items-center rounded-lg bg-brand-navy px-4 text-sm font-medium text-white outline-none hover:bg-brand-navy/90 focus-visible:ring-4 focus-visible:ring-ring/40"
                      >
                        Grade submissions
                      </Link>
                    )}
                    <Link
                      to={PATHS.teacher.deliveryAssignmentEdit(deliveryId, assignment.id)}
                      className="inline-flex h-9 items-center rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-foreground outline-none hover:bg-gray-100 focus-visible:ring-4 focus-visible:ring-ring/40"
                    >
                      Edit
                    </Link>
                    <AssignmentLifecycleActions
                      deliveryId={deliveryId}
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
          {visibleRows.length > TEACHER_ASSIGNMENT_PAGE_SIZE && (
            <Pagination
              page={page}
              limit={TEACHER_ASSIGNMENT_PAGE_SIZE}
              total={visibleRows.length}
              onPageChange={setPage}
            />
          )}
        </section>
      ) : (
        <div className="rounded-2xl bg-gray-50 px-6 py-12 text-center">
          <p className="text-sm font-semibold">
            {filter === 'ALL'
              ? 'No assignments exist for your deliveries.'
              : 'No assignments match this status.'}
          </p>
        </div>
      )}
    </section>
  );
}
