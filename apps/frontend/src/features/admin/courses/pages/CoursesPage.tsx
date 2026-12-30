import { PageTips } from '@/components/ui/page-tips';
import { BookOpen, Plus } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState, ListError } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { ButtonLink } from '@/components/ui/button-link';
import { PATHS } from '@/lib/paths';
import { useUrlListParams } from '@/lib/use-url-list-params';
import {
  COURSE_SORT_OPTIONS,
  COURSE_STATUS_FILTERS,
  COURSES_PAGE_SIZE,
  COURSES_SEARCH_MAX_LENGTH,
} from '../config/courses.config';
import { CourseCard } from '../components/CourseCard';
import { CourseHero } from '../components/CourseHero';
import { useCourses } from '../queries';

const TIPS = [
  'Publish in order: course, module, lesson.',
  'To stop offering a course, don’t create new subscriptions. Don’t archive a course while schools are using it.',
  'Every school shares the same course. Changes reach all of them at once.',
];

export function CoursesPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', COURSE_STATUS_FILTERS);
  const [sort, setSort] = list.option('sort', COURSE_SORT_OPTIONS);
  const { data, isPending, isError, error, isPlaceholderData, refetch } = useCourses({
    page: list.page,
    limit: COURSES_PAGE_SIZE,
    q: list.q,
    status: status === 'ALL' ? undefined : status,
    sort,
  });

  return (
    <div className="space-y-6">
      <CourseHero>
        <div className="max-w-xl">
          <div className="flex items-center gap-1">
            <h1 className="text-2xl font-semibold">Courses &amp; Lessons</h1>
            <PageTips tips={TIPS} />
          </div>
          <p className="mt-1 text-xs">
            Choose a course to manage its details and build its curriculum.
          </p>
          <ButtonLink
            to={PATHS.admin.courseNew}
            className="mt-5 rounded-full bg-brand-navy text-white hover:bg-brand-navy/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add course
          </ButtonLink>
        </div>
      </CourseHero>

      <FilterBar
        tabs={
          <ListToolbar
            filters={COURSE_STATUS_FILTERS}
            filter={status}
            onFilterChange={setStatus}
            filterLabel="Filter by course status"
            variant="tabs"
          />
        }
      >
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by course title"
          label="Search courses"
          maxLength={COURSES_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <SortSelect options={COURSE_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>

      <ListResults data={data} isRefreshing={isPlaceholderData} onPageChange={list.setPage}>
        {isPending ? (
          <div
            className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
            role="status"
            aria-label="Loading courses"
          >
            {Array.from({ length: COURSES_PAGE_SIZE }, (_, index) => (
              <div key={index} className="h-64 animate-pulse rounded-3xl bg-gray-100" />
            ))}
          </div>
        ) : isError ? (
          <ListError error={error} onRetry={() => void refetch()} />
        ) : !data.items.length ? (
          <ListEmptyState
            icon={BookOpen}
            plural="courses"
            description="Create your first course, then add modules and lessons to it."
            add={{ label: 'Add first course', to: PATHS.admin.courseNew }}
            hasFilters={list.q !== '' || status !== 'ALL'}
            onClearFilters={list.clear}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.items.map((course) => (
              <CourseCard key={course.id} course={course} />
            ))}
          </div>
        )}
      </ListResults>
    </div>
  );
}
