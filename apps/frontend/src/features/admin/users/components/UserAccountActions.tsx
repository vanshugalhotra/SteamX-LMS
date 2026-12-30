/** Password reset and delete for a teacher or student, shown below the edit form. */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import type { User } from '../model/types';
import { useDeleteUser } from '../queries';
import { ResetCredentialDialog } from './ResetCredentialDialog';

interface UserAccountActionsProps {
  user: User;
  resource: 'Teacher' | 'Student';
  listPath: string;
}

export function UserAccountActions({ user, resource, listPath }: UserAccountActionsProps) {
  const navigate = useNavigate();
  const remove = useDeleteUser();
  const [confirming, setConfirming] = useState(false);
  const [resetting, setResetting] = useState(false);
  const noun = resource.toLowerCase();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white p-4">
        <p className="min-w-0 flex-1 basis-64 text-sm text-neutral-600">
          Resetting the password signs this {noun} out. They choose a new one at their next sign-in.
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white p-4">
        <p className="min-w-0 flex-1 basis-64 text-sm text-neutral-600">
          Deleting is only possible when this {noun} has no activity history. Otherwise, set the
          account to inactive.
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setConfirming(true);
          }}
        >
          Delete
        </Button>
      </div>
      {resetting && (
        <ResetCredentialDialog
          user={user}
          open
          onClose={() => {
            setResetting(false);
          }}
        />
      )}
      <DeleteDialog
        open={confirming}
        resource={resource}
        name={user.name}
        description={`The ${noun} account will be deleted permanently.`}
        onDelete={() => remove.mutateAsync(user.id)}
        onDeleted={() => {
          void navigate(listPath, { replace: true, state: { discardChanges: true } });
        }}
        onClose={() => {
          setConfirming(false);
        }}
      />
    </div>
  );
}
