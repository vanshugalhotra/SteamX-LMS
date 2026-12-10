import { Alert } from '@/components/ui/alert';
import {
  AsyncSelect,
  type AsyncOption,
  type AsyncSearchResult,
} from '@/components/ui/async-select';
import { Button } from '@/components/ui/button';
import { ListToolbar } from '@/components/list/ListToolbar';
import { ASSIGNMENT_TEMPLATE_STATUS_FILTERS } from '../config/assignment-templates.config';
import type { AssignmentTemplateStatusFilter } from '../model/types';

interface AssignmentTemplateFiltersProps {
  courseId: string;
  moduleId: string;
  lessonId: string;
  status: AssignmentTemplateStatusFilter;
  courseOptions: AsyncOption[];
  moduleOptions: AsyncOption[];
  lessonOptions: AsyncOption[];
  courseCount: number;
  coursesPending: boolean;
  coursesError: boolean;
  outlinePending: boolean;
  outlineError: boolean;
  hasFilters: boolean;
  onCourseChange: (value: string) => void;
  onModuleChange: (value: string) => void;
  onLessonChange: (value: string) => void;
  onStatusChange: (value: AssignmentTemplateStatusFilter) => void;
  onClear: () => void;
  onRetryCourses: () => void;
  onRetryOutline: () => void;
}

function staticSearch(options: AsyncOption[], search: string): AsyncSearchResult {
  const query = search.trim().toLowerCase();
  return {
    options: query
      ? options.filter((option) => option.label.toLowerCase().includes(query))
      : options,
    isPending: false,
    isError: false,
  };
}

export function AssignmentTemplateFilters({
  courseId,
  moduleId,
  lessonId,
  status,
  courseOptions,
  moduleOptions,
  lessonOptions,
  courseCount,
  coursesPending,
  coursesError,
  outlinePending,
  outlineError,
  hasFilters,
  onCourseChange,
  onModuleChange,
  onLessonChange,
  onStatusChange,
  onClear,
  onRetryCourses,
  onRetryOutline,
}: AssignmentTemplateFiltersProps) {
  return (
    <section
      className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm lg:p-6"
      aria-label="Template filters"
    >
      <div className="grid grid-cols-3 gap-4 max-sm:grid-cols-1">
        <label className="min-w-0 text-xs font-semibold text-gray-600">
          Course
          <AsyncSelect
            key={courseId || 'all-courses'}
            aria-label="Filter by course"
            value={courseId}
            onChange={onCourseChange}
            useSearch={(search) => staticSearch(courseOptions, search)}
            placeholder="All courses"
            disabled={coursesPending}
          />
        </label>
        <label className="min-w-0 text-xs font-semibold text-gray-600">
          Module
          <AsyncSelect
            key={`${courseId}-${moduleId}`}
            aria-label="Filter by module"
            value={moduleId}
            disabled={!courseId || outlinePending}
            onChange={onModuleChange}
            useSearch={(search) => staticSearch(moduleOptions, search)}
            placeholder={courseId ? 'All modules' : 'Choose a course first'}
          />
        </label>
        <label className="min-w-0 text-xs font-semibold text-gray-600">
          Lesson
          <AsyncSelect
            key={`${moduleId}-${lessonId}`}
            aria-label="Filter by lesson"
            value={lessonId}
            disabled={!moduleId || outlinePending}
            onChange={onLessonChange}
            useSearch={(search) => staticSearch(lessonOptions, search)}
            placeholder={moduleId ? 'All lessons' : 'Choose a module first'}
          />
        </label>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-gray-600">Status</span>
        <ListToolbar
          filters={ASSIGNMENT_TEMPLATE_STATUS_FILTERS}
          filter={status}
          onFilterChange={onStatusChange}
          filterLabel="Filter by assignment template status"
          variant="segmented"
        />
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
        <p className="text-xs text-gray-600">
          {coursesPending ? 'Loading course filters…' : `${String(courseCount)} courses available`}
        </p>
        <Button variant="outline" size="sm" onClick={onClear} disabled={!hasFilters}>
          Clear filters
        </Button>
      </div>

      {coursesError && (
        <div className="mt-3 flex flex-wrap items-center gap-3" role="alert">
          <Alert>We couldn&apos;t load course filters.</Alert>
          <Button variant="secondary" onClick={onRetryCourses}>
            Retry course filters
          </Button>
        </div>
      )}
      {outlineError && courseId && (
        <div className="mt-3 flex flex-wrap items-center gap-3" role="alert">
          <Alert>We couldn&apos;t load the course outline.</Alert>
          <Button variant="secondary" onClick={onRetryOutline}>
            Retry outline
          </Button>
        </div>
      )}
    </section>
  );
}
