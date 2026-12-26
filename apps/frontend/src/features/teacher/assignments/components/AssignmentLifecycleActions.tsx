import { useState } from 'react';
import { toastError } from '@/lib/toast-error';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PATHS } from '@/lib/paths';
import { ASSIGNMENT_ERRORS } from '../config';
import type { DeliveryAssignmentStatus } from '../model/types';
import {
  useDeleteDeliveryAssignment,
  usePublishDeliveryAssignment,
  useUnpublishDeliveryAssignment,
} from '../queries';

type LifecycleDialog = 'publish' | 'unpublish' | 'delete' | null;

interface AssignmentLifecycleActionsProps {
  deliveryId: string;
  assignmentId: string;
  title: string;
  status: DeliveryAssignmentStatus;
  submissionCount: number;
  size?: 'sm' | 'default';
  className?: string;
  /** Disables the actions and says why under them. */
  blockedReason?: string | null;
  /** Disables the actions where the page already says why. */
  disabled?: boolean;
}

export function AssignmentLifecycleActions({
  deliveryId,
  assignmentId,
  title,
  status,
  submissionCount,
  size = 'sm',
  className,
  blockedReason,
  disabled = false,
}: AssignmentLifecycleActionsProps) {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<LifecycleDialog>(null);
  const publish = usePublishDeliveryAssignment();
  const unpublish = useUnpublishDeliveryAssignment();
  const remove = useDeleteDeliveryAssignment();

  const pending = publish.isPending || unpublish.isPending || remove.isPending;

  const closeDialog = () => {
    if (!pending) setDialog(null);
  };

  const confirm = async () => {
    if (dialog === 'publish') {
      try {
        await publish.mutateAsync({ deliveryId, assignmentId });
        setDialog(null);
        toast.success('Assignment published successfully.', { duration: 5000 });
      } catch (error) {
        setDialog(null);
        toastError(error, ASSIGNMENT_ERRORS, {
          id: 'assignment-publish-failed',
          duration: 6000,
        });
      }
      return;
    }
    if (dialog === 'unpublish') {
      try {
        await unpublish.mutateAsync({ deliveryId, assignmentId });
        setDialog(null);
        toast.success('Assignment unpublished successfully.', { duration: 5000 });
      } catch (error) {
        setDialog(null);
        toastError(error, ASSIGNMENT_ERRORS, {
          id: 'assignment-unpublish-failed',
          duration: 6000,
        });
      }
      return;
    }
    if (dialog === 'delete') {
      try {
        await remove.mutateAsync({ deliveryId, assignmentId });
        toast.success('Assignment deleted successfully.', { duration: 5000 });
        setDialog(null);
        void navigate(PATHS.teacher.deliveryAssignments(deliveryId), { replace: true });
      } catch (error) {
        setDialog(null);
        toastError(error, ASSIGNMENT_ERRORS, {
          id: 'assignment-delete-failed',
          duration: 6000,
        });
      }
    }
  };

  return (
    <div className={className}>
      <div className="flex flex-wrap gap-2">
        {status !== 'PUBLISHED' && (
          <Button
            type="button"
            variant="brand"
            size={size}
            className="rounded-lg"
            disabled={disabled || Boolean(blockedReason)}
            onClick={() => {
              setDialog('publish');
            }}
          >
            Publish
          </Button>
        )}
        {status === 'PUBLISHED' && (
          <Button
            type="button"
            variant="secondary"
            size={size}
            className="rounded-lg"
            disabled={disabled || Boolean(blockedReason)}
            onClick={() => {
              setDialog('unpublish');
            }}
          >
            Unpublish
          </Button>
        )}
        {submissionCount === 0 && (
          <Button
            type="button"
            variant="dangerOutline"
            size={size}
            className="rounded-lg"
            disabled={disabled || Boolean(blockedReason)}
            onClick={() => {
              setDialog('delete');
            }}
          >
            Delete
          </Button>
        )}
        {blockedReason && <p className="w-full text-xs text-neutral-600">{blockedReason}</p>}
      </div>

      <ConfirmDialog
        open={dialog === 'publish'}
        title="Publish assignment?"
        description={`Publish "${title}" so it is visible to students. This requires a due date, valid blueprint, and a student-facing lesson anchor.`}
        confirmLabel="Publish"
        pending={publish.isPending}
        pendingLabel="Publishing…"
        onConfirm={() => {
          void confirm();
        }}
        onCancel={closeDialog}
      />
      <ConfirmDialog
        open={dialog === 'unpublish'}
        title="Unpublish assignment?"
        description={`Hide "${title}" from students. Existing submissions, if any, will be preserved.`}
        confirmLabel="Unpublish"
        pending={unpublish.isPending}
        pendingLabel="Unpublishing…"
        onConfirm={() => {
          void confirm();
        }}
        onCancel={closeDialog}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        title="Delete assignment?"
        description={`Delete "${title}"? This permanently removes the unused assignment and cannot be undone.`}
        confirmLabel="Delete"
        pending={remove.isPending}
        pendingLabel="Deleting…"
        onConfirm={() => {
          void confirm();
        }}
        onCancel={closeDialog}
      />
    </div>
  );
}
