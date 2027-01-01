/** Grade, Edit, Publish and the More menu of one assignment, on both lists and its own page. */
import { EyeOff, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ActionMenu, type MenuAction } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import { PATHS, withParams } from '@/lib/paths';
import { toastError } from '@/lib/toast-error';
import { ASSIGNMENT_ERRORS } from '../config';
import { countToGrade } from '../model/assignment';
import type { DeliveryAssignmentSummary } from '../model/types';
import { useDeleteDeliveryAssignment, useUnpublishDeliveryAssignment } from '../queries';
import { PublishAssignmentDialog } from './PublishAssignmentDialog';

interface AssignmentActionsProps {
  delivery: Delivery;
  assignment: DeliveryAssignmentSummary;
  /** The list the teacher came from, passed on to the pages opened here. */
  from: string;
  /** Lists stay where they are; the assignment's own page has to leave. */
  onDeleted?: () => void;
  /** Lists leave the link out until there is work to open; the assignment's own page always has it. */
  alwaysShowSubmissions?: boolean;
}

export function AssignmentActions({
  delivery,
  assignment,
  from,
  onDeleted,
  alwaysShowSubmissions = false,
}: AssignmentActionsProps) {
  const [dialog, setDialog] = useState<'publish' | 'unpublish' | 'delete' | null>(null);
  const unpublish = useUnpublishDeliveryAssignment();
  const remove = useDeleteDeliveryAssignment();
  const { title, status } = assignment;
  const ids = { deliveryId: delivery.id, assignmentId: assignment.id };
  const blocked = isDeliveryBlocked(delivery);
  // Grading is refused on a blocked delivery, so the work can only be viewed.
  const toGrade = blocked ? 0 : countToGrade(assignment);
  const submissionsPath = PATHS.teacher.deliveryAssignmentSubmissions(delivery.id, assignment.id);
  const hasSubmissions = assignment.submittedCount > 0;
  const showSubmissions = alwaysShowSubmissions
    ? status === 'PUBLISHED' || hasSubmissions
    : hasSubmissions && toGrade === 0;
  const closeDialog = () => {
    setDialog(null);
  };

  const onUnpublish = async () => {
    try {
      await unpublish.mutateAsync(ids);
      toast.success(`${title} hidden`);
    } catch (error) {
      toastError(error, ASSIGNMENT_ERRORS, { context: `${title} was not hidden.` });
    }
    closeDialog();
  };

  const onDelete = async () => {
    try {
      await remove.mutateAsync(ids);
      toast.success(`${title} deleted`);
      onDeleted?.();
    } catch (error) {
      toastError(error, ASSIGNMENT_ERRORS, { context: `${title} was not deleted.` });
    }
    closeDialog();
  };

  const moreActions: MenuAction[] = [
    ...(status === 'PUBLISHED'
      ? [
          {
            label: 'Unpublish',
            icon: EyeOff,
            disabled: blocked,
            onSelect: () => {
              setDialog('unpublish');
            },
          },
        ]
      : []),
    ...(assignment.submissionCount === 0
      ? [
          {
            label: 'Delete',
            icon: Trash2,
            danger: true,
            disabled: blocked,
            onSelect: () => {
              setDialog('delete');
            },
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {toGrade > 0 && (
        <ButtonLink
          to={withParams(submissionsPath, { state: 'SUBMITTED' })}
          state={{ from }}
          size="sm"
          aria-label={`Grade ${String(toGrade)} for ${title}`}
        >
          Grade {toGrade}
        </ButtonLink>
      )}
      {showSubmissions && (
        <ButtonLink to={submissionsPath} state={{ from }} variant="secondary" size="sm">
          View submissions
        </ButtonLink>
      )}
      {status !== 'PUBLISHED' && (
        <Button
          size="sm"
          disabled={blocked}
          onClick={() => {
            setDialog('publish');
          }}
        >
          Publish
        </Button>
      )}
      {blocked ? (
        <Button variant="secondary" size="sm" disabled>
          Edit
        </Button>
      ) : (
        <ButtonLink
          to={PATHS.teacher.deliveryAssignmentEdit(delivery.id, assignment.id)}
          state={{ from }}
          variant="secondary"
          size="sm"
          aria-label={`Edit ${title}`}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          Edit
        </ButtonLink>
      )}
      {moreActions.length > 0 && (
        <ActionMenu label={`More actions for ${title}`} actions={moreActions} />
      )}

      {dialog === 'publish' && (
        <PublishAssignmentDialog
          delivery={delivery}
          assignment={assignment}
          from={from}
          onClose={closeDialog}
        />
      )}
      <ConfirmDialog
        open={dialog === 'unpublish'}
        title={`Hide ${title}?`}
        description="Students lose this assignment and their grade for it until you publish it again. Their work is kept."
        confirmLabel="Unpublish"
        pending={unpublish.isPending}
        pendingLabel="Unpublishing…"
        onConfirm={() => void onUnpublish()}
        onCancel={closeDialog}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        tone="danger"
        title={`Delete ${title}?`}
        description="This can't be undone."
        confirmLabel="Delete"
        pending={remove.isPending}
        pendingLabel="Deleting…"
        onConfirm={() => void onDelete()}
        onCancel={closeDialog}
      />
    </div>
  );
}
