import { PATHS } from '@/lib/paths';

/** Whether a page was opened from the dashboard. Its path can carry the open tab, `?work=drafts`. */
export function isTeacherDashboard(path: string) {
  return path.split('?')[0] === PATHS.teacher.dashboard;
}
