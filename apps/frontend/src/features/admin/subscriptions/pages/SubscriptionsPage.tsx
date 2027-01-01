import { CalendarRange, School } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState, ListError } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { AsyncSelect } from '@/components/ui/async-select';
import { cardGridClass } from '@/components/ui/card-styles';
import { Skeleton } from '@/components/ui/skeleton';
import { CourseFilter } from '@/features/admin/courses/components/CourseFilter';
import { useAnySchoolSearch, useSchoolNames } from '@/features/admin/schools/queries';
import { PATHS, withParams } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { SubscriptionCard } from '../components/SubscriptionCard';
import {
  SUBSCRIPTIONS_PAGE_SIZE,
  SUBSCRIPTION_SORT_OPTIONS,
  SUBSCRIPTION_STATUS_FILTERS,
} from '../config/subscriptions.config';
import type { SubscriptionListParams, SubscriptionStatusFilter } from '../model/types';
import { useSubscriptions } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

const TIPS = [
  'When a subscription ends, students lose lessons, work and grades. Teachers can look but not grade or release. Renewing brings everything back.',
  'Renew instead of creating a new delivery. Students, work and grades continue.',
  'Revoking is not a pause. Access ends at once.',
];

/** Adds totals to the status tabs. They follow the school and course but not the search text. */
function useStatusTabs(scope: Pick<SubscriptionListParams, 'schoolId' | 'courseId'>) {
  const params = { ...scope, page: 1, limit: 1 };
  // The counts are a bonus: a tab whose count fails to load simply shows none.
  const totals: Record<SubscriptionStatusFilter, number | undefined> = {
    ACTIVE: useSubscriptions({ ...params, status: 'ACTIVE' }).data?.total,
    UPCOMING: useSubscriptions({ ...params, status: 'UPCOMING' }).data?.total,
    EXPIRED: useSubscriptions({ ...params, status: 'EXPIRED' }).data?.total,
    ALL: useSubscriptions(params).data?.total,
  };
  return SUBSCRIPTION_STATUS_FILTERS.map((filter) => ({ ...filter, count: totals[filter.value] }));
}

export function SubscriptionsPage() {
  usePageTitle('Subscriptions');
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', SUBSCRIPTION_STATUS_FILTERS);
  const [schoolId, setSchoolId] = list.id('schoolId');
  const [courseId, setCourseId] = list.id('courseId');
  const [sort, setSort] = list.option('sort', SUBSCRIPTION_SORT_OPTIONS);
  const scope = { schoolId: schoolId || undefined, courseId: courseId || undefined };
  const tabs = useStatusTabs(scope);
  const { data, isPending, error, isPlaceholderData, refetch } = useSubscriptions({
    ...scope,
    page: list.page,
    limit: SUBSCRIPTIONS_PAGE_SIZE,
    q: list.q,
    status: status === 'ALL' ? undefined : status,
    sort,
  });
  const schoolNames = useSchoolNames();
  const returnState = useReturnState();
  const createPath = withParams(PATHS.admin.subscriptionNew, { schoolId, courseId });

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Subscriptions"
        description="Choose which schools can use each course, for how long, and how many deliveries they can run."
        add={{ label: 'New subscription', to: createPath, state: returnState }}
        tips={TIPS}
      />

      <FilterBar
        tabs={
          <ListToolbar
            filters={tabs}
            filter={status}
            onFilterChange={setStatus}
            filterLabel="Filter by subscription status"
          />
        }
      >
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          label="Search subscriptions"
          placeholder="Search by course or school"
          maxLength={LIST_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <div className="w-full sm:max-w-48">
          <AsyncSelect
            aria-label="Filter by school"
            icon={School}
            value={schoolId}
            onChange={setSchoolId}
            useSearch={useAnySchoolSearch}
            initialLabel={schoolNames.get(schoolId)}
            placeholder="All schools"
          />
        </div>
        <div className="w-full sm:max-w-48">
          <CourseFilter value={courseId} onChange={setCourseId} />
        </div>
        <SortSelect options={SUBSCRIPTION_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>

      <ListResults
        label="Subscriptions"
        data={data}
        isRefreshing={isPlaceholderData}
        onPageChange={list.setPage}
      >
        {isPending ? (
          <div role="status" aria-label="Loading subscriptions" className={cardGridClass}>
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-88" />
            ))}
          </div>
        ) : !data ? (
          <ListError error={error} onRetry={() => void refetch()} />
        ) : data.items.length ? (
          <ul className={cardGridClass}>
            {data.items.map((subscription) => (
              <li key={subscription.id} className="min-w-0">
                <SubscriptionCard subscription={subscription} />
              </li>
            ))}
          </ul>
        ) : (
          <ListEmptyState
            icon={CalendarRange}
            // Active is the default view, so other terms may exist even without any filter.
            plural={status === 'ACTIVE' ? 'active subscriptions' : 'subscriptions'}
            description="A subscription lets one school use one course between two dates. Upcoming and expired ones are under All."
            add={{ label: 'New subscription', to: createPath }}
            hasFilters={list.q !== '' || status !== 'ACTIVE' || schoolId !== '' || courseId !== ''}
            onClearFilters={list.clear}
          />
        )}
      </ListResults>
    </div>
  );
}
