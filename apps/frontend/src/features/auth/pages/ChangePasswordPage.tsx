import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, UserRound } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { NewPasswordInput } from '@/components/ui/new-password-input';
import { PasswordInput } from '@/components/ui/password-input';
import { ApiError } from '@/lib/api-client';
import { queryClient } from '@/lib/query-client';
import { changePassword } from '../api/api';
import { AuthLayout } from '../components/AuthLayout';
import { newPasswordSchema } from '@/lib/password-policy';
import { PATHS } from '@/lib/paths';
import { getHomePath, getReturnPath } from '../model/redirects';
import { sessionQueryOptions, useLogout, useSession } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: newPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

const ROLE_LABELS: Partial<Record<string, string>> = {
  admin: 'Admin',
  teacher: 'Teacher',
  student: 'Student',
};

export function ChangePasswordPage() {
  usePageTitle('Change password');
  const session = useSession();
  const navigate = useNavigate();
  const returnPath = getReturnPath(useLocation().state);
  // Kept from when the page opened: saving clears the flag just before the page closes.
  const [isRequired] = useState(session?.mustChangePassword ?? true);
  const logout = useLogout();
  const [formError, setFormError] = useState<ActionFailure | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const [newPassword, confirmPassword] = useWatch({
    control,
    name: ['newPassword', 'confirmPassword'],
  });
  const passwordsMatch = confirmPassword !== '' && confirmPassword === newPassword;
  const roleLabel = session && ROLE_LABELS[session.roleKey];

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setFormError(null);
    try {
      const profile = await changePassword({ currentPassword, newPassword });
      queryClient.setQueryData(sessionQueryOptions.queryKey, profile);
      if (!isRequired) toast.success('Password changed');
      await navigate(isRequired ? getHomePath(profile) : (returnPath ?? getHomePath(profile)), {
        replace: true,
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return;
      setFormError({ error });
    }
  });

  return (
    <AuthLayout>
      {session && (
        <p className="auth-account">
          <UserRound className="size-4.5 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>
            Signed in as <strong>{session.name}</strong> ({session.steamxId})
            {roleLabel && ` · ${roleLabel}`}
          </span>
        </p>
      )}
      <h1 className="auth-title">Change your password</h1>
      <p className="auth-lead auth-why">
        {isRequired && 'You’re using a temporary password. Choose a new one to continue. '}
        Saving will sign out any other active sessions.
      </p>

      <form
        noValidate
        onSubmit={(e) => {
          void onSubmit(e);
        }}
      >
        {/* Lets password managers save the new password to the right account. */}
        {session && (
          <input
            type="text"
            autoComplete="username"
            value={session.steamxId}
            readOnly
            tabIndex={-1}
            aria-hidden="true"
            className="sr-only"
          />
        )}

        <div className="auth-field">
          <FormField label="Current password" error={errors.currentPassword?.message}>
            {(aria) => (
              <div className="auth-control">
                <PasswordInput
                  {...aria}
                  {...register('currentPassword')}
                  autoComplete="current-password"
                  disabled={isSubmitting}
                />
              </div>
            )}
          </FormField>
        </div>

        <div className="auth-field auth-new-password">
          <FormField
            label="New password"
            help="Remember it. If you forget it, only your teacher or STEAMX admin can reset it."
            error={errors.newPassword?.message}
          >
            {(aria) => (
              <div className="auth-control">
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
                      disabled={isSubmitting}
                    />
                  )}
                />
              </div>
            )}
          </FormField>
        </div>

        <div className="auth-field">
          <FormField label="Confirm new password" error={errors.confirmPassword?.message}>
            {(aria) => (
              <div className="auth-control">
                <PasswordInput
                  {...aria}
                  {...register('confirmPassword')}
                  autoComplete="new-password"
                  disabled={isSubmitting}
                />
                <div role="status">
                  {passwordsMatch && (
                    <p className="auth-match">
                      <Check aria-hidden="true" />
                      Passwords match
                    </p>
                  )}
                </div>
              </div>
            )}
          </FormField>
        </div>

        {formError && <ActionError failure={formError} className="auth-alert" />}

        <Button
          type="submit"
          size="lg"
          className="auth-submit"
          disabled={isSubmitting || logout.isPending}
        >
          {isSubmitting ? 'Saving…' : 'Save new password'}
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="auth-secondary"
          disabled={isSubmitting || logout.isPending}
          onClick={() => {
            if (isRequired) logout.mutate();
            else
              void navigate(returnPath ?? (session ? getHomePath(session) : PATHS.home), {
                replace: true,
              });
          }}
        >
          {!isRequired ? 'Cancel' : logout.isPending ? 'Signing out…' : 'Sign out'}
        </Button>
      </form>
    </AuthLayout>
  );
}
