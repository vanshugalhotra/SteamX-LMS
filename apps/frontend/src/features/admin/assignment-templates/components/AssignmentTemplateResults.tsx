import { Archive, Check, Copy, Eye, FileText, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router';
import { ListResults } from '@/components/list/ListResults';
import { ListEmptyState } from '@/components/list/ListStates';
import { ActionMenu } from '@/components/ui/action-menu';
import { Alert } from '@/components/ui/alert';
import { ButtonLink } from '@/components/ui/button-link';
import { DataTable, type DataTableColumn } from '@/components/ui/data-table';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { ErrorState } from '@/components/ui/error-state';
import type { PageChangeOptions, Paginated } from '@/lib/pagination';
import { PATHS } from '@/lib/paths';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { contentsLabel } from '@/features/assignments/model/labels';
import { useReturnState } from '@/lib/use-return-state';
import { attachedToLabel, usedInLabel } from '../model/template-display';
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
        selected.template.status === 'ARCHIVED' ? 'Template reactivated' : 'Template activated';
      toast.success(selected.status === 'ACTIVE' ? activated : 'Template archived');
    } catch (error) {
      setStatusFailure({ error, templateId: selected.template.id });
    }
    setSelected(null);
  };

  const columns: DataTableColumn<AssignmentTemplateSummary>[] = [
    {
      key: 'title',
      header: 'Template',
      width: 'minmax(12rem, 2fr)',
      mobileLabel: true,
      cell: (template) => (
        <div className="wrap-anywhere">
          <p className="font-semibold text-brand-navy">{template.title}</p>
          <p className="mt-0.5 text-[11.5px] text-gray-500">{attachedToLabel(template)}</p>
          <p className="mt-0.5 text-[11.5px] text-gray-500">
            {[contentsLabel(template), usedInLabel(template)].filter(Boolean).join(' · ')}
          </p>
        </div>
      ),
    },
    {
      key: 'course',
      header: 'Course',
      width: 'minmax(9rem, 1.4fr)',
      mobileLabel: true,
      className: 'wrap-anywhere',
      cell: (template) => template.courseTitle,
    },
    {
      key: 'status',
      header: 'Status',
      width: '7rem',
      mobileLabel: true,
      cell: (template) => <TemplateStatusBadge status={template.status} />,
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
      cell: (template) => {
        const archived = template.status === 'ARCHIVED';
        const OpenIcon = archived ? Eye : Pencil;
        const ActivateIcon = archived ? RotateCcw : Check;
        const changeStatus = (status: 'ACTIVE' | 'ARCHIVED') => {
          setStatusFailure(null);
          setSelected({ template, status });
        };
        return (
          <div className="flex items-center gap-1.5 md:justify-end">
            <ButtonLink
              to={PATHS.admin.assignmentTemplateEdit(template.id)}
              state={returnState}
              variant="secondary"
              size="sm"
              className="rounded-full"
              aria-label={`${archived ? 'View' : 'Edit'} ${template.title}`}
            >
              <OpenIcon className="size-3.5" aria-hidden="true" />
              {archived ? 'View' : 'Edit'}
            </ButtonLink>
            {template.status !== 'ACTIVE' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="rounded-full"
                disabled={updateStatus.isPending || template.itemCount === 0}
                onClick={() => {
                  changeStatus('ACTIVE');
                }}
              >
                <ActivateIcon className="size-3.5" aria-hidden="true" />
                {archived ? 'Reactivate' : 'Activate'}
              </Button>
            )}
            <ActionMenu
              label={`More actions for ${template.title}`}
              actions={[
                {
                  label: 'Duplicate',
                  icon: Copy,
                  onSelect: () =>
                    void navigate(`${PATHS.admin.assignmentTemplateNew}?copyFrom=${template.id}`, {
                      state: returnState,
                    }),
                },
                ...(archived
                  ? []
                  : [
                      {
                        label: 'Archive',
                        icon: Archive,
                        onSelect: () => {
                          changeStatus('ARCHIVED');
                        },
                      },
                    ]),
                ...(template.status === 'ACTIVE' || template.deliveryCount
                  ? []
                  : [
                      {
                        label: 'Delete',
                        icon: Trash2,
                        danger: true,
                        onSelect: () => {
                          setTemplateToDelete(template);
                        },
                      },
                    ]),
              ]}
            />
          </div>
        );
      },
    },
  ];

  return (
    <section aria-label="Assignment template results" className="space-y-3">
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
                Open template
              </ButtonLink>
            }
          >
            This template isn&apos;t finished.
          </Alert>
        ) : (
          <ErrorState error={statusFailure.error} />
        ))}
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
          rowLinkState={returnState}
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
          resource="Template"
          name={templateToDelete.title}
          description="Only a template that no teacher has copied can be deleted."
          inUseMessage={`Teachers have already copied this template, so it can't be deleted.${
            templateToDelete.status === 'DRAFT' ? ' Archive it instead.' : ''
          }`}
          onDelete={() => remove.mutateAsync(templateToDelete.id)}
          onClose={() => {
            setTemplateToDelete(null);
          }}
        />
      )}
    </section>
  );
}
