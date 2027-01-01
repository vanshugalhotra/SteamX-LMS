import { PATHS, withParams } from '@/lib/paths';
import type { TeacherToGradeAssignment } from './types';

/** The grading page opens the first student with this filter. */
export function gradingPath({ deliveryId, assignmentId }: TeacherToGradeAssignment) {
  return withParams(PATHS.teacher.deliveryAssignmentSubmissions(deliveryId, assignmentId), {
    state: 'SUBMITTED',
  });
}
