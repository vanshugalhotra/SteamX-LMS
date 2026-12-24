import { APP_BASE, PATHS } from '@/lib/paths';
import type { AuthProfile } from '../api/api';

export const SESSION_EXPIRED = 'session-expired';

/** Home page of a signed-in user. */
export function getHomePath(profile: Pick<AuthProfile, 'roleKey'>) {
  if (profile.roleKey === 'teacher') return PATHS.teacher.dashboard;
  if (profile.roleKey === 'admin') return PATHS.admin.dashboard;
  if (profile.roleKey === 'student') return PATHS.student.dashboard;
  return PATHS.home;
}

/** Where a signed-in user belongs right now. */
export function getPostLoginPath(profile: AuthProfile) {
  return profile.mustChangePassword ? PATHS.changePassword : getHomePath(profile);
}

/** In-app path to return to after signing in again; ignores anything that is not an app path. */
export function getReturnPath(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('from' in state)) return undefined;
  const from: unknown = state.from;
  if (typeof from !== 'string' || !from.startsWith(`${APP_BASE}/`)) return undefined;
  return from;
}
