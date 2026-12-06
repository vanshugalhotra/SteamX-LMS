import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { useNativeDialog } from '@/components/ui/use-native-dialog';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { PasswordInput } from '@/components/ui/password-input';
import { Alert } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { API_ERROR_CODE, getErrorMessages, hasErrorCode } from '@/lib/api-errors';
import { useResetUserPassword } from '../queries';
import type { User } from '../model/types';

const resetPasswordSchema = z
  .object({
    newPassword: z.string().min(1, 'Enter a new password'),
    confirmPassword: z.string().min(1, 'Confirm the new password'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

interface ResetCredentialDialogProps {
  user: User;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function ResetCredentialDialog({
  user,
  open,
  onClose,
  onSuccess,
}: ResetCredentialDialogProps) {
  const { dialogRef } = useNativeDialog(open);
  const resetPassword = useResetUserPassword();
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const busy = isSubmitting || resetPassword.isPending;

  const onSubmit = handleSubmit(async ({ newPassword }) => {
    setFormErrors([]);
    try {
      await resetPassword.mutateAsync({
        id: user.id,
        newPassword,
      });
      toast.success('Password reset successfully');
      reset();
      onSuccess();
      onClose();
    } catch (error) {
      if (hasErrorCode(error, API_ERROR_CODE.CANNOT_RESET_OWN_PASSWORD)) {
        setFormErrors(['You cannot reset your own password.']);
        return;
      }
      setFormErrors(getErrorMessages(error));
    }
  });

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      aria-labelledby="reset-credential-title"
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-gray-200 bg-white p-6 text-foreground shadow-2xl backdrop:bg-ink/40"
    >
      <h2 id="reset-credential-title" className="text-lg font-semibold">
        Reset password
      </h2>
      <p className="mt-1.5 text-sm text-gray-600">
        Set a new password for <span className="font-semibold">{user.steamxId}</span> ({user.name}).
        They will need to change it after their next login.
      </p>

      {formErrors.length > 0 && (
        <Alert className="mt-4 mb-4">
          {formErrors.length === 1 ? (
            formErrors[0]
          ) : (
            <ul className="list-disc pl-4">
              {formErrors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
        </Alert>
      )}

      <form
        noValidate
        onSubmit={(e) => {
          void onSubmit(e);
        }}
        className="mt-4 space-y-4"
      >
        <FormField label="New password" error={errors.newPassword?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...register('newPassword')}
              autoComplete="new-password"
              placeholder="Enter a new password"
              disabled={busy}
            />
          )}
        </FormField>

        <FormField label="Confirm new password" error={errors.confirmPassword?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...register('confirmPassword')}
              autoComplete="new-password"
              placeholder="Re-enter the new password"
              disabled={busy}
            />
          )}
        </FormField>

        <div className="mt-5 flex justify-end gap-3">
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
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
    </dialog>
  );
}
