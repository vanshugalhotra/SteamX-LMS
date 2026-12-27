import { useQueries } from '@tanstack/react-query';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useOutletContext } from 'react-router';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState, ListError } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { getDeliveryStatus, isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import { useTeacherDeliverySearch } from '@/features/teacher/deliveries/queries';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import type { TeacherOutletContext } from '../../components/TeacherLayout';
import { AssignmentRow } from '../components/AssignmentRow';
import { NewAssignmentButtons } from '../components/NewAssignmentButtons';
import { ASSIGNMENT_VIEWS, TEACHER_ASSIGNMENT_PAGE_SIZE, type AssignmentView } from '../config';
import { countToGrade } from '../model/assignment';
import { isDueWithinWeek } from '../model/due-date';
import type { DeliveryAssignmentSummary } from '../model/types';
import { allDeliveryAssignmentsQueryOptions } from '../queries';

type WorkspaceView = AssignmentView | 'DUE_THIS_WEEK';

/** "Due this week" is opened from its number in the header, not from the toolbar. */
const VIEWS: { value: WorkspaceView }[] = [...ASSIGNMENT_VIEWS, { value: 'DUE_THIS_WEEK' }];
const PAST_OPTIONS = [{ value: 'hide' }, { value: 'show' }] as const;

interface WorkspaceRow {
  delivery: Delivery;
  assignment: DeliveryAssignmentSummary;
}

function isInView({ delivery, assignment }: WorkspaceRow, view: WorkspaceView) {
  if (view === 'ALL') return true;
  // Nothing can be graded or handed in for a past delivery.
  if (view === 'TO_GRADE') return !isDeliveryBlocked(delivery) && countToGrade(assignment) > 0;
  if (view === 'DUE_THIS_WEEK') {
    return (
      !isDeliveryBlocked(delivery) &&
      assignment.status === 'PUBLISHED' &&
      isDueWithinWeek(assignment.dueAt)
    );
  }
  return assignment.status === view;
}

function deliveryContext(delivery: Delivery) {
  return isDeliveryBlocked(delivery)
    ? `${delivery.displayName} · ${getDeliveryStatus(delivery).label}`
    : delivery.displayName;
}

export function TeacherAssignmentWorkspacePage() {
  const list = useUrlListParams();
  const [view, setView] = list.option('view', VIEWS);
  const [past, setPast] = list.option('past', PAST_OPTIONS);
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
  const currentDeliveries = (deliveries.data ?? []).filter((item) => !isDeliveryBlocked(item));
  const shownDeliveries = past === 'show' ? (deliveries.data ?? []) : currentDeliveries;
  const queries = useQueries({
    queries: shownDeliveries.map((delivery) => allDeliveryAssignmentsQueryOptions(delivery.id)),
  });
  const loaded = shownDeliveries.map((delivery, index) => ({ delivery, query: queries[index] }));

  const isPending = deliveries.isPending || queries.some((query) => query.isPending);
  const failed = loaded.filter(({ query }) => query.isError);
  const rows: WorkspaceRow[] = loaded.flatMap(({ delivery, query }) =>
    (query.data ?? []).map((assignment) => ({ delivery, assignment })),
  );
  const search = list.q.toLowerCase();
  const visibleRows = rows.filter(
    (row) =>
      isInView(row, view) &&
      `${row.assignment.title} ${row.delivery.displayName}`.toLowerCase().includes(search),
  );
  const pageRows = visibleRows.slice(
    (list.page - 1) * TEACHER_ASSIGNMENT_PAGE_SIZE,
    list.page * TEACHER_ASSIGNMENT_PAGE_SIZE,
  );

  const rowsIn = (counted: WorkspaceView) => rows.filter((row) => isInView(row, counted));
  const numbers: { view: WorkspaceView; label: string; count: number }[] = [
    {
      view: 'TO_GRADE',
      label: 'To grade',
      count: rowsIn('TO_GRADE').reduce((sum, row) => sum + countToGrade(row.assignment), 0),
    },
    { view: 'DUE_THIS_WEEK', label: 'Due this week', count: rowsIn('DUE_THIS_WEEK').length },
    { view: 'DRAFT', label: 'Drafts', count: rowsIn('DRAFT').length },
  ];

  let content;
  if (isPending) {
    content = (
      <p role="status" aria-label="Loading assignments" className="p-8 text-center text-sm">
        Loading assignments…
      </p>
    );
  } else if (deliveries.isError) {
    content = <ListError error={deliveries.error} onRetry={() => void deliveries.refetch()} />;
  } else if (pageRows.length > 0) {
    content = (
      <div className="space-y-3">
        {pageRows.map(({ delivery, assignment }) => (
          <AssignmentRow
            key={assignment.id}
            delivery={delivery}
            assignment={assignment}
            context={deliveryContext(delivery)}
          />
        ))}
      </div>
    );
  } else if (failed.length === 0 || rows.length > 0) {
    content = (
      <ListEmptyState
        plural="assignments"
        description={
          currentDeliveries.length > 0
            ? 'Create one from scratch, or start from a template.'
            : 'You have no active deliveries. Ask your SteamX admin to add you to one.'
        }
        hasFilters={view !== 'ALL' || list.q !== ''}
        onClearFilters={list.clear}
      />
    );
  }

  return (
    <section className="space-y-6" aria-labelledby="teacher-assignment-workspace-title">
      {headerSlot &&
        createPortal(
          <SearchBox
            value={list.search}
            onChange={list.setSearch}
            placeholder="Search classes and assignments"
            label="Search classes and assignments"
            maxLength={LIST_SEARCH_MAX_LENGTH}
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
          <p className="mt-1 text-sm">Set work for your classes and grade it.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {numbers.map((number) => (
              <button
                key={number.view}
                type="button"
                aria-pressed={view === number.view}
                onClick={() => {
                  setView(view === number.view ? 'ALL' : number.view);
                }}
                className="min-w-28 rounded-xl bg-white/60 px-4 py-3 text-left outline-none hover:bg-white/80 focus-visible:ring-4 focus-visible:ring-ring/40 aria-pressed:bg-white"
              >
                <span className="block text-2xl font-semibold">
                  {isPending ? '—' : number.count}
                </span>
                <span className="text-xs">{number.label}</span>
              </button>
            ))}
          </div>
        </div>
      </BrandBackdrop>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <ListToolbar
          variant="segmented"
          className="flex-wrap"
          filters={ASSIGNMENT_VIEWS}
          filter={view}
          onFilterChange={setView}
          filterLabel="Filter assignments"
        />
        <Checkbox
          label="Include past deliveries"
          checked={past === 'show'}
          onChange={(event) => {
            setPast(event.target.checked ? 'show' : 'hide');
          }}
        />
        <div className="ml-auto">
          <NewAssignmentButtons deliveries={currentDeliveries} />
        </div>
      </div>

      {failed.map(({ delivery, query }) => (
        <Alert
          key={delivery.id}
          action={
            <Button
              variant="secondary"
              size="sm"
              loading={query.isFetching}
              onClick={() => void query.refetch()}
            >
              Retry
            </Button>
          }
        >
          Couldn&apos;t load {delivery.displayName}.
        </Alert>
      ))}
      <ListResults
        label="Assignment results"
        data={
          isPending
            ? undefined
            : {
                page: list.page,
                limit: TEACHER_ASSIGNMENT_PAGE_SIZE,
                total: visibleRows.length,
              }
        }
        isRefreshing={false}
        onPageChange={list.setPage}
      >
        {content}
      </ListResults>
    </section>
  );
}
