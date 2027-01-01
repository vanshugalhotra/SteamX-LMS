import { Inbox, Presentation } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState, ListError } from '@/components/list/ListStates';
import { ListToolbar, SearchBox, type FilterOption } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { cardGridClass } from '@/components/ui/card-styles';
import { Skeleton } from '@/components/ui/skeleton';
import { useDeliveries } from '@/features/deliveries/queries';
import {
  DELIVERIES_PAGE_SIZE,
  DELIVERY_SORT_OPTIONS,
  type DeliveryStatusFilter,
} from '@/features/deliveries/config/deliveries.config';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { useTeacherDashboardDeliveries } from '../dashboard/queries';
import { TeacherDeliveryCard } from '../deliveries/components/TeacherDeliveryCard';
import { usePageTitle } from '@/lib/use-page-title';

/** Active comes first, so it is the default. Admins start with all deliveries instead. */
const STATUS_FILTERS: FilterOption<DeliveryStatusFilter>[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'ALL', label: 'All' },
];

const NOT_ASSIGNED_HELP = 'Ask your STEAMX admin to add you to a delivery.';

const TIPS = [
  'A delivery is one course for one of your classes. If one is missing, ask your STEAMX admin to add you.',
  'Finish grading before the subscription ends. After that you can look, but not grade or release.',
  'The system sends no emails. Tell students about new work and date changes yourself.',
];

/** Adds totals to the status tabs. They don't follow the search text. */
function useStatusTabs() {
  const params = { page: 1, limit: 1 };
  // The counts are a bonus: a tab whose count fails to load simply shows none.
  const totals: Record<DeliveryStatusFilter, number | undefined> = {
    ACTIVE: useDeliveries({ ...params, status: 'ACTIVE' }).data?.total,
    INACTIVE: useDeliveries({ ...params, status: 'INACTIVE' }).data?.total,
    ALL: useDeliveries(params).data?.total,
  };
  return STATUS_FILTERS.map((filter) => ({ ...filter, count: totals[filter.value] }));
}

export function TeacherDeliveriesPage() {
  usePageTitle('My deliveries');
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', STATUS_FILTERS);
  const [sort, setSort] = list.option('sort', DELIVERY_SORT_OPTIONS);
  const tabs = useStatusTabs();
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useDeliveries({
    page: list.page,
    limit: DELIVERIES_PAGE_SIZE,
    q: list.q,
    status: status === 'ALL' ? undefined : status,
    sort,
  });
  // One request for every active delivery. The cards work without it.
  const summaries = useTeacherDashboardDeliveries();
  const summaryById = new Map(summaries.data?.map((summary) => [summary.deliveryId, summary]));

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="My deliveries"
        description="Open a class to release lessons, follow its students and grade their work."
        tips={TIPS}
      />

      <FilterBar
        tabs={
          <ListToolbar
            filters={tabs}
            filter={status}
            onFilterChange={setStatus}
            filterLabel="Filter by delivery status"
          />
        }
      >
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          label="Search my deliveries"
          placeholder="Search by course, name or year"
          maxLength={LIST_SEARCH_MAX_LENGTH}
        />
        <SortSelect options={DELIVERY_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>

      <ListResults
        label="Delivery results"
        data={data}
        isRefreshing={isPlaceholderData}
        onPageChange={list.setPage}
      >
        {isPending ? (
          <div role="status" aria-label="Loading deliveries" className={cardGridClass}>
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-88" />
            ))}
          </div>
        ) : isError ? (
          <ListError error={error} onRetry={() => void refetch()} />
        ) : data.items.length > 0 ? (
          <ul className={cardGridClass}>
            {data.items.map((delivery) => (
              <li key={delivery.id} className="min-w-0">
                <TeacherDeliveryCard delivery={delivery} summary={summaryById.get(delivery.id)} />
              </li>
            ))}
          </ul>
        ) : status === 'ACTIVE' && !list.q ? (
          <EmptyState
            icon={Inbox}
            title="No active deliveries"
            description={NOT_ASSIGNED_HELP}
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setStatus('ALL');
                }}
              >
                Show all
              </Button>
            }
          />
        ) : (
          <ListEmptyState
            icon={Presentation}
            plural="deliveries"
            description={NOT_ASSIGNED_HELP}
            hasFilters={list.q !== '' || status !== 'ALL'}
            onClearFilters={list.clear}
          />
        )}
      </ListResults>
    </div>
  );
}
