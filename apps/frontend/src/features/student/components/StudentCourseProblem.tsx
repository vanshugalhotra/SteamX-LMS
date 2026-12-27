import { getErrorMessage } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { ACCESS_ENDED_MESSAGE, getCourseProblem } from '../model/course-problem';
import { useAllStudentCourses } from '../queries';
import { StudentPageNotice } from './StudentPageNotice';

const BACK_TO_COURSES = { label: 'Back to courses', to: PATHS.student.courses };

/** Explains why a course can't be opened, without revealing whether a course outside the student's own exists. */
export function StudentCourseProblem({
  deliveryId,
  error,
  onRetry,
}: {
  deliveryId: string;
  error: unknown;
  onRetry: () => void;
}) {
  const problem = getCourseProblem(error);
  // The failed request carries no title; the course list still includes ended courses.
  const course = useAllStudentCourses().data?.find((item) => item.deliveryId === deliveryId);

  if (problem === 'ended') {
    return (
      <StudentPageNotice
        title={course?.course.title ?? 'Access ended'}
        message={ACCESS_ENDED_MESSAGE}
        back={BACK_TO_COURSES}
      />
    );
  }
  if (problem === 'missing') {
    return (
      <StudentPageNotice
        title="We can't find this course"
        message="Check the link, or open the course from your courses."
        back={BACK_TO_COURSES}
      />
    );
  }
  return (
    <StudentPageNotice
      title="We couldn't load this course"
      message={getErrorMessage(error)}
      back={BACK_TO_COURSES}
      onRetry={onRetry}
    />
  );
}
