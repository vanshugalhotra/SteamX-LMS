import { ApiError } from '@/lib/api-client';

export const ACCESS_ENDED_MESSAGE =
  'Access to this course has ended. Your work is saved. Ask your teacher.';
export const LESSON_HIDDEN_MESSAGE =
  'This lesson is no longer available. Your teacher may have hidden it.';

/** Why a course request failed. A broken id in the link is a 400, which means the same as a 404. */
export function getCourseProblem(error: unknown): 'ended' | 'missing' | 'failed' {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.status === 403) return 'ended';
  if (error.status === 400 || error.status === 404) return 'missing';
  return 'failed';
}
