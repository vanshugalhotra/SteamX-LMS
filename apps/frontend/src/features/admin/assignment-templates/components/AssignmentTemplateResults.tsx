import { Archive, Check, ClipboardList, Copy, Eye, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ActionMenu, type MenuAction } from '@/components/ui/action-menu';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button-link';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { ErrorState } from '@/components/ui/error-state';
import type { PageChangeOptions, Paginated } from '@/lib/pagination';
import { PATHS } from '@/lib/paths';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { contentsLabel } from '@/features/assignments/model/labels';
import { getCourseAccent } from '@/lib/course-accent';
import { plural } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { useReturnState } from '@/lib/use-return-state';
import { attachedToLabel } from '../model/template-display';
import type { AssignmentTemplateSummary } from '@/features/assignments/model/types';
import { useDeleteAssignmentTemplate, useUpdateAssignmentTemplateStatus } from '../queries';
import { formatDate } from '@/lib/date-helper';
import { TemplateStatusBadge } from './TemplateStatusBadge';
import { TemplateStatusDialog } from './TemplateStatusDialog';

interface AssignmentTemplateResultsProps {
  data: Paginated<AssignmentTemplateSummary> | undefined;
  isPending: boolean;
  isError: boolean;
  error?: unknown;
  isRefreshing: boolean;
  hasFilters: boolean;
  onClearFilters: () => void;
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
  onRetry,
  onPageChange,
}: AssignmentTemplateResultsProps) {
  const navigate = useNavigate();
  const returnState = useReturnState();
  const updateStatus = useUpdateAssignmentTemplateStatus();
  const [selected, setSelected] = useState<{
    template: AssignmentTemplateSummary;
    status: 'ACTIVE' | 'ARCHIVED';
  } | null>(null);
  const remove = useDeleteAssignmentTemplate();
  const [templateToDelete, setTemplateToDelete] = useState<AssignmentTemplateSummary | null>(null);
  const [statusFailure, setStatusFailure] = useState<{ error: unknown; templateId: string } | null>(
    null,
  );

  const confirmStatusChange = async () => {
    if (!selected) return;
    setStatusFailure(null);
    try {
      await updateStatus.mutateAsync({
        id: selected.template.id,
        status: selected.status,
      });
      const activated =
        selected.template.status === 'ARCHIVED' ? 'Assignment reactivated' : 'Assignment activated';
      toast.success(selected.status === 'ACTIVE' ? activated : 'Assignment archived');
    } catch (error) {
      setStatusFailure({ error, templateId: selected.template.id });
    }
    setSelected(null);
  };

  const menuActions = (template: AssignmentTemplateSummary): MenuAction[] => {
    const archived = template.status === 'ARCHIVED';
    const changeStatus = (status: 'ACTIVE' | 'ARCHIVED') => {
      setStatusFailure(null);
      setSelected({ template, status });
    };
    const actions: MenuAction[] = [
      {
        label: archived ? 'View' : 'Edit',
        icon: archived ? Eye : Pencil,
        onSelect: () =>
          void navigate(PATHS.admin.assignmentTemplateEdit(template.id), { state: returnState }),
      },
    ];
    if (template.status !== 'ACTIVE') {
      actions.push({
        label: archived ? 'Reactivate' : 'Activate',
        icon: archived ? RotateCcw : Check,
        disabled: updateStatus.isPending || template.itemCount === 0,
        onSelect: () => {
          changeStatus('ACTIVE');
        },
      });
    }
    actions.push({
      label: 'Duplicate',
      icon: Copy,
      onSelect: () =>
        void navigate(`${PATHS.admin.assignmentTemplateNew}?copyFrom=${template.id}`, {
          state: returnState,
        }),
    });
    if (!archived) {
      actions.push({
        label: 'Archive',
        icon: Archive,
        danger: true,
        onSelect: () => {
          changeStatus('ARCHIVED');
        },
      });
    }
    if (template.status !== 'ACTIVE' && !template.deliveryCount) {
      actions.push({
        label: 'Delete',
        icon: Trash2,
        danger: true,
        onSelect: () => {
          setTemplateToDelete(template);
        },
      });
    }
    return actions;
  };

  const columns: DataTableColumn<AssignmentTemplateSummary>[] = [
    {
      key: 'title',
      header: 'Assignment',
      width: 'minmax(14rem, 2.2fr)',
      cell: (template) => (
        <div className="flex min-w-0 items-center gap-3 @max-3xl:pr-12">
          {/* The colour of its course, as on the course card. */}
          <span
            aria-hidden="true"
            className={cn(
              'grid size-10 shrink-0 place-items-center rounded-lg',
              getCourseAccent(template.courseId),
            )}
          >
            <ClipboardList className="size-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p className="line-clamp-2 font-semibold wrap-anywhere text-neutral-900">
              {template.title}
            </p>
            <p className="mt-0.5 text-xs text-neutral-600">{contentsLabel(template)}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Course',
      width: 'minmax(10rem, 1.6fr)',
      mobileLabel: true,
      className: 'wrap-anywhere',
      cell: (template) => (
        <>
          {template.courseTitle}
          <span className="mt-0.5 block text-xs text-neutral-600">{attachedToLabel(template)}</span>
        </>
      ),
    },
    {
      key: 'usedIn',
      header: 'Used in',
      width: 'minmax(6.5rem, .8fr)',
      mobileLabel: true,
      cell: ({ deliveryCount = 0 }) =>
        deliveryCount > 0 ? (
          plural(deliveryCount, 'delivery', 'deliveries')
        ) : (
          <span className="text-neutral-600">Not used yet</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      width: 'minmax(5.5rem, .6fr)',
      cell: (template) => <TemplateStatusBadge status={template.status} />,
    },
    {
      key: 'updated',
      header: 'Updated',
      width: 'minmax(6.5rem, .7fr)',
      mobileLabel: true,
      cell: (template) => formatDate(template.updatedAt, 'en-GB'),
    },
    {
      key: 'actions',
      interactive: true,
      header: '',
      width: 'auto',
      // On a phone it sits beside the title.
      className: '@max-3xl:absolute @max-3xl:top-3.5 @max-3xl:right-3 @3xl:justify-self-end',
      cell: (template) => (
        <ActionMenu label={`Actions for ${template.title}`} actions={menuActions(template)} />
      ),
    },
  ];

  return (
    <div className="space-y-3">
      {statusFailure &&
        (hasErrorCode(statusFailure.error, API_ERROR_CODE.ASSIGNMENT_BLUEPRINT_INVALID) ? (
          <Alert
            action={
              <ButtonLink
                to={PATHS.admin.assignmentTemplateEdit(statusFailure.templateId)}
                state={returnState}
                variant="secondary"
                size="sm"
              >
                Open assignment
              </ButtonLink>
            }
          >
            This assignment isn&apos;t finished. Complete every question, then activate it.
          </Alert>
        ) : (
          <ErrorState error={statusFailure.error} />
        ))}
      <ListResults
        label="Assignments"
        data={data}
        isRefreshing={isRefreshing}
        onPageChange={onPageChange}
      >
        <DataTable
          columns={columns}
          rows={data?.items}
          getRowId={(template) => template.id}
          getRowLink={(template) => PATHS.admin.assignmentTemplateEdit(template.id)}
          rowLinkState={returnState}
          isPending={isPending}
          isError={isError}
          onRetry={onRetry}
          emptyMessage={
            <ListEmptyState
              icon={ClipboardList}
              plural="assignments"
              description="Create quizzes and tasks here. Teachers copy them into their own deliveries."
              add={{ label: 'Add first assignment', to: PATHS.admin.assignmentTemplateNew }}
              hasFilters={hasFilters}
              onClearFilters={onClearFilters}
            />
          }
          error={error}
          loadingLabel="Loading assignments"
        />
      </ListResults>
      <TemplateStatusDialog
        nextStatus={selected?.status ?? null}
        template={selected?.template}
        pending={updateStatus.isPending}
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
          resource="Assignment"
          name={templateToDelete.title}
          description="Only an assignment that no teacher has copied can be deleted."
          inUseMessage={`Teachers have already copied this assignment, so it can't be deleted.${
            templateToDelete.status === 'DRAFT' ? ' Archive it instead.' : ''
          }`}
          onDelete={() => remove.mutateAsync(templateToDelete.id)}
          onClose={() => {
            setTemplateToDelete(null);
          }}
        />
      )}
    </div>
  );
}
