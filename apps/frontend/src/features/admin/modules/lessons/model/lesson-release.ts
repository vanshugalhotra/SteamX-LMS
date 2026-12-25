import type { LessonAudience } from './types';

interface ReleaseInfo {
  audience: LessonAudience;
  releaseCount: number;
}

/**
 * Whether students can open the lesson in some delivery. Releases are kept when a lesson becomes
 * Teachers only, so the count alone is not enough.
 */
export function isReleasedToStudents(lesson: ReleaseInfo): boolean {
  return lesson.audience === 'STUDENT' && lesson.releaseCount > 0;
}

/** Changing the audience of a lesson with releases takes effect for students right away. */
export function audienceChangeAffectsStudents(lesson: ReleaseInfo, next: LessonAudience): boolean {
  return next !== lesson.audience && lesson.releaseCount > 0;
}
