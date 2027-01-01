import { Presentation, School } from 'lucide-react';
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
import { DeliveryCard } from '../components/DeliveryCard';
import {
  DELIVERIES_PAGE_SIZE,
  DELIVERY_SORT_OPTIONS,
  DELIVERY_STATUS_FILTERS,
  type DeliveryStatusFilter,
} from '../config/deliveries.config';
import type { DeliveryListParams } from '../model/types';
import { useDeliveries } from '@/features/deliveries/queries';
import { usePageTitle } from '@/lib/use-page-title';

const TIPS = [
  'A delivery is one school’s run of one course in one academic year. The school needs a subscription first.',
  'When you change teachers, add the new one before you remove the old one.',
  'Deactivating a delivery hides the course from its students. Their work and grades are kept.',
];

/** Adds totals to the status tabs. They follow the school and course but not the search text. */
function useStatusTabs(scope: Pick<DeliveryListParams, 'schoolId' | 'courseId'>) {
  const params = { ...scope, page: 1, limit: 1 };
  // The counts are a bonus: a tab whose count fails to load simply shows none.
  const totals: Record<DeliveryStatusFilter, number | undefined> = {
    ALL: useDeliveries(params).data?.total,
    ACTIVE: useDeliveries({ ...params, status: 'ACTIVE' }).data?.total,
    INACTIVE: useDeliveries({ ...params, status: 'INACTIVE' }).data?.total,
  };
  return DELIVERY_STATUS_FILTERS.map((filter) => ({ ...filter, count: totals[filter.value] }));
}

export function DeliveriesPage() {
  usePageTitle('Deliveries');
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', DELIVERY_STATUS_FILTERS);
  const [schoolId, setSchoolId] = list.id('schoolId');
  const [courseId, setCourseId] = list.id('courseId');
  const [sort, setSort] = list.option('sort', DELIVERY_SORT_OPTIONS);
  const scope = { schoolId: schoolId || undefined, courseId: courseId || undefined };
  const tabs = useStatusTabs(scope);
  const { data, isPending, error, isPlaceholderData, refetch } = useDeliveries({
    ...scope,
    page: list.page,
    limit: DELIVERIES_PAGE_SIZE,
    q: list.q,
    status: status === 'ALL' ? undefined : status,
    sort,
  });
  const schoolNames = useSchoolNames();
  const returnState = useReturnState();
  const createPath = withParams(PATHS.admin.deliveryNew, { schoolId, courseId });

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Deliveries"
        description="Run a course for a class, assign its teachers and enroll its students."
        add={{ label: 'Create delivery', to: createPath, state: returnState }}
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
          label="Search deliveries"
          placeholder="Search by delivery, course or school"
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
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-80" />
            ))}
          </div>
        ) : !data ? (
          <ListError error={error} onRetry={() => void refetch()} />
        ) : data.items.length ? (
          <ul className={cardGridClass}>
            {data.items.map((delivery) => (
              <li key={delivery.id} className="min-w-0">
                <DeliveryCard delivery={delivery} schoolName={schoolNames.get(delivery.schoolId)} />
              </li>
            ))}
          </ul>
        ) : (
          <ListEmptyState
            icon={Presentation}
            plural="deliveries"
            description="A delivery runs one course for a class, with its teachers and students."
            add={{ label: 'Create first delivery', to: createPath }}
            hasFilters={list.q !== '' || status !== 'ALL' || schoolId !== '' || courseId !== ''}
            onClearFilters={list.clear}
          />
        )}
      </ListResults>
    </div>
  );
}
