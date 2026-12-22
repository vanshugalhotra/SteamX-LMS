import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { NewPasswordInput } from '@/components/ui/new-password-input';
import { PasswordInput } from '@/components/ui/password-input';
import { ApiError } from '@/lib/api-client';
import { queryClient } from '@/lib/query-client';
import { changePassword } from '../api/api';
import { AuthLayout } from '../components/AuthLayout';
import { getErrorMessages } from '@/lib/api-errors';
import { newPasswordSchema } from '@/lib/password-policy';
import { getHomePath } from '../model/redirects';
import { sessionQueryOptions, useLogout } from '../queries';
import { Spinner } from '@/components/ui/spinner';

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
  const navigate = useNavigate();
  const logout = useLogout();
  const [errorMessages, setErrorMessages] = useState<string[]>([]);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    setErrorMessages([]);
    try {
      const profile = await changePassword({ currentPassword, newPassword });
      queryClient.setQueryData(sessionQueryOptions.queryKey, profile);
      await navigate(getHomePath(profile), { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return;
      setErrorMessages(getErrorMessages(error));
    }
  });

  return (
    <AuthLayout>
      <p className="text-sm font-medium text-primary">Account security</p>
      <h1 className="mt-1 text-xl font-semibold sm:text-2xl">
        Set a new password
      </h1>
      <p className="mt-2 text-sm text-neutral-600">
        You need to change your password before continuing.
      </p>

      {errorMessages.length > 0 && (
        <Alert className="mt-6">
          {errorMessages.length === 1 ? (
            errorMessages[0]
          ) : (
            <ul className="list-disc pl-4">
              {errorMessages.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
        </Alert>
      )}

      <form
        noValidate
        className="mt-8"
        onSubmit={(e) => {
          void onSubmit(e);
        }}
      >
        <FormField label="Current password" error={errors.currentPassword?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...register('currentPassword')}
              autoComplete="current-password"
              placeholder="Enter your current password"
              className="h-12"
              disabled={isSubmitting}
            />
          )}
        </FormField>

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
                  placeholder="Enter a new password"
                  className="h-12"
                  disabled={isSubmitting}
                />
              )}
            />
          )}
        </FormField>

        <FormField label="Confirm new password" error={errors.confirmPassword?.message}>
          {(control) => (
            <PasswordInput
              {...control}
              {...register('confirmPassword')}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              className="h-12"
              disabled={isSubmitting}
            />
          )}
        </FormField>

        <Button
          type="submit"
          size="lg"
          className="mt-2 w-full"
          disabled={isSubmitting || logout.isPending}
        >
          {isSubmitting ? (
            <>
              <Spinner />
              Saving…
            </>
          ) : (
            'Change password'
          )}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="lg"
          className="mt-3 w-full"
          disabled={isSubmitting || logout.isPending}
          onClick={() => {
            logout.mutate();
          }}
        >
          {logout.isPending ? (
            <>
              <Spinner />
              Signing out…
            </>
          ) : (
            'Sign out'
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
