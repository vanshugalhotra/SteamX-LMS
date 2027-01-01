import { isRouteErrorResponse, useRouteError } from 'react-router';
import { CloudAlert, Lock, SearchX, TriangleAlert, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StateIcon } from '@/components/ui/state-icon';
import { RequestId } from '@/components/ui/error-state';
import { PATHS } from '@/lib/paths';
import { usePageTitle } from '@/lib/use-page-title';
import { buttonVariants } from '@/components/ui/button-variants';
import { ApiError } from '@/lib/api-client';
import {
  getErrorKind,
  getErrorMessage,
  getSupportRequestId,
  NETWORK_MESSAGE,
} from '@/lib/api-errors';

export function RootFallback() {
  return (
    <div className="grid min-h-screen place-items-center" role="status" aria-label="Loading">
      <div className="size-8 animate-spin rounded-full border-3 border-primary-tint border-t-primary" />
    </div>
  );
}

interface FallbackScreenProps {
  icon: LucideIcon;
  /** Colours of the icon circle. */
  iconClass?: string;
  title: string;
  message: string;
  requestId?: string;
  /** Show "Try again" (reload). Leave off when retrying cannot help. */
  retry?: boolean;
}

function FallbackScreen({
  icon,
  iconClass,
  title,
  message,
  requestId,
  retry = false,
}: FallbackScreenProps) {
  usePageTitle(title);
  // React Router numbers this tab's in-app history from 0; at 0, Back would do nothing or leave the app.
  const historyState = window.history.state as { idx?: number } | null;
  const canGoBack = (historyState?.idx ?? 0) > 0;

  return (
    <div role="alert" className="grid min-h-screen place-items-center p-6">
      <div className="max-w-sm text-center">
        <StateIcon icon={icon} className={iconClass} plain={iconClass !== undefined} />
        <h1 className="mt-5 mb-2 text-xl font-semibold">{title}</h1>
        <p className="mb-5 text-sm text-neutral-600">{message}</p>
        {requestId && (
          <div className="mb-5 flex justify-center">
            <RequestId requestId={requestId} />
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {retry && (
            <Button
              onClick={() => {
                window.location.reload();
              }}
            >
              Try again
            </Button>
          )}
          {canGoBack && (
            <Button
              variant="secondary"
              onClick={() => {
                window.history.back();
              }}
            >
              Go back
            </Button>
          )}
          <a href={PATHS.home} className={buttonVariants({ variant: 'secondary' })}>
            Go to home
          </a>
        </div>
      </div>
    </div>
  );
}

/** Unknown route or a resource that does not exist. No retry: it will not appear by retrying. */
export function NotFoundScreen() {
  return (
    <FallbackScreen
      icon={SearchX}
      title="Page not found"
      message="This page doesn't exist or may have been moved. Check the address."
    />
  );
}

/** Pages are loaded on demand; this fails offline, or after a deploy removed the old files. */
function isPageLoadFailure(error: unknown) {
  return (
    error instanceof Error &&
    /dynamically imported module|importing a module script failed|unable to preload css/i.test(
      error.message,
    )
  );
}

/** Route-level error element: loader failures and render crashes inside a route. */
export function RootError() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundScreen />;

  if (error instanceof ApiError) {
    const kind = getErrorKind(error);
    if (kind === 'not-found') return <NotFoundScreen />;
    if (kind === 'forbidden') {
      return (
        <FallbackScreen
          icon={Lock}
          title="No access"
          message="You don't have access to this page. If you think this is a mistake, contact your administrator."
        />
      );
    }
    return (
      <FallbackScreen
        icon={CloudAlert}
        iconClass="bg-danger-tint text-danger-ink"
        title="We couldn't load this page"
        message={getErrorMessage(error)}
        requestId={getSupportRequestId(error)}
        retry
      />
    );
  }

  if (isPageLoadFailure(error)) {
    return (
      <FallbackScreen
        icon={CloudAlert}
        iconClass="bg-danger-tint text-danger-ink"
        title="We couldn't load this page"
        message={
          navigator.onLine
            ? 'The app may have been updated. Check your connection and try again.'
            : NETWORK_MESSAGE
        }
        retry
      />
    );
  }

  // A render crash or something we do not recognise: calm message, never the raw error.
  console.error('Route error:', error);
  return (
    <FallbackScreen
      icon={TriangleAlert}
      iconClass="bg-danger-tint text-danger-ink"
      title="Something went wrong"
      message="This page stopped working. Try again. If it keeps happening, contact support."
      retry
    />
  );
}
