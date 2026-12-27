import { redirect, type LoaderFunctionArgs } from 'react-router';
import { queryClient } from '@/lib/query-client';
import { getHomePath, getPostLoginPath } from './model/redirects';
import { sessionQueryOptions } from './queries';
import { PATHS, withParams } from '@/lib/paths';
import type { AuthProfile } from './api/api';

export async function guestOnlyLoader() {
  const session = await queryClient.query(sessionQueryOptions);
  return session ? redirect(getPostLoginPath(session)) : null;
}

export function homeLoader() {
  return redirect(PATHS.login);
}

/** Open to everyone signed in: some must change their password, others choose to. */
export async function changePasswordLoader() {
  const session = await queryClient.query(sessionQueryOptions);
  if (!session) return redirect(PATHS.login);
  return session;
}

async function loadProtectedSession(request: Request): Promise<AuthProfile | Response> {
  const session = await queryClient.query(sessionQueryOptions);
  if (!session) {
    // A loader redirect can't carry router state, so the page to return to goes in the URL.
    const { pathname, search } = new URL(request.url);
    return redirect(withParams(PATHS.login, { from: `${pathname}${search}` }));
  }
  if (session.mustChangePassword) return redirect(PATHS.changePassword);
  return session;
}

export function roleProtectedLoader(roleKey: 'admin' | 'teacher' | 'student') {
  return async ({ request }: Pick<LoaderFunctionArgs, 'request'>) => {
    const session = await loadProtectedSession(request);
    if (session instanceof Response) return session;
    if (session.roleKey !== roleKey) return redirect(getHomePath(session));
    return session;
  };
}
