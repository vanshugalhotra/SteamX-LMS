/** Delete for a teacher or student, shown below the edit form. */
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import type { User } from '../model/types';
import { useDeleteUser } from '../queries';

interface UserDeleteActionProps {
  user: User;
  resource: 'Teacher' | 'Student';
  listPath: string;
}

export function UserDeleteAction({ user, resource, listPath }: UserDeleteActionProps) {
  const navigate = useNavigate();
  const remove = useDeleteUser();
  const [confirming, setConfirming] = useState(false);
  const noun = resource.toLowerCase();

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 p-4">
      <p className="text-xs text-gray-600">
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
      <DeleteDialog
        open={confirming}
        resource={resource}
        name={user.name}
        description={`The ${noun} account will be deleted permanently.`}
        onDelete={() => remove.mutateAsync(user.id)}
        onDeleted={() => {
          void navigate(listPath, { state: { discardChanges: true } });
        }}
        onClose={() => {
          setConfirming(false);
        }}
      />
    </div>
  );
}
