import { PageTips } from '@/components/ui/page-tips';
import { Plus, Presentation, School } from 'lucide-react';
import { AsyncSelect } from '@/components/ui/async-select';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { FilterBar } from '@/components/list/FilterBar';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState, ListError } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { getCourseAccent } from '@/lib/course-accent';
import { useCourses } from '@/features/admin/courses/queries';
import { useAnySchoolSearch, useSchoolNames } from '@/features/admin/schools/queries';
import { PATHS, withParams } from '@/lib/paths';
import { useReturnState } from '@/lib/use-return-state';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import {
  DELIVERIES_PAGE_SIZE,
  DELIVERY_SORT_OPTIONS,
  DELIVERY_STATUS_FILTERS,
} from '../config/deliveries.config';
import { useDeliveries } from '../queries';
import { DeliveryCard } from '../components/DeliveryCard';

const TIPS = [
  'A delivery is one school’s run of one course in one academic year. The school needs a subscription first.',
  'When you change teachers, add the new one before you remove the old one.',
  'Deactivating a delivery hides the course from its students. Their work and grades are kept.',
];

export function DeliveriesPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', DELIVERY_STATUS_FILTERS);
  const [schoolId, setSchoolId] = list.id('schoolId');
  const [courseId, setCourseId] = list.id('courseId');
  const [sort, setSort] = list.option('sort', DELIVERY_SORT_OPTIONS);
  const courses = useCourses({ page: 1, limit: 100, q: '' });
  const { data, isPending, error, isPlaceholderData, refetch } = useDeliveries({
    page: list.page,
    limit: DELIVERIES_PAGE_SIZE,
    q: list.q,
    schoolId: schoolId || undefined,
    courseId: courseId || undefined,
    status: status === 'ALL' ? undefined : status,
    sort,
  });
  const schoolNames = useSchoolNames();
  const returnState = useReturnState();
  const createPath = withParams(PATHS.admin.deliveryNew, { schoolId, courseId });

  return (
    <div className="space-y-6">
      <BrandBackdrop className="rounded-3xl p-6 text-brand-navy lg:p-8">
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex items-center gap-1">
              <h1 className="text-2xl font-semibold">Deliveries</h1>
              <PageTips tips={TIPS} />
            </div>
            <p className="mt-1 text-xs">
              Run a course for a class, assign teachers, and enroll students.
            </p>
          </div>
          <ButtonLink to={createPath} state={returnState} variant="brand" className="rounded-full">
            <Plus className="size-4" aria-hidden="true" />
            Create delivery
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
      {courses.isError && (
        <div role="alert" className="space-y-2">
          <Alert>We couldn&apos;t load the course filters.</Alert>
          <Button variant="secondary" onClick={() => void courses.refetch()}>
            Retry course filters
          </Button>
        </div>
      )}
      <FilterBar
        tabs={
          <ListToolbar
            variant="tabs"
            filters={DELIVERY_STATUS_FILTERS}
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
        <SortSelect options={DELIVERY_SORT_OPTIONS} value={sort} onChange={setSort} />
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
        ) : !data ? (
          <ListError error={error} onRetry={() => void refetch()} />
        ) : data.items.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.items.map((delivery) => (
              <DeliveryCard
                key={delivery.id}
                delivery={delivery}
                schoolName={
                  schoolNames.get(delivery.schoolId) ?? `School ${delivery.schoolId.slice(0, 8)}`
                }
              />
            ))}
          </div>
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
