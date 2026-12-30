import { BookOpen } from 'lucide-react';
import { CardList } from '@/components/list/CardList';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { PATHS } from '@/lib/paths';
import { useUrlListParams } from '@/lib/use-url-list-params';
import {
  COURSE_SORT_OPTIONS,
  COURSE_STATUS_FILTERS,
  COURSES_PAGE_SIZE,
  COURSES_SEARCH_MAX_LENGTH,
} from '../config/courses.config';
import { CourseCard } from '../components/CourseCard';
import { CourseCardMenu } from '../components/CourseCardMenu';
import type { Course, CourseStatusFilter } from '../model/types';
import { useCourses } from '../queries';

const TIPS = [
  'Publish in order: course, module, lesson.',
  'To stop offering a course, don’t create new subscriptions. Don’t archive a course while schools are using it.',
  'Every school shares the same course. Changes reach all of them at once.',
];

const countParams = (status: CourseStatusFilter) => ({
  page: 1,
  limit: 1,
  status: status === 'ALL' ? undefined : status,
});

function courseCard(course: Course) {
  return {
    id: course.id,
    to: PATHS.admin.courseCurriculum(course.id),
    content: <CourseCard course={course} />,
    menu: <CourseCardMenu course={course} />,
  };
}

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
  // The counts are a bonus: a tab whose count fails to load simply shows none.
  const statusCounts: Record<CourseStatusFilter, number | undefined> = {
    ALL: useCourses(countParams('ALL')).data?.total,
    DRAFT: useCourses(countParams('DRAFT')).data?.total,
    ACTIVE: useCourses(countParams('ACTIVE')).data?.total,
    ARCHIVED: useCourses(countParams('ARCHIVED')).data?.total,
  };
  const filters = COURSE_STATUS_FILTERS.map(({ value, label }) => ({
    value,
    label,
    count: statusCounts[value],
  }));

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Courses & Lessons"
        description="Create courses and build their modules and lessons. Select a course to open its curriculum."
        add={{ label: 'Add course', to: PATHS.admin.courseNew }}
        tips={TIPS}
      />

      <FilterBar
        tabs={
          <ListToolbar
            filters={filters}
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
        <CardList
          rows={data?.items}
          toCard={courseCard}
          isPending={isPending}
          isError={isError}
          onRetry={() => void refetch()}
          empty={
            <ListEmptyState
              icon={BookOpen}
              plural="courses"
              description="Create your first course, then add modules and lessons to it."
              add={{ label: 'Add first course', to: PATHS.admin.courseNew }}
              hasFilters={list.q !== '' || status !== 'ALL'}
              onClearFilters={list.clear}
            />
          }
          error={error}
          loadingLabel="Loading courses"
        />
      </ListResults>
    </div>
  );
}
