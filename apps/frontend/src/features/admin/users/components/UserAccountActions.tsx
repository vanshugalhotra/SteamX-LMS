/** STEAMX ID, password and delete for one user, shown below the edit form. */
import { useState, type ReactNode } from 'react';
import { IdCard } from 'lucide-react';
import { useNavigate } from 'react-router';
import { FormSection } from '@/components/form/FormSection';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DeleteDialog } from '@/components/ui/delete-dialog';
import { USER_ROLES } from '../model/roles';
import type { User, UserRoleKey } from '../model/types';
import { useDeleteUser } from '../queries';
import { RenameSteamxIdDialog } from './RenameSteamxIdDialog';
import { ResetCredentialDialog } from './ResetCredentialDialog';
import { SteamxIdCell } from '@/components/ui/steamx-id-cell';

function ActionRow({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 max-sm:*:[button]:w-full">
      <div className="min-w-0 flex-1 basis-64">
        <h3 className="flex flex-wrap items-center gap-2 font-sans text-sm font-semibold text-neutral-900">
          {title}
        </h3>
        <div className="mt-0.5 text-sm text-neutral-600">{description}</div>
      </div>
      {action}
    </div>
  );
}

interface UserAccountActionsProps {
  user: User;
  role: UserRoleKey;
  /** The signed-in admin's own account: the backend rejects a reset or delete of yourself. */
  isSelf?: boolean;
}

export function UserAccountActions({ user, role, isSelf = false }: UserAccountActionsProps) {
  const navigate = useNavigate();
  const remove = useDeleteUser();
  const [open, setOpen] = useState<'rename' | 'reset' | 'delete' | null>(null);
  const { label, listPath } = USER_ROLES[role];
  const noun = label.toLowerCase();
  const close = () => {
    setOpen(null);
  };

  return (
    <>
      <Card>
        <FormSection
          title="Sign-in details"
          description={
            isSelf
              ? 'This is your own account. Another admin must change its status, reset its password or delete it.'
              : 'Changes here apply right away, without saving the form.'
          }
          icon={IdCard}
        >
          <div className="divide-y divide-border *:py-4 *:first:pt-0 *:last:pb-0">
            <ActionRow
              title="STEAMX ID"
              description={<SteamxIdCell steamxId={user.steamxId} />}
              action={
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setOpen('rename');
                  }}
                >
                  Rename STEAMX ID
                </Button>
              }
            />
            {!isSelf && (
              <ActionRow
                title={
                  <>
                    Password
                    {user.mustChangePassword && <Badge variant="warning">Temporary password</Badge>}
                  </>
                }
                description={`A reset signs this ${noun} out. They choose a new password at their next sign-in.`}
                action={
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setOpen('reset');
                    }}
                  >
                    Reset password
                  </Button>
                }
              />
            )}
          </div>
        </FormSection>
      </Card>

      {!isSelf && (
        <Card>
          <ActionRow
            title="Added by mistake?"
            description={`You can delete this ${noun} only if they have no activity history. Otherwise, set the account to inactive.`}
            action={
              <Button
                type="button"
                variant="dangerOutline"
                onClick={() => {
                  setOpen('delete');
                }}
              >
                Delete {noun}
              </Button>
            }
          />
        </Card>
      )}

      <RenameSteamxIdDialog user={user} open={open === 'rename'} onClose={close} />
      {open === 'reset' && <ResetCredentialDialog user={user} onClose={close} />}
      <DeleteDialog
        open={open === 'delete'}
        resource={label}
        name={user.name}
        description={`The ${noun} account will be deleted permanently.`}
        onDelete={() => remove.mutateAsync(user.id)}
        onDeleted={() => {
          void navigate(listPath, { replace: true, state: { discardChanges: true } });
        }}
        onClose={close}
      />
    </>
  );
}
