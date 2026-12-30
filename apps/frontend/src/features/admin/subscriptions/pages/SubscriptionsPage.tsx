import { PageTips } from '@/components/ui/page-tips';
import { CalendarRange, Plus, School } from 'lucide-react';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { AsyncSelect } from '@/components/ui/async-select';
import { FilterBar } from '@/components/list/FilterBar';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState, ListError } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { useCourses } from '@/features/admin/courses/queries';
import { useAnySchoolSearch, useSchoolNames } from '@/features/admin/schools/queries';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { PATHS, withParams } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import {
  SUBSCRIPTIONS_PAGE_SIZE,
  SUBSCRIPTION_SORT_OPTIONS,
  SUBSCRIPTION_STATUS_FILTERS,
} from '../config/subscriptions.config';
import { getCourseAccent } from '@/lib/course-accent';
import { SubscriptionCard } from '../components/SubscriptionCard';
import { useSubscriptions } from '../queries';

const TIPS = [
  'When a subscription ends, students lose lessons, work and grades. Teachers can look but not grade or release. Renewing brings everything back.',
  'Renew instead of creating a new delivery. Students, work and grades continue.',
  'Revoking is not a pause. Access ends at once.',
];

export function SubscriptionsPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', SUBSCRIPTION_STATUS_FILTERS);
  const [schoolId, setSchoolId] = list.id('schoolId');
  const [courseId, setCourseId] = list.id('courseId');
  const [sort, setSort] = list.option('sort', SUBSCRIPTION_SORT_OPTIONS);
  const schoolNames = useSchoolNames();
  const courses = useCourses({ page: 1, limit: 100, q: '' });
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useSubscriptions({
    page: list.page,
    limit: SUBSCRIPTIONS_PAGE_SIZE,
    q: list.q,
    schoolId: schoolId || undefined,
    courseId: courseId || undefined,
    status: status === 'ALL' ? undefined : status,
    sort,
  });
  const returnState = useReturnState();
  const createPath = withParams(PATHS.admin.subscriptionNew, { schoolId, courseId });

  return (
    <div className="space-y-6">
      <BrandBackdrop className="rounded-3xl p-6 text-brand-navy lg:p-8">
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex items-center gap-1">
              <h1 className="text-2xl font-semibold">Subscriptions</h1>
              <PageTips tips={TIPS} />
            </div>
            <p className="mt-1 text-xs">
              Control which schools can use each course, for how long, and how many deliveries they
              can run.
            </p>
          </div>
          <ButtonLink
            to={createPath}
            state={returnState}
            variant="secondary"
            size="sm"
            className="rounded-full bg-brand-navy text-white hover:bg-brand-navy/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            New subscription
          </ButtonLink>
        </div>
      </BrandBackdrop>

      <div
        className="flex max-w-full gap-2 overflow-x-auto pb-1 text-[11px] font-medium"
        role="group"
        aria-label="Filter by course"
      >
        <button
          type="button"
          aria-pressed={!courseId}
          onClick={() => {
            setCourseId('');
          }}
          className={`shrink-0 rounded-full px-4 py-2 ${!courseId ? 'bg-brand-navy text-white' : 'bg-brand-chip text-brand-navy'}`}
        >
          All courses
        </button>
        {courses.data?.items.map((course) => {
          const dotColor = getCourseAccent(course.id).split(' ')[0];
          return (
            <button
              key={course.id}
              type="button"
              aria-pressed={courseId === course.id}
              onClick={() => {
                setCourseId(course.id);
              }}
              className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 ${
                courseId === course.id
                  ? 'bg-brand-navy text-white'
                  : 'bg-brand-chip text-brand-navy'
              }`}
            >
              <span aria-hidden="true" className={`size-2 rounded-full ${dotColor}`} />
              {course.title}
            </button>
          );
        })}
        {courses.isPending && (
          <span role="status" className="px-3 py-2 text-gray-600">
            Loading courses…
          </span>
        )}
      </div>
      <FilterBar
        tabs={
          <ListToolbar
            variant="tabs"
            filters={SUBSCRIPTION_STATUS_FILTERS}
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
        />
        <div className="w-full sm:max-w-56">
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
        <SortSelect options={SUBSCRIPTION_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>

      <ListResults
        label="Subscriptions"
        data={data}
        isRefreshing={isPlaceholderData}
        onPageChange={list.setPage}
      >
        {isPending ? (
          <div
            role="status"
            aria-label="Loading subscriptions"
            className="grid gap-4 p-2 sm:grid-cols-2 xl:grid-cols-3"
          >
            {Array.from({ length: SUBSCRIPTIONS_PAGE_SIZE }, (_, index) => (
              <div key={index} className="h-72 animate-pulse rounded-3xl bg-white shadow-sm" />
            ))}
          </div>
        ) : isError ? (
          <ListError error={error} onRetry={() => void refetch()} />
        ) : data.items.length ? (
          <div className="grid gap-4 p-2 sm:grid-cols-2 xl:grid-cols-3">
            {data.items.map((subscription) => (
              <SubscriptionCard key={subscription.id} subscription={subscription} />
            ))}
          </div>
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
      {courses.isError && (
        <div role="alert" className="space-y-2">
          <Alert>We couldn&apos;t load the course filters.</Alert>
          <Button variant="secondary" onClick={() => void courses.refetch()}>
            Retry course filters
          </Button>
        </div>
      )}
    </div>
  );
}
