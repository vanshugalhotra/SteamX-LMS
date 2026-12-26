/** Texts after enrolling students, shared by the admin and teacher pages. */
import type { AsyncOption } from '@/components/ui/async-select';
import type { ActionFailure } from '@/components/ui/error-state';
import { ApiError } from '@/lib/api-client';
import { API_ERROR_CODE, hasErrorCode } from '@/lib/api-errors';
import { plural } from '@/lib/plural';

/** For example "2 students enrolled, 1 reactivated". Zero counts are left out. */
export function describeEnrollmentCounts(counts: {
  enrolled: number;
  reactivated: number;
  alreadyEnrolled: number;
}) {
  const parts = [
    { count: counts.enrolled, result: 'enrolled' },
    { count: counts.reactivated, result: 'reactivated' },
    { count: counts.alreadyEnrolled, result: 'already enrolled' },
  ].filter(({ count }) => count > 0);
  return parts
    .map(({ count, result }, index) =>
      index === 0 ? `${plural(count, 'student')} ${result}` : `${String(count)} ${result}`,
    )
    .join(', ');
}

/**
 * One student who can't be enrolled fails the whole request, so name that student.
 * The API leaves out the ids when the change happened while it was saving.
 */
export function describeEnrollmentFailure(
  error: unknown,
  students: readonly AsyncOption[],
): ActionFailure {
  const isInactive = hasErrorCode(error, API_ERROR_CODE.STUDENT_NOT_ACTIVE);
  const isMissing = hasErrorCode(error, API_ERROR_CODE.STUDENT_NOT_FOUND);
  if (students.length < 2 || (!isInactive && !isMissing)) return { error };

  const details = error instanceof ApiError ? error.details : undefined;
  const { studentIds = [] } = (details ?? {}) as { studentIds?: string[] };
  const names = students
    .filter((student) => studentIds.includes(student.value))
    .map((student) => student.label);
  const who = names.length > 0 ? new Intl.ListFormat('en').format(names) : 'One of the students';
  const verb = names.length > 1 ? 'are' : 'is';
  const reason = isInactive ? 'inactive' : 'no longer in this school';
  return `${who} ${verb} ${reason}. No students were added. Remove the student with the problem and try again.`;
}
