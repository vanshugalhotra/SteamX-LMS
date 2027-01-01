import { ClipboardList, Presentation } from 'lucide-react';
import { useQueries } from '@tanstack/react-query';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState, ListError } from '@/components/list/ListStates';
import { ListToolbar, SearchBox, type FilterOption } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Alert } from '@/components/ui/alert';
import { AsyncSelect } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { getDeliveryStatus, isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import { useTeacherDeliverySearch } from '@/features/teacher/deliveries/queries';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { AssignmentRow } from '../components/AssignmentRow';
import { NewAssignmentButtons } from '../components/NewAssignmentButtons';
import {
  ASSIGNMENT_SORTS,
  ASSIGNMENT_VIEWS,
  TEACHER_ASSIGNMENT_PAGE_SIZE,
  type AssignmentView,
} from '../config';
import { countToGrade } from '../model/assignment';
import { isDueWithinWeek } from '@/lib/due-date';
import type { DeliveryAssignmentSort, DeliveryAssignmentSummary } from '../model/types';
import { allDeliveryAssignmentsQueryOptions } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

type WorkspaceView = AssignmentView | 'DUE_THIS_WEEK';

const VIEWS: FilterOption<WorkspaceView>[] = ASSIGNMENT_VIEWS.flatMap((option) =>
  option.value === 'TO_GRADE'
    ? [option, { value: 'DUE_THIS_WEEK' as const, label: 'Due this week' }]
    : [option],
);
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

/** The same order as the API gives inside one delivery: no due date comes last. */
function compareRows(a: WorkspaceRow, b: WorkspaceRow, sort: DeliveryAssignmentSort) {
  if (sort === 'updated') {
    return Date.parse(b.assignment.updatedAt) - Date.parse(a.assignment.updatedAt);
  }
  const dueTime = ({ assignment }: WorkspaceRow) =>
    assignment.dueAt ? Date.parse(assignment.dueAt) : Number.MAX_SAFE_INTEGER;
  return dueTime(a) - dueTime(b);
}

function deliveryContext(delivery: Delivery) {
  return isDeliveryBlocked(delivery)
    ? `${delivery.displayName} · ${getDeliveryStatus(delivery).label}`
    : delivery.displayName;
}

const TIPS = [
  'Check questions, correct answers and the due date before you publish. Questions are locked after the first submission.',
  'An assignment linked to a lesson appears when that lesson is released.',
  'Students see changes to a published assignment as soon as you save.',
  'The system sends no emails. Tell students about new work and date changes yourself.',
];

export function TeacherAssignmentWorkspacePage() {
  usePageTitle('Assignments');
  const list = useUrlListParams();
  const [view, setView] = list.option('view', VIEWS);
  const [sort, setSort] = list.option('sort', ASSIGNMENT_SORTS);
  const [deliveryId, setDeliveryId] = list.id('deliveryId');
  const [past] = list.option('past', PAST_OPTIONS);
  const deliveries = useTeacherDeliverySearch(undefined, true);
  const currentDeliveries = (deliveries.data ?? []).filter((item) => !isDeliveryBlocked(item));
  const listedDeliveries = past === 'show' ? (deliveries.data ?? []) : currentDeliveries;
  const chosenDelivery = deliveries.data?.find(({ id }) => id === deliveryId);
  // A link to a past delivery works even while past deliveries are hidden.
  const shownDeliveries = deliveryId ? (chosenDelivery ? [chosenDelivery] : []) : listedDeliveries;
  const deliveryOptions = listedDeliveries.map(({ id, displayName }) => ({
    value: id,
    label: displayName,
  }));
  const queries = useQueries({
    queries: shownDeliveries.map((delivery) => allDeliveryAssignmentsQueryOptions(delivery.id)),
  });
  const loaded = shownDeliveries.map((delivery, index) => ({ delivery, query: queries[index] }));

  const isPending = deliveries.isPending || queries.some((query) => query.isPending);
  const failed = loaded.filter(({ query }) => query.isError && !query.data);
  const rows: WorkspaceRow[] = loaded.flatMap(({ delivery, query }) =>
    (query.data ?? []).map((assignment) => ({ delivery, assignment })),
  );
  const search = list.q.toLowerCase();
  const visibleRows = rows
    .filter(
      (row) =>
        isInView(row, view) &&
        `${row.assignment.title} ${row.delivery.displayName}`.toLowerCase().includes(search),
    )
    .sort((a, b) => compareRows(a, b, sort));
  const pageRows = visibleRows.slice(
    (list.page - 1) * TEACHER_ASSIGNMENT_PAGE_SIZE,
    list.page * TEACHER_ASSIGNMENT_PAGE_SIZE,
  );

  // The counts follow the chosen delivery, but not the search text.
  const tabs = VIEWS.map((option) => ({
    ...option,
    count: isPending ? undefined : rows.filter((row) => isInView(row, option.value)).length,
  }));

  let content;
  if (isPending) {
    content = (
      <div role="status" aria-label="Loading assignments" className="space-y-3">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24" />
        ))}
      </div>
    );
  } else if (deliveries.isError && !deliveries.data) {
    content = <ListError error={deliveries.error} onRetry={() => void deliveries.refetch()} />;
  } else if (pageRows.length > 0) {
    content = (
      <ul className="space-y-3">
        {pageRows.map(({ delivery, assignment }) => (
          <li key={assignment.id}>
            <AssignmentRow
              delivery={delivery}
              assignment={assignment}
              context={deliveryContext(delivery)}
            />
          </li>
        ))}
      </ul>
    );
  } else if (failed.length === 0 || rows.length > 0) {
    content = (
      <ListEmptyState
        icon={ClipboardList}
        plural="assignments"
        description={
          currentDeliveries.length > 0
            ? 'Create one from scratch, or start from a template.'
            : 'You have no active deliveries. Ask your STEAMX admin to add you to one.'
        }
        hasFilters={view !== 'ALL' || list.q !== '' || deliveryId !== ''}
        onClearFilters={list.clear}
      />
    );
  }

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Assignments"
        description="Set work for your classes and grade it."
        tips={TIPS}
      >
        <NewAssignmentButtons deliveries={currentDeliveries} onBanner />
      </ListPageHeader>

      <FilterBar
        tabs={
          <ListToolbar
            filters={tabs}
            filter={view}
            onFilterChange={setView}
            filterLabel="Filter assignments"
          />
        }
      >
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          label="Search assignments"
          placeholder="Search by title or class"
          maxLength={LIST_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <div className="w-full sm:max-w-64">
          <AsyncSelect
            aria-label="Filter by delivery"
            icon={Presentation}
            value={deliveryId}
            onChange={setDeliveryId}
            useSearch={(search) => ({
              ...staticOptionSearch(deliveryOptions, search),
              isPending: deliveries.isPending,
              isError: deliveries.isError && !deliveries.data,
            })}
            initialLabel={chosenDelivery?.displayName}
            placeholder={past === 'show' ? 'All deliveries' : 'All current deliveries'}
          />
        </div>
        <Switch
          label="Show past deliveries"
          checked={past === 'show'}
          onCheckedChange={(show) => {
            const hidesChosen = !show && chosenDelivery && isDeliveryBlocked(chosenDelivery);
            list.update({
              past: show ? 'show' : '',
              ...(hidesChosen && { deliveryId: '' }),
            });
          }}
        />
        <SortSelect options={ASSIGNMENT_SORTS} value={sort} onChange={setSort} />
      </FilterBar>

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
    </div>
  );
}
