import { BookOpen, FileText, Layers } from 'lucide-react';
import { FilterBar } from '@/components/list/FilterBar';
import { ListPageHeader } from '@/components/list/ListPageHeader';
import { ListToolbar, SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { AsyncSelect } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { useCourseOutline, useCourses } from '@/features/admin/courses/queries';
import type {
  AssignmentTemplateListParams,
  AssignmentTemplateStatusFilter,
} from '@/features/assignments/model/types';
import { PATHS } from '@/lib/paths';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import { AssignmentTemplateResults } from '../components/AssignmentTemplateResults';
import {
  ASSIGNMENT_TEMPLATE_SORT_OPTIONS,
  ASSIGNMENT_TEMPLATE_STATUS_FILTERS,
  ASSIGNMENT_TEMPLATES_PAGE_SIZE,
} from '../config/assignment-templates.config';
import { useAssignmentTemplates } from '../queries';

const TIPS = [
  'Teachers can copy active assignments only. Check the questions and correct answers before you activate one.',
  'Later edits don’t reach copies teachers have already made.',
  'An active assignment can’t go back to Draft. Archive it to stop new copies.',
];

/** Adds totals to the status tabs. They follow the course filters but not the search text. */
function useStatusTabs(
  scope: Pick<AssignmentTemplateListParams, 'courseId' | 'moduleId' | 'lessonId'>,
) {
  const params = { ...scope, page: 1, limit: 1 };
  const totals: Record<AssignmentTemplateStatusFilter, number | undefined> = {
    ALL: useAssignmentTemplates(params).data?.total,
    DRAFT: useAssignmentTemplates({ ...params, status: 'DRAFT' }).data?.total,
    ACTIVE: useAssignmentTemplates({ ...params, status: 'ACTIVE' }).data?.total,
    ARCHIVED: useAssignmentTemplates({ ...params, status: 'ARCHIVED' }).data?.total,
  };
  return ASSIGNMENT_TEMPLATE_STATUS_FILTERS.map((filter) => ({
    ...filter,
    count: totals[filter.value],
  }));
}

const toOptions = (records: { id: string; title: string }[] = []) =>
  records.map(({ id, title }) => ({ value: id, label: title }));

export function AssignmentTemplatesPage() {
  const list = useUrlListParams();
  const [status, setStatus] = list.option('status', ASSIGNMENT_TEMPLATE_STATUS_FILTERS);
  const [sort, setSort] = list.option('sort', ASSIGNMENT_TEMPLATE_SORT_OPTIONS);
  const [courseId] = list.id('courseId');
  const [moduleParam] = list.id('moduleId');
  const [lessonParam, setLessonId] = list.id('lessonId');
  // A module only counts inside a course, and a lesson only inside a module.
  const moduleId = courseId ? moduleParam : '';
  const lessonId = moduleId ? lessonParam : '';
  const scope = {
    courseId: courseId || undefined,
    moduleId: moduleId || undefined,
    lessonId: lessonId || undefined,
  };
  const tabs = useStatusTabs(scope);
  const assignments = useAssignmentTemplates({
    ...scope,
    page: list.page,
    limit: ASSIGNMENT_TEMPLATES_PAGE_SIZE,
    status: status === 'ALL' ? undefined : status,
    q: list.q || undefined,
    sort,
  });

  const courses = useCourses({ page: 1, limit: 100, q: '' });
  const outline = useCourseOutline(courseId);
  const modules = outline.data?.modules;
  const module = modules?.find(({ id }) => id === moduleId);
  const courseOptions = toOptions(courses.data?.items);
  const moduleOptions = toOptions(modules);
  const lessonOptions = toOptions(module?.lessons);
  const outlineState = { isPending: outline.isPending, isError: outline.isError };

  return (
    <div className="space-y-6">
      <ListPageHeader
        title="Assignments"
        description="Quizzes and tasks that teachers can copy into their deliveries."
        add={{ label: 'Add assignment', to: PATHS.admin.assignmentTemplateNew }}
        tips={TIPS}
      />

      <FilterBar
        tabs={
          <ListToolbar
            variant="tabs"
            filters={tabs}
            filter={status}
            onFilterChange={setStatus}
            filterLabel="Filter by assignment status"
          />
        }
      >
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by assignment title"
          label="Search assignments"
          maxLength={LIST_SEARCH_MAX_LENGTH}
          className="min-w-60"
        />
        <div className="w-full sm:max-w-56">
          <AsyncSelect
            aria-label="Filter by course"
            icon={BookOpen}
            value={courseId}
            onChange={(id) => {
              list.update({ courseId: id, moduleId: '', lessonId: '' });
            }}
            useSearch={(search) => ({
              ...staticOptionSearch(courseOptions, search),
              isPending: courses.isPending,
              isError: courses.isError,
            })}
            initialLabel={courseOptions.find(({ value }) => value === courseId)?.label}
            placeholder="All courses"
          />
        </div>
        {/* Each of these appears once the one before it is chosen. */}
        {courseId && (
          <div className="w-full sm:max-w-48">
            <AsyncSelect
              aria-label="Filter by module"
              icon={Layers}
              value={moduleId}
              onChange={(id) => {
                list.update({ moduleId: id, lessonId: '' });
              }}
              useSearch={(search) => ({
                ...staticOptionSearch(moduleOptions, search),
                ...outlineState,
              })}
              initialLabel={module?.title}
              placeholder="All modules"
            />
          </div>
        )}
        {moduleId && (
          <div className="w-full sm:max-w-48">
            <AsyncSelect
              aria-label="Filter by lesson"
              icon={FileText}
              value={lessonId}
              onChange={setLessonId}
              useSearch={(search) => ({
                ...staticOptionSearch(lessonOptions, search),
                ...outlineState,
              })}
              initialLabel={lessonOptions.find(({ value }) => value === lessonId)?.label}
              placeholder="All lessons"
            />
          </div>
        )}
        <SortSelect options={ASSIGNMENT_TEMPLATE_SORT_OPTIONS} value={sort} onChange={setSort} />
      </FilterBar>

      <AssignmentTemplateResults
        data={assignments.data}
        isPending={assignments.isPending}
        isError={assignments.isError}
        error={assignments.error}
        isRefreshing={assignments.isPlaceholderData}
        hasFilters={list.q !== '' || courseId !== '' || status !== 'ALL'}
        onClearFilters={list.clear}
        onRetry={() => {
          void assignments.refetch();
        }}
        onPageChange={list.setPage}
      />
    </div>
  );
}
