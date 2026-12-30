/**
 * The `⋮` menu for the teacher, student and admin lists. The dialogs belong to the page, not the row: a
 * refreshed list can drop the row while its dialog is still showing a password.
 */
import { useState } from 'react';
import { KeyRound, Pencil, UserCheck, UserX } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ActionMenu } from '@/components/ui/action-menu';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toastError } from '@/lib/toast-error';
import { ResetCredentialDialog } from './components/ResetCredentialDialog';
import { DEACTIVATE_DESCRIPTION } from './model/deactivation';
import type { UserListItem, UserRoleKey, UserStatus } from './model/types';
import { useUpdateUserStatus } from './queries';

export function useUserRowActions(
  role: UserRoleKey,
  editPath: (id: string) => string,
  /** The signed-in admin: the backend rejects a reset or status change of yourself. */
  selfId?: string,
) {
  const navigate = useNavigate();
  const updateStatus = useUpdateUserStatus();
  const [resetting, setResetting] = useState<UserListItem | null>(null);
  const [deactivating, setDeactivating] = useState<UserListItem | null>(null);

  const changeStatus = async (user: UserListItem, status: UserStatus) => {
    try {
      await updateStatus.mutateAsync({ id: user.id, status });
      toast.success(`${user.name} is now ${status === 'ACTIVE' ? 'active' : 'inactive'}`);
    } catch (error) {
      toastError(error);
    }
    setDeactivating(null);
  };

  const menu = (user: UserListItem) => (
    <ActionMenu
      label={`Actions for ${user.name}`}
      actions={[
        {
          label: 'Edit',
          icon: Pencil,
          onSelect: () => {
            void navigate(editPath(user.id));
          },
        },
        ...(user.id === selfId
          ? []
          : [
              {
                label: 'Reset password',
                icon: KeyRound,
                onSelect: () => {
                  setResetting(user);
                },
              },
              user.status === 'ACTIVE'
                ? {
                    label: 'Deactivate',
                    icon: UserX,
                    danger: true,
                    onSelect: () => {
                      setDeactivating(user);
                    },
                  }
                : {
                    label: 'Activate',
                    icon: UserCheck,
                    disabled: updateStatus.isPending,
                    onSelect: () => {
                      void changeStatus(user, 'ACTIVE');
                    },
                  },
            ]),
      ]}
    />
  );

  const dialogs = (
    <>
      {resetting && (
        <ResetCredentialDialog
          user={resetting}
          open
          onClose={() => {
            setResetting(null);
          }}
        />
      )}
      {deactivating && (
        <ConfirmDialog
          open
          tone="danger"
          title={`Deactivate ${deactivating.name}?`}
          description={DEACTIVATE_DESCRIPTION[role]}
          confirmLabel="Deactivate"
          pending={updateStatus.isPending}
          pendingLabel="Deactivating…"
          onConfirm={() => {
            void changeStatus(deactivating, 'INACTIVE');
          }}
          onCancel={() => {
            setDeactivating(null);
          }}
        />
      )}
    </>
  );

  return { menu, dialogs };
}
