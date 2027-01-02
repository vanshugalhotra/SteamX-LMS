import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import type { AuthProfile } from '@/features/auth/api/api';
import { SESSION_EXPIRED } from '@/features/auth/model/redirects';
import { PATHS } from '@/lib/paths';
import { clearSession, sessionQueryOptions } from '@/features/auth/queries';
import { setApiHandlers } from '@/lib/api-client';
import { queryClient } from '@/lib/query-client';
import { router } from './router';

export function registerSessionHandlers() {
  setApiHandlers({
    onUnauthorized: () => {
      // SPA navigation instead of a full page reload: lets us pass the "session expired"
      // reason through router state, avoids a page flash, and keeps the router and Toaster mounted.
      clearSession(queryClient);
      if (router.state.location.pathname !== PATHS.login) {
        void router.navigate(PATHS.login, {
          replace: true,
          state: {
            reason: SESSION_EXPIRED,
            from: `${router.state.location.pathname}${router.state.location.search}`,
          },
        });
      }
    },
    onForbidden: (error) => {
      if (hasErrorCode(error, API_ERROR_CODE.PASSWORD_CHANGE_REQUIRED)) {
        // The cached profile is stale; update it so the page says that the change is required.
        queryClient.setQueryData<AuthProfile | null>(sessionQueryOptions.queryKey, (old) =>
          old ? { ...old, mustChangePassword: true } : old,
        );
        void router.navigate(PATHS.changePassword, { replace: true });
      }
      // Any other 403 is explained by the screen that made the request.
    },
    onServiceUnavailable: (error) => {
      // CloudFront answers the reload with the maintenance page, which returns to this address afterwards.
      if (hasErrorCode(error, API_ERROR_CODE.MAINTENANCE)) window.location.reload();
    },
  });
}
