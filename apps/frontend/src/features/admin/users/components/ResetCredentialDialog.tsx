import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { useNativeDialog } from '@/components/ui/use-native-dialog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { NewPasswordInput } from '@/components/ui/new-password-input';
import { Spinner } from '@/components/ui/spinner';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { newPasswordSchema } from '@/lib/password-policy';
import { useResetUserPassword } from '../queries';
import type { User } from '../model/types';
import type { CredentialSlipData } from '../model/credential-slip';
import { CredentialSlip } from './CredentialSlip';

// No confirm field: the slip shown after the reset displays the exact password that was set.
const resetPasswordSchema = z.object({ newPassword: newPasswordSchema });

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

interface ResetCredentialDialogProps {
  user: Pick<User, 'id' | 'name' | 'steamxId'>;
  open: boolean;
  onClose: () => void;
  /** Called when the password was changed. Keep the dialog mounted: it shows the slip next. */
  onSuccess?: () => void;
}

export function ResetCredentialDialog({
  user,
  open,
  onClose,
  onSuccess,
}: ResetCredentialDialogProps) {
  const { dialogRef } = useNativeDialog(open);
  const resetPassword = useResetUserPassword();
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const [slip, setSlip] = useState<CredentialSlipData | null>(null);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '' },
  });

  const busy = isSubmitting || resetPassword.isPending;

  // The dialog stays mounted between opens, so drop the password and errors on every close.
  const handleClose = () => {
    setSlip(null);
    setFormError(null);
    reset();
    resetPassword.reset();
    onClose();
  };

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    setFormError(null);
    try {
      await resetPassword.mutateAsync({
        id: user.id,
        newPassword,
      });
      toast.success('Password reset successfully');
      onSuccess?.();
      setSlip({ name: user.name, steamxId: user.steamxId, password: newPassword });
    } catch (error) {
      if (hasErrorCode(error, API_ERROR_CODE.CANNOT_RESET_OWN_PASSWORD)) {
        setFormError('You cannot reset your own password.');
        return;
      }
      setFormError({ error });
    }
  });

  return (
    <dialog
      ref={dialogRef}
      onClose={(event) => {
        // React also reports the `close` of a dialog inside this one.
        if (event.target === event.currentTarget) handleClose();
      }}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      aria-labelledby="reset-credential-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-foreground shadow-2xl backdrop:bg-ink/40"
    >
      <h2 id="reset-credential-title" className="text-lg font-semibold">
        Reset password
      </h2>
      {slip ? (
        <div className="mt-1.5">
          <CredentialSlip data={slip} onDone={handleClose} />
        </div>
      ) : (
        <>
          <p className="mt-1.5 text-sm text-gray-600">
            Set a new password for <span className="font-semibold">{user.steamxId}</span> (
            {user.name}). They will need to change it after their next login.
          </p>
          <Alert variant="warning" className="mt-4">
            The old password stops working and the user is signed out on every device.
          </Alert>

          {formError && <ActionError failure={formError} className="mt-4 mb-4" />}

          <form
            noValidate
            onSubmit={(e) => {
              void onSubmit(e);
            }}
            className="mt-4 space-y-4"
          >
            <FormField label="New password" error={errors.newPassword?.message}>
              {(aria) => (
                <Controller
                  control={control}
                  name="newPassword"
                  render={({ field }) => (
                    <NewPasswordInput
                      {...aria}
                      name={field.name}
                      ref={field.ref}
                      value={field.value}
                      onValueChange={field.onChange}
                      onBlur={field.onBlur}
                      placeholder="Enter or generate a password"
                      disabled={busy}
                      allowGenerate
                    />
                  )}
                />
              )}
            </FormField>

            <div className="mt-5 flex justify-end gap-3">
              <Button type="button" variant="secondary" disabled={busy} onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? (
                  <>
                    <Spinner />
                    Resetting…
                  </>
                ) : (
                  'Reset password'
                )}
              </Button>
            </div>
          </form>
        </>
      )}
    </dialog>
  );
}
