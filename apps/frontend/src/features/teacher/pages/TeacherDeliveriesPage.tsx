import { PageTips } from '@/components/ui/page-tips';
import { Inbox, Presentation } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState, ListError } from '@/components/list/ListStates';
import { ListToolbar, SearchBox, type FilterOption } from '@/components/list/ListToolbar';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { useDeliveries } from '@/features/admin/deliveries/queries';
import {
  DELIVERIES_PAGE_SIZE,
  type DeliveryStatusFilter,
} from '@/features/deliveries/config/deliveries.config';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { useTeacherDashboardDeliveries } from '../dashboard/queries';
import { TeacherDeliveryCard } from '../deliveries/components/TeacherDeliveryCard';

/** Active comes first, so it is the default. Admins start with all deliveries instead. */
const STATUS_FILTERS: FilterOption<DeliveryStatusFilter>[] = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INACTIVE', label: 'Inactive' },
  { value: 'ALL', label: 'All' },
];

const COUNT_LABELS: Record<DeliveryStatusFilter, string> = {
  ACTIVE: 'Active deliveries',
  INACTIVE: 'Inactive deliveries',
  ALL: 'Assigned deliveries',
};

const NOT_ASSIGNED_HELP = 'Ask your SteamX admin to add you to a delivery.';

const TIPS = [
  'A delivery is one course for one of your classes. If one is missing, ask your SteamX admin to add you.',
  'Finish grading before the subscription ends. After that you can look, but not grade or release.',
  'The system sends no emails. Tell students about new work and date changes yourself.',
];

export function TeacherDeliveriesPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', STATUS_FILTERS);
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useDeliveries({
    page: list.page,
    limit: DELIVERIES_PAGE_SIZE,
    q: list.q,
    status: status === 'ALL' ? undefined : status,
  });
  // One request for every active delivery. The cards work without it.
  const summaries = useTeacherDashboardDeliveries();
  const summaryById = new Map(summaries.data?.map((summary) => [summary.deliveryId, summary]));

  return (
    <section className="space-y-6" aria-labelledby="teacher-deliveries-title">
      <BrandBackdrop className="rounded-3xl p-6 text-brand-navy lg:p-8">
        <div className="relative max-w-2xl">
          <div className="flex items-center gap-1">
            <h1 id="teacher-deliveries-title" className="text-2xl font-semibold">
              My deliveries
            </h1>
            <PageTips tips={TIPS} />
          </div>
          <p className="mt-1 text-sm">The classes you teach.</p>
          <div className="mt-6">
            <p className="text-2xl font-semibold">
              {data && !isPlaceholderData ? data.total : '—'}
            </p>
            <p className="mt-1 text-xs">{list.q ? 'Matching deliveries' : COUNT_LABELS[status]}</p>
          </div>
        </div>
      </BrandBackdrop>

      <FilterBar
        tabs={
          <ListToolbar
            variant="tabs"
            filters={STATUS_FILTERS}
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
      </FilterBar>

      <ListResults
        label="Delivery results"
        data={data}
        isRefreshing={isPlaceholderData}
        onPageChange={list.setPage}
      >
        {isPending ? (
          <p role="status" aria-label="Loading deliveries" className="p-8 text-center text-sm">
            Loading deliveries…
          </p>
        ) : isError ? (
          <ListError error={error} onRetry={() => void refetch()} />
        ) : data.items.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.items.map((delivery) => (
              <TeacherDeliveryCard
                key={delivery.id}
                delivery={delivery}
                summary={summaryById.get(delivery.id)}
              />
            ))}
          </div>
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
    </section>
  );
}
