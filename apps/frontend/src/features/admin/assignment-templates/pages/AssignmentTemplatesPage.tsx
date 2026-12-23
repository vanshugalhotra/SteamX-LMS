import { useMemo } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import type { AsyncOption } from '@/components/ui/async-select';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { SearchBox } from '@/components/list/ListToolbar';
import { SortSelect } from '@/components/list/SortSelect';
import { PATHS } from '@/lib/paths';
import { useCourses, useCourseOutline } from '@/features/admin/courses/queries';
import { LIST_SEARCH_MAX_LENGTH, useUrlListParams } from '@/lib/use-url-list-params';
import {
  ASSIGNMENT_TEMPLATE_SORT_OPTIONS,
  ASSIGNMENT_TEMPLATE_STATUS_FILTERS,
  ASSIGNMENT_TEMPLATES_PAGE_SIZE,
} from '../config/assignment-templates.config';
import { useAssignmentTemplates } from '../queries';
import { AssignmentTemplateFilters } from '../components/AssignmentTemplateFilters';
import { AssignmentTemplateResults } from '../components/AssignmentTemplateResults';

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
  const courses = useCourses({ page: 1, limit: 100, q: '' });
  const outline = useCourseOutline(courseId);
  const templates = useAssignmentTemplates({
    page: list.page,
    limit: ASSIGNMENT_TEMPLATES_PAGE_SIZE,
    courseId: courseId || undefined,
    moduleId: moduleId || undefined,
    lessonId: lessonId || undefined,
    status: status === 'ALL' ? undefined : status,
    q: list.q || undefined,
    sort,
  });
  const hasFilters = list.q !== '' || courseId !== '' || status !== 'ALL';
  const modules = useMemo(() => outline.data?.modules ?? [], [outline.data?.modules]);
  const lessons = useMemo(
    () => modules.find((module) => module.id === moduleId)?.lessons ?? [],
    [moduleId, modules],
  );
  const courseOptions = useMemo<AsyncOption[]>(
    () =>
      (courses.data?.items ?? []).map((course) => ({
        value: course.id,
        label: course.title,
      })),
    [courses.data?.items],
  );
  const moduleOptions = useMemo<AsyncOption[]>(
    () => modules.map((module) => ({ value: module.id, label: module.title })),
    [modules],
  );
  const lessonOptions = useMemo<AsyncOption[]>(
    () => lessons.map((lesson) => ({ value: lesson.id, label: lesson.title })),
    [lessons],
  );
  const courseNames = useMemo(
    () => new Map((courses.data?.items ?? []).map((course) => [course.id, course.title])),
    [courses.data?.items],
  );
  const moduleNames = useMemo(
    () => new Map(modules.map((module) => [module.id, module.title])),
    [modules],
  );
  const lessonNames = useMemo(
    () =>
      new Map(
        modules.flatMap((module) => module.lessons.map((lesson) => [lesson.id, lesson.title])),
      ),
    [modules],
  );

  return (
    <div className="space-y-6">
      <BrandBackdrop className="flex min-h-48 items-center rounded-3xl p-6 text-brand-navy lg:p-8">
        <div className="relative flex w-full flex-col items-start">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-semibold">Assignment templates</h1>
            <p className="mt-1 text-xs">
              A library of reusable templates that teachers can copy into their own courses.
            </p>
            <Button
              variant="brand"
              render={<Link to={PATHS.admin.assignmentTemplateNew} />}
              aria-label="Create assignment template"
              className="mt-5 rounded-full disabled:opacity-100"
            >
              <Plus className="size-4" aria-hidden="true" />
              Create template
            </Button>
          </div>
        </div>
      </BrandBackdrop>

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox
          value={list.search}
          onChange={list.setSearch}
          placeholder="Search by template title"
          label="Search templates"
          maxLength={LIST_SEARCH_MAX_LENGTH}
          className="min-w-60"
          iconPosition="start"
        />
        <SortSelect options={ASSIGNMENT_TEMPLATE_SORT_OPTIONS} value={sort} onChange={setSort} />
      </div>

      <AssignmentTemplateFilters
        courseId={courseId}
        moduleId={moduleId}
        lessonId={lessonId}
        status={status}
        courseOptions={courseOptions}
        moduleOptions={moduleOptions}
        lessonOptions={lessonOptions}
        courseCount={courses.data?.total ?? 0}
        coursesPending={courses.isPending}
        coursesError={courses.isError}
        outlinePending={outline.isPending}
        outlineError={outline.isError}
        hasFilters={hasFilters}
        onCourseChange={(value) => {
          list.update({ courseId: value, moduleId: '', lessonId: '' });
        }}
        onModuleChange={(value) => {
          list.update({ moduleId: value, lessonId: '' });
        }}
        onLessonChange={setLessonId}
        onStatusChange={setStatus}
        onClear={list.clear}
        onRetryCourses={() => {
          void courses.refetch();
        }}
        onRetryOutline={() => {
          void outline.refetch();
        }}
      />

      <AssignmentTemplateResults
        data={templates.data}
        isPending={templates.isPending}
        isError={templates.isError}
        error={templates.error}
        isRefreshing={templates.isPlaceholderData}
        hasFilters={hasFilters}
        onClearFilters={list.clear}
        courseNames={courseNames}
        moduleNames={moduleNames}
        lessonNames={lessonNames}
        onRetry={() => {
          void templates.refetch();
        }}
        onPageChange={list.setPage}
      />
    </div>
  );
}
