import { FileText, Info, NotebookPen } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { Pagination } from '@/components/ui/pagination';
import type { Paginated } from '@/lib/pagination';
import type { AssignmentTemplateStatus, AssignmentTemplateSummary } from '../model/types';

const itemTypeLabels: Record<string, string> = {
  SINGLE_CHOICE: 'Choice',
  TEXT: 'Text',
  FILE_UPLOAD: 'File',
};

const statusVariants: Record<AssignmentTemplateStatus, 'warning' | 'success' | 'danger'> = {
  DRAFT: 'warning',
  ACTIVE: 'success',
  ARCHIVED: 'danger',
};

function formatUpdatedDate(value: string) {
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(value));
}

interface AssignmentTemplateResultsProps {
  data: Paginated<AssignmentTemplateSummary> | undefined;
  isPending: boolean;
  isError: boolean;
  hasFilters: boolean;
  courseNames: Map<string, string>;
  moduleNames: Map<string, string>;
  lessonNames: Map<string, string>;
  onRetry: () => void;
  onPageChange: (page: number) => void;
}

export function AssignmentTemplateResults({
  data,
  isPending,
  isError,
  hasFilters,
  courseNames,
  moduleNames,
  lessonNames,
  onRetry,
  onPageChange,
}: AssignmentTemplateResultsProps) {
  const columns: DataTableColumn<AssignmentTemplateSummary>[] = [
    {
      key: 'title',
      header: 'Template',
      width: 'minmax(12rem, 2fr)',
      mobileLabel: true,
      cell: (template) => <span className="font-semibold text-brand-navy">{template.title}</span>,
    },
    {
      key: 'course',
      header: 'Course',
      width: 'minmax(9rem, 1.4fr)',
      mobileLabel: true,
      cell: (template) => courseNames.get(template.courseId) ?? 'Course unavailable',
    },
    {
      key: 'anchor',
      header: 'Anchor',
      width: 'minmax(8rem, 1.2fr)',
      mobileLabel: true,
      cell: (template) =>
        template.lessonId
          ? (lessonNames.get(template.lessonId) ?? 'Lesson')
          : template.moduleId
            ? (moduleNames.get(template.moduleId) ?? 'Module')
            : 'Whole course',
    },
    {
      key: 'status',
      header: 'Status',
      width: '7rem',
      mobileLabel: true,
      cell: (template) => (
        <Badge variant={statusVariants[template.status]}>{template.status}</Badge>
      ),
    },
    {
      key: 'items',
      header: 'Items',
      width: 'minmax(8rem, 1.1fr)',
      mobileLabel: true,
      cell: (template) => (
        <span>
          {template.itemCount} ·{' '}
          {template.itemTypes.map((type) => itemTypeLabels[type] ?? type).join(', ') || 'No items'}
        </span>
      ),
    },
    {
      key: 'rubric',
      header: 'Rubric',
      width: '6rem',
      mobileLabel: true,
      cell: (template) =>
        template.hasRubric ? (
          <span className="inline-flex items-center gap-1 text-teal-800">
            <NotebookPen className="size-4" aria-hidden="true" />
            Yes
          </span>
        ) : (
          'None'
        ),
    },
    {
      key: 'updated',
      header: 'Last updated',
      width: '8rem',
      mobileLabel: true,
      cell: (template) => formatUpdatedDate(template.updatedAt),
    },
  ];

  return (
    <section aria-label="Assignment template results" className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-brand-navy">
        <FileText className="size-4" aria-hidden="true" />
        Templates
      </div>
      <DataTable
        columns={columns}
        rows={data?.items}
        getRowId={(template) => template.id}
        isPending={isPending}
        isError={isError}
        onRetry={onRetry}
        emptyMessage={
          hasFilters ? 'No templates match your filters.' : 'No assignment templates yet.'
        }
        errorMessage="We couldn’t load assignment templates. Please try again."
        loadingLabel="Loading assignment templates"
      />
      {data && data.total > 0 && (
        <Pagination
          page={data.page}
          limit={data.limit}
          total={data.total}
          onPageChange={onPageChange}
        />
      )}
      {!isPending && !isError && data?.items.length === 0 && hasFilters && (
        <p role="status" className="flex items-center justify-center gap-2 text-xs text-gray-600">
          <Info className="size-4" aria-hidden="true" />
          Try changing or clearing a filter.
        </p>
      )}
      {!isPending && data && data.items.length > 0 ? (
        <p role="status" className="sr-only">
          Showing {data.items.length} assignment templates.
        </p>
      ) : null}
    </section>
  );
}
