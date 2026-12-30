/**
 * Everything around the fields of the admin, teacher and student forms: save bar, account cards,
 * preview, password slip, deactivation dialog and the unsaved-changes guard.
 * The fields and what saving does stay in each form.
 */
import type { ReactNode, RefObject } from 'react';
import { FormActions } from '@/components/form/FormActions';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { cardClass } from '@/components/ui/card-styles';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { cn } from '@/lib/utils';
import type { CredentialSlipData } from '../model/credential-slip';
import { DEACTIVATE_DESCRIPTION } from '../model/deactivation';
import { USER_ROLES } from '../model/roles';
import type { User, UserRoleKey } from '../model/types';
import { CredentialSlipDialog } from './CredentialSlip';
import { UserAccountActions } from './UserAccountActions';

interface UserFormShellProps {
  role: UserRoleKey;
  /** Present when editing. */
  user?: User;
  /** The signed-in admin's own account. */
  isSelf?: boolean;
  formRef: RefObject<HTMLFormElement | null>;
  formError: ActionFailure | null;
  busy: boolean;
  hasUnsavedChanges: boolean;
  onSubmit: () => Promise<void>;
  onCancel: () => void;
  /** Called with the trimmed name when the admin leaves that field. */
  onNameLeave?: (name: string) => void;
  /** Asks before a save that deactivates the user. */
  deactivation: { open: boolean; onConfirm: () => void; onCancel: () => void };
  /** Login details of the user just created; `data` is null until then. */
  slip: {
    data: CredentialSlipData | null;
    note?: ReactNode;
    onDone: () => void;
    onAddAnother?: () => void;
  };
  /** Cards between the form and the account cards. */
  cards?: ReactNode;
  preview: ReactNode;
  /** The fields. */
  children: ReactNode;
}

export function UserFormShell({
  role,
  user,
  isSelf,
  formRef,
  formError,
  busy,
  hasUnsavedChanges,
  onSubmit,
  onCancel,
  onNameLeave,
  deactivation,
  slip,
  cards,
  preview,
  children,
}: UserFormShellProps) {
  const noun = USER_ROLES[role].label.toLowerCase();

  return (
    <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.1fr)_minmax(20rem,0.9fr)]">
      <div className="min-w-0 space-y-6">
        <form
          ref={formRef}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void onSubmit();
          }}
          onBlur={(event) => {
            if (event.target instanceof HTMLInputElement && event.target.name === 'name') {
              onNameLeave?.(event.target.value.trim());
            }
          }}
          className={cn(cardClass, 'min-w-0')}
        >
          {formError && <ActionError failure={formError} className="mb-5" />}
          {children}
          <FormActions
            busy={busy}
            submitLabel={user ? 'Save changes' : `Create ${noun}`}
            onCancel={onCancel}
            showRequiredNote
          />
        </form>
        {cards}
        {user && <UserAccountActions user={user} role={role} isSelf={isSelf} />}
      </div>
      <CredentialSlipDialog {...slip} />
      {/* Once the slip shows, the account exists and the slip has its own guard. */}
      {slip.data === null && <UnsavedChangesGuard when={hasUnsavedChanges} />}
      <ConfirmDialog
        open={deactivation.open}
        tone="danger"
        title={`Deactivate ${user?.name ?? `this ${noun}`}?`}
        description={DEACTIVATE_DESCRIPTION[role]}
        confirmLabel="Save and deactivate"
        pending={busy}
        pendingLabel="Saving…"
        onConfirm={deactivation.onConfirm}
        onCancel={deactivation.onCancel}
      />
      <div className="min-w-0 xl:sticky xl:top-23 xl:max-h-[calc(100dvh-6.75rem)] xl:self-start xl:overflow-y-auto">
        {preview}
      </div>
    </div>
  );
}
