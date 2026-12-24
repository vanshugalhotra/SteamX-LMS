/** Password reset and delete for another admin, shown below the edit form. */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PATHS } from '@/lib/paths';
import { toastError } from '@/lib/toast-error';
import { ResetCredentialDialog } from '../../users/components/ResetCredentialDialog';
import type { User } from '../../users/model/types';
import { useDeleteUser } from '../../users/queries';

export function AdminAccountActions({ admin }: { admin: User }) {
  const navigate = useNavigate();
  const remove = useDeleteUser();
  const [resetting, setResetting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const onDelete = () => {
    remove.mutate(admin.id, {
      onSuccess: () => {
        toast.success('Admin deleted');
        void navigate(PATHS.admin.admins, { state: { discardChanges: true } });
      },
      onError: (error) => {
        setConfirmingDelete(false);
        toastError(error, undefined, { id: 'admin-delete-failed' });
      },
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-4">
        <p className="text-xs text-gray-600">
          Resetting the password signs this admin out. They choose a new one at their next sign-in.
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setResetting(true);
          }}
        >
          Reset password
        </Button>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-4">
        <p className="text-xs text-gray-600">
          Deleting is only possible when this admin has no activity history. Otherwise, set the
          account to inactive.
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setConfirmingDelete(true);
          }}
        >
          Delete
        </Button>
      </div>
      <ResetCredentialDialog
        user={admin}
        open={resetting}
        onClose={() => {
          setResetting(false);
        }}
        // Stay open: the dialog shows the login slip next and closes when it is dismissed.
        onSuccess={() => undefined}
      />
      <ConfirmDialog
        open={confirmingDelete}
        tone="danger"
        title={`Delete ${admin.name}?`}
        description="The admin account will be deleted permanently. This cannot be undone."
        confirmLabel="Delete"
        pending={remove.isPending}
        pendingLabel="Deleting…"
        onConfirm={onDelete}
        onCancel={() => {
          setConfirmingDelete(false);
        }}
      />
    </div>
  );
}
