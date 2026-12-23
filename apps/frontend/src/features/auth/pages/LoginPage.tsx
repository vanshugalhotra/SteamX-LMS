import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CircleHelp, LockKeyhole, UserRound } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate, useLocation } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { RequestId } from '@/components/ui/error-state';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { AuthLayout } from '../components/AuthLayout';
import { getPostLoginPath, getReturnPath, SESSION_EXPIRED } from '../model/redirects';
import { useLogin } from '../queries';
import { loginSchema, type LoginValues } from '../model/schemas';
import { getErrorMessage, getSupportRequestId, type ErrorOverrides } from '@/lib/api-errors';
import { ApiError } from '@/lib/api-client';
import { env } from '@/lib/env';

const LOGIN_ERRORS: ErrorOverrides = {
  AUTHENTICATION_FAILED:
    'We couldn’t sign you in. Check your SteamX ID and password, or ask your teacher.',
  UNAUTHORIZED: 'We couldn’t sign you in. Check your SteamX ID and password, or ask your teacher.',
};

// Icon inside the input, left side; the input gets pl-10 to make room.
const FIELD_ICON =
  'pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-neutral-500';

function isSessionExpired(state: unknown) {
  return (
    typeof state === 'object' &&
    state !== null &&
    'reason' in state &&
    state.reason === SESSION_EXPIRED
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const login = useLogin();
  const [rateLimitUntil, setRateLimitUntil] = useState<number | null>(null);
  const marketingUrl = env.VITE_MARKETING_URL;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { steamxId: '', password: '' },
  });

  const location = useLocation();
  const sessionExpired = isSessionExpired(location.state);

  useEffect(() => {
    if (rateLimitUntil === null) return;
    const timeout = window.setTimeout(
      () => {
        setRateLimitUntil(null);
      },
      Math.max(0, rateLimitUntil - Date.now()),
    );
    return () => {
      window.clearTimeout(timeout);
    };
  }, [rateLimitUntil]);

  const onSubmit = handleSubmit((values) => {
    login.mutate(values, {
      onSuccess: (profile) => {
        const returnTo = profile.mustChangePassword ? undefined : getReturnPath(location.state);
        void navigate(returnTo ?? getPostLoginPath(profile), { replace: true });
      },
      onError: (error) => {
        if (
          error instanceof ApiError &&
          error.status === 429 &&
          error.retryAfterSeconds !== undefined &&
          error.retryAfterSeconds > 0
        ) {
          setRateLimitUntil(Date.now() + error.retryAfterSeconds * 1000);
        }
      },
    });
  });

  const busy = login.isPending;

  return (
    <AuthLayout>
      <p className="text-sm font-medium text-primary">Sign in</p>
      <h1 className="mt-1 text-xl font-semibold sm:text-2xl">Welcome back</h1>
      <p className="mt-2 text-sm text-neutral-600">
        Use the SteamX ID and password your teacher gave you.
      </p>

      {sessionExpired && !login.isError && (
        <Alert className="mt-6">Your session has expired. Please sign in again.</Alert>
      )}

      {login.isError && (
        <Alert className="mt-6">
          {getErrorMessage(login.error, LOGIN_ERRORS)}
          {getSupportRequestId(login.error) && (
            <RequestId requestId={getSupportRequestId(login.error) ?? ''} />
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
        <FormField label="SteamX ID" error={errors.steamxId?.message}>
          {(control) => (
            <div className="relative">
              <UserRound className={FIELD_ICON} strokeWidth={1.75} aria-hidden="true" />
              <Input
                {...control}
                {...register('steamxId')}
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Enter your SteamX ID"
                className="h-12 pl-10"
                disabled={busy}
              />
            </div>
          )}
        </FormField>

        <FormField label="Password" error={errors.password?.message}>
          {(control) => (
            <div className="relative">
              <LockKeyhole className={FIELD_ICON} strokeWidth={1.75} aria-hidden="true" />
              <PasswordInput
                {...control}
                {...register('password')}
                autoComplete="current-password"
                placeholder="Enter your password"
                className="h-12 pl-10"
                disabled={busy}
              />
            </div>
          )}
        </FormField>

        <Button
          type="submit"
          size="lg"
          className="mt-2 w-full"
          loading={busy}
          disabled={rateLimitUntil !== null}
        >
          {busy ? (
            'Signing in…'
          ) : (
            <>
              Sign in
              <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </>
          )}
        </Button>
      </form>

      <div className="mt-6 flex items-start gap-3 rounded-lg bg-neutral-50 p-4 text-sm text-neutral-700">
        <CircleHelp
          className="mt-0.5 size-4 shrink-0 text-neutral-500"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <p>Forgot your password or SteamX ID? Ask your teacher. They can reset it for you.</p>
      </div>
      {marketingUrl && (
        <a
          href={marketingUrl}
          className="mt-6 inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-neutral-600 hover:text-primary-dark"
        >
          <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Back to website
        </a>
      )}
    </AuthLayout>
  );
}
