import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import type { AsyncOption } from '@/components/ui/async-select';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { HeaderSlot } from '@/features/admin/components/HeaderSlot';
import { SearchBox } from '@/components/list/ListToolbar';
import { PATHS } from '@/lib/paths';
import { useCourses, useCourseOutline } from '@/features/admin/courses/queries';
import { useListParams } from '@/lib/use-list-params';
import { ASSIGNMENT_TEMPLATES_PAGE_SIZE } from '../config/assignment-templates.config';
import type { AssignmentTemplateStatusFilter } from '../model/types';
import { useAssignmentTemplates } from '../queries';
import { AssignmentTemplateFilters } from '../components/AssignmentTemplateFilters';
import { AssignmentTemplateResults } from '../components/AssignmentTemplateResults';

export function AssignmentTemplatesPage() {
  const {
    filter: status,
    setFilter: setStatus,
    page,
    setPage,
  } = useListParams<AssignmentTemplateStatusFilter>('ALL');
  const [courseId, setCourseId] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [headerSearch, setHeaderSearch] = useState('');
  const courses = useCourses({ page: 1, limit: 100, q: '' });
  const outline = useCourseOutline(courseId);
  const templates = useAssignmentTemplates({
    page,
    limit: ASSIGNMENT_TEMPLATES_PAGE_SIZE,
    courseId: courseId || undefined,
    moduleId: moduleId || undefined,
    lessonId: lessonId || undefined,
    status: status === 'ALL' ? undefined : status,
  });
  const hasFilters = Boolean(courseId || moduleId || lessonId || status !== 'ALL');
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

  const clearFilters = () => {
    setCourseId('');
    setModuleId('');
    setLessonId('');
    setStatus('ALL');
    setPage(1);
  };
  const setCourse = (value: string) => {
    setCourseId(value);
    setModuleId('');
    setLessonId('');
    setPage(1);
  };
  const setModule = (value: string) => {
    setModuleId(value);
    setLessonId('');
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <HeaderSlot>
        <SearchBox
          value={headerSearch}
          onChange={setHeaderSearch}
          placeholder="Search or jump to a page"
          label="Search or jump to a page"
          iconPosition="start"
        />
      </HeaderSlot>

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
        onCourseChange={setCourse}
        onModuleChange={(value) => {
          setModule(value);
        }}
        onLessonChange={(value) => {
          setLessonId(value);
          setPage(1);
        }}
        onStatusChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
        onClear={clearFilters}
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
        hasFilters={hasFilters}
        courseNames={courseNames}
        moduleNames={moduleNames}
        lessonNames={lessonNames}
        onRetry={() => {
          void templates.refetch();
        }}
        onPageChange={setPage}
      />
    </div>
  );
}
