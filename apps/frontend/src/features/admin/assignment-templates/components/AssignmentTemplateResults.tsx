import { Archive, Check, FileText, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Link } from 'react-router';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { Badge } from '@/components/ui/badge';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import type { PageChangeOptions, Paginated } from '@/lib/pagination';
import { PATHS } from '@/lib/paths';
import type { AssignmentTemplateStatus, AssignmentTemplateSummary } from '../model/types';
import { useDeleteAssignmentTemplate, useUpdateAssignmentTemplateStatus } from '../queries';
import { formatDate } from '@/lib/date-helper';

const statusLabels: Record<AssignmentTemplateStatus, string> = {
  DRAFT: 'Draft',
  ACTIVE: 'Active',
  ARCHIVED: 'Archived',
};

const statusVariants: Record<AssignmentTemplateStatus, 'warning' | 'success' | 'danger'> = {
  DRAFT: 'warning',
  ACTIVE: 'success',
  ARCHIVED: 'danger',
};

interface AssignmentTemplateResultsProps {
  data: Paginated<AssignmentTemplateSummary> | undefined;
  isPending: boolean;
  isError: boolean;
  error?: unknown;
  isRefreshing: boolean;
  hasFilters: boolean;
  onClearFilters: () => void;
  courseNames: Map<string, string>;
  moduleNames: Map<string, string>;
  lessonNames: Map<string, string>;
  onRetry: () => void;
  onPageChange: (page: number, options?: PageChangeOptions) => void;
}

export function AssignmentTemplateResults({
  data,
  isPending,
  isError,
  error,
  isRefreshing,
  hasFilters,
  onClearFilters,
  courseNames,
  moduleNames,
  lessonNames,
  onRetry,
  onPageChange,
}: AssignmentTemplateResultsProps) {
  const updateStatus = useUpdateAssignmentTemplateStatus();
  const [selected, setSelected] = useState<{
    template: AssignmentTemplateSummary;
    status: AssignmentTemplateStatus;
  } | null>(null);
  const remove = useDeleteAssignmentTemplate();
  const [templateToDelete, setTemplateToDelete] = useState<AssignmentTemplateSummary | null>(null);
  const [statusError, setStatusError] = useState<ActionFailure | null>(null);

  const confirmStatusChange = async () => {
    if (!selected) return;
    setStatusError(null);
    try {
      await updateStatus.mutateAsync({
        id: selected.template.id,
        status: selected.status,
      });
      toast.success(selected.status === 'ACTIVE' ? 'Template activated' : 'Template archived');
      setSelected(null);
    } catch (error) {
      setStatusError({ error });
      setSelected(null);
    }
  };

  const columns: DataTableColumn<AssignmentTemplateSummary>[] = [
    {
      key: 'title',
      header: 'Template',
      width: 'minmax(12rem, 2fr)',
      mobileLabel: true,
      cell: (template) => (
        <div>
          <p className="font-semibold text-brand-navy">{template.title}</p>
          {(template.moduleId !== null || template.lessonId !== null) && (
            <p className="mt-0.5 text-[11.5px] text-gray-500">
              {template.moduleId !== null
                ? (moduleNames.get(template.moduleId) ?? 'Module')
                : 'Whole course'}
              {template.lessonId && ` · ${lessonNames.get(template.lessonId) ?? 'Lesson'}`}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Course',
      width: 'minmax(9rem, 1.4fr)',
      mobileLabel: true,
      cell: (template) => courseNames.get(template.courseId) ?? 'Course unavailable',
    },
    {
      key: 'status',
      header: 'Status',
      width: '7rem',
      mobileLabel: true,
      cell: (template) => (
        <Badge variant={statusVariants[template.status]}>{statusLabels[template.status]}</Badge>
      ),
    },
    {
      key: 'updated',
      header: 'Last updated',
      width: '8rem',
      mobileLabel: true,
      cell: (template) => formatDate(template.updatedAt, 'en'),
    },
    {
      key: 'action',
      interactive: true,
      header: '',
      width: '15rem',
      mobileLabel: false,
      className: 'text-right',
      cell: (template) => {
        const primary =
          template.status === 'DRAFT'
            ? { status: 'ACTIVE' as const, label: 'Activate', Icon: Check }
            : template.status === 'ACTIVE'
              ? null
              : { status: 'ACTIVE' as const, label: 'Reactivate', Icon: RotateCcw };
        const PrimaryIcon = primary?.Icon;
        return (
          <div className="grid justify-end gap-1.5 md:grid-cols-[auto_auto]">
            <Link
              to={PATHS.admin.assignmentTemplateEdit(template.id)}
              className="inline-flex min-h-8 items-center justify-center rounded-full border border-gray-200 px-3 text-xs font-semibold text-brand-navy outline-none hover:border-ring hover:bg-brand-tint focus-visible:ring-4 focus-visible:ring-ring/40"
              aria-label={`Open ${template.title}`}
            >
              <Pencil className="size-3 mr-2" aria-hidden="true" />
              Edit
            </Link>
            {primary && (
              <Button
                key={primary.status}
                type="button"
                variant="secondary"
                className="min-h-8 rounded-full px-3 text-xs"
                disabled={updateStatus.isPending || template.itemCount === 0}
                title={
                  template.itemCount === 0
                    ? 'Add at least one complete blueprint item before changing status'
                    : undefined
                }
                onClick={() => {
                  setStatusError(null);
                  setSelected({ template, status: primary.status });
                }}
              >
                {PrimaryIcon && <PrimaryIcon className="size-3.5" aria-hidden="true" />}
                {primary.label}
              </Button>
            )}
            {template.status === 'ACTIVE' && (
              <Button
                type="button"
                variant="secondary"
                className="min-h-8 rounded-full px-3 text-xs"
                disabled={updateStatus.isPending}
                onClick={() => {
                  setStatusError(null);
                  setSelected({ template, status: 'ARCHIVED' });
                }}
              >
                <Archive className="size-3.5" aria-hidden="true" />
                Archive
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              className="min-h-8 rounded-full px-3 text-xs"
              aria-label={`Delete ${template.title}`}
              onClick={() => {
                setTemplateToDelete(template);
              }}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Delete
            </Button>
            {template.status === 'DRAFT' && (
              <Button
                type="button"
                variant="secondary"
                className="min-h-8 rounded-full px-3 text-xs md:col-start-2"
                disabled={updateStatus.isPending}
                onClick={() => {
                  setStatusError(null);
                  setSelected({ template, status: 'ARCHIVED' });
                }}
              >
                <Archive className="size-3.5" aria-hidden="true" />
                Archive
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <section aria-label="Assignment template results" className="space-y-3">
      {statusError && <ActionError failure={statusError} />}
      <div className="flex items-center gap-2 text-sm font-semibold text-brand-navy">
        <FileText className="size-4" aria-hidden="true" />
        Templates
      </div>
      <ListResults data={data} isRefreshing={isRefreshing} onPageChange={onPageChange}>
        <DataTable
          columns={columns}
          rows={data?.items}
          getRowId={(template) => template.id}
          getRowLink={(template) => PATHS.admin.assignmentTemplateEdit(template.id)}
          isPending={isPending}
          isError={isError}
          onRetry={onRetry}
          emptyMessage={
            <ListEmptyState
              plural="templates"
              description="Teachers copy templates into their own deliveries."
              add={{ label: 'Create first template', to: PATHS.admin.assignmentTemplateNew }}
              hasFilters={hasFilters}
              onClearFilters={onClearFilters}
            />
          }
          error={error}
          loadingLabel="Loading assignment templates"
        />
      </ListResults>
      {!isPending && data && data.items.length > 0 ? (
        <p role="status" className="sr-only">
          Showing {data.items.length} assignment templates.
        </p>
      ) : null}
      <ConfirmDialog
        open={selected !== null}
        tone={selected?.status === 'ARCHIVED' ? 'danger' : 'default'}
        title={`${selected?.status === 'ACTIVE' ? 'Activate' : 'Archive'} “${selected?.template.title ?? ''}”?`}
        description={
          selected?.status === 'ACTIVE'
            ? 'Teachers will be able to copy this template. Activating does not publish an assignment to Students.'
            : 'Teachers can no longer copy it and it becomes read-only. Copies already made are not affected. You can reactivate it later.'
        }
        confirmLabel={
          selected?.status === 'ACTIVE'
            ? selected.template.status === 'ARCHIVED'
              ? 'Confirm Reactivate'
              : 'Confirm Activate'
            : 'Confirm Archive'
        }
        pending={updateStatus.isPending}
        pendingLabel="Updating…"
        onConfirm={() => {
          void confirmStatusChange();
        }}
        onCancel={() => {
          if (!updateStatus.isPending) setSelected(null);
        }}
      />
      {templateToDelete && (
        <DeleteDialog
          open
          resource="Template"
          name={templateToDelete.title}
          description="Only a template that no teacher has copied can be deleted."
          inUseMessage="Teachers have already copied this template, so it cannot be deleted. Archive it instead."
          onDelete={() => remove.mutateAsync(templateToDelete.id)}
          onClose={() => {
            setTemplateToDelete(null);
          }}
        />
      )}
    </section>
  );
}
