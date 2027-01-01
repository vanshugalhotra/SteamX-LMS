import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate, useLocation, useSearchParams } from 'react-router';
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
import { usePageTitle } from '@/lib/use-page-title';

const LOGIN_ERRORS: ErrorOverrides = {
  AUTHENTICATION_FAILED:
    'We couldn’t sign you in. Check your STEAMX ID and password, or ask your teacher.',
  UNAUTHORIZED: 'We couldn’t sign you in. Check your STEAMX ID and password, or ask your teacher.',
};

function isSessionExpired(state: unknown) {
  return (
    typeof state === 'object' &&
    state !== null &&
    'reason' in state &&
    state.reason === SESSION_EXPIRED
  );
}

export function LoginPage() {
  usePageTitle('Sign in');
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
  const [searchParams] = useSearchParams();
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
        // State: the session ended on an open page. URL: a protected page was opened signed out.
        const returnTo = profile.mustChangePassword
          ? undefined
          : (getReturnPath(location.state) ?? getReturnPath({ from: searchParams.get('from') }));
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
      <h1 className="auth-title">Sign in</h1>
      <p className="auth-lead">Use the STEAMX ID and password you were given.</p>

      <form
        noValidate
        onSubmit={(e) => {
          void onSubmit(e);
        }}
      >
        <div className="auth-field">
          <FormField
            label="STEAMX ID"
            help="Example: NORTH-ADAL042"
            error={errors.steamxId?.message}
          >
            {(control) => (
              <div className="auth-control">
                <Input
                  {...control}
                  {...register('steamxId')}
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={busy}
                />
              </div>
            )}
          </FormField>
        </div>

        <div className="auth-field">
          <FormField label="Password" error={errors.password?.message}>
            {(control) => (
              <div className="auth-control">
                <PasswordInput
                  {...control}
                  {...register('password')}
                  autoComplete="current-password"
                  disabled={busy}
                />
              </div>
            )}
          </FormField>
        </div>

        {sessionExpired && !login.isError && (
          <div role="alert" className="auth-alert">
            Your session has expired. Please sign in again.
          </div>
        )}

        {login.isError && (
          <div role="alert" className="auth-alert">
            {getErrorMessage(login.error, LOGIN_ERRORS)}
            {getSupportRequestId(login.error) && (
              <RequestId requestId={getSupportRequestId(login.error) ?? ''} />
            )}
          </div>
        )}

        <Button
          type="submit"
          size="lg"
          className="auth-submit"
          disabled={busy || rateLimitUntil !== null}
          aria-busy={busy || undefined}
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        <p className="auth-shared">On a shared computer? Log out when you finish.</p>
      </form>

      <div className="auth-help">
        <p>
          <strong>Forgot your password or STEAMX ID?</strong>
        </p>
        <p>Students: ask your teacher.</p>
        <p>Teachers: contact your STEAMX admin.</p>
      </div>

      {marketingUrl && (
        <a href={marketingUrl} className="auth-back">
          <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Back to website
        </a>
      )}
    </AuthLayout>
  );
}
