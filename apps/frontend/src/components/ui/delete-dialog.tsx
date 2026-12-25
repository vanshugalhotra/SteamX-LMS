/** Confirms a permanent delete and explains, in place, why it was refused. */
import { useState } from 'react';
import { toast } from 'sonner';
import { getErrorKind } from '@/lib/api-errors';
import { ConfirmDialog } from './confirm-dialog';
import { ActionError, type ActionFailure } from './error-state';

interface DeleteDialogProps {
  open: boolean;
  /** What is being deleted, e.g. "Course". Used in the toasts. */
  resource: string;
  /** The record's own name, e.g. "Robotics". */
  name: string;
  /** Say when deleting is possible. "This cannot be undone." is added. */
  description: string;
  /** Shown when other records still use this one. Say what to do instead. */
  inUseMessage?: string | ((error: unknown) => string);
  onDelete: () => Promise<unknown>;
  /** Called once the record is gone, e.g. to leave its edit page. */
  onDeleted?: () => void;
  onClose: () => void;
}

export function DeleteDialog({
  open,
  resource,
  name,
  description,
  inUseMessage,
  onDelete,
  onDeleted,
  onClose,
}: DeleteDialogProps) {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ActionFailure | null>(null);

  const close = () => {
    setFailure(null);
    onClose();
  };

  const confirm = async () => {
    setPending(true);
    setFailure(null);
    try {
      await onDelete();
      toast.success(`${resource} deleted`);
    } catch (error) {
      // Any other failure stays in the dialog, so the reason is read where the choice was made.
      if (getErrorKind(error) !== 'not-found') {
        const message = typeof inUseMessage === 'function' ? inUseMessage(error) : inUseMessage;
        setFailure({
          error,
          overrides: message ? { RESOURCE_IN_USE: message } : undefined,
        });
        return;
      }
      toast.info(`${resource} was already deleted`);
    } finally {
      setPending(false);
    }
    close();
    onDeleted?.();
  };

  return (
    <ConfirmDialog
      open={open}
      tone="danger"
      title={`Delete “${name}”?`}
      description={`${description} This cannot be undone.`}
      confirmLabel="Delete"
      pending={pending}
      pendingLabel="Deleting…"
      onConfirm={() => {
        void confirm();
      }}
      onCancel={() => {
        if (!pending) close();
      }}
    >
      {failure && <ActionError failure={failure} />}
    </ConfirmDialog>
  );
}
