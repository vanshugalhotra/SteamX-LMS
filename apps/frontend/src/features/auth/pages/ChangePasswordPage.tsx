import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CircleCheck } from 'lucide-react';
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
      <h1 className="text-2xl font-semibold">Change your password</h1>
      <p className="mt-2 mb-6 text-sm text-neutral-600">
        {session && (
          <>
            Signed in as <strong className="font-semibold text-neutral-800">{session.name}</strong>{' '}
            ({session.steamxId}).{' '}
          </>
        )}
        {isRequired && 'You’re using a temporary password, so choose a new one to continue. '}
        Saving signs you out on your other devices.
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

        <FormField label="Current password" error={errors.currentPassword?.message}>
          {(aria) => (
            <PasswordInput
              {...aria}
              className="sm:text-base"
              {...register('currentPassword')}
              autoComplete="current-password"
              disabled={isSubmitting}
            />
          )}
        </FormField>

        <div className="auth-new-password">
          <FormField
            label="New password"
            help={`Choose one you’ll remember. Only your ${session?.roleKey === 'student' ? 'teacher' : 'STEAMX admin'} can reset it.`}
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
                      className="sm:text-base"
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

        <FormField label="Confirm new password" error={errors.confirmPassword?.message}>
          {(aria) => (
            <div>
              <PasswordInput
                {...aria}
                className="sm:text-base"
                {...register('confirmPassword')}
                autoComplete="new-password"
                disabled={isSubmitting}
              />
              <div role="status">
                {passwordsMatch && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-sm text-success-ink">
                    <CircleCheck
                      className="size-4 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    Passwords match
                  </p>
                )}
              </div>
            </div>
          )}
        </FormField>

        {formError && <ActionError failure={formError} className="mb-5" />}

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={isSubmitting || logout.isPending}
        >
          {isSubmitting ? 'Saving…' : 'Save new password'}
        </Button>

        <Button
          type="button"
          variant="ghost"
          className="mt-2 w-full"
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
