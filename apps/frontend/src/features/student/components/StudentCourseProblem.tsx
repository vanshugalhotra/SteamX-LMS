import { PATHS } from '@/lib/paths';
import { ACCESS_ENDED_MESSAGE, getCourseProblem } from '../model/course-problem';
import { useAllStudentCourses } from '../queries';
import { StudentPageNotice } from './StudentPageNotice';

const PAGES = {
  course: {
    back: { label: 'Back to courses', to: PATHS.student.courses },
    hint: 'Check the link, or open the course from your courses.',
  },
  assignment: {
    back: { label: 'Back to assignments', to: PATHS.student.assignments },
    hint: 'Check the link, or open it from your assignments.',
  },
};

/** Explains why a course or its assignment can't be opened, without revealing whether a course outside the student's own exists. */
export function StudentCourseProblem({
  deliveryId,
  error,
  onRetry,
  page = 'course',
}: {
  deliveryId: string;
  error: unknown;
  onRetry: () => void;
  page?: keyof typeof PAGES;
}) {
  const { back, hint } = PAGES[page];
  const problem = getCourseProblem(error);
  // The failed request carries no title; the course list still includes ended courses.
  const course = useAllStudentCourses().data?.find((item) => item.deliveryId === deliveryId);

  if (problem === 'ended') {
    return (
      <StudentPageNotice
        title={course?.course.title ?? 'Access ended'}
        message={ACCESS_ENDED_MESSAGE}
        back={back}
      />
    );
  }
  if (problem === 'missing') {
    return <StudentPageNotice title={`We can't find this ${page}`} message={hint} back={back} />;
  }
  return (
    <StudentPageNotice
      title={`We couldn't load this ${page}`}
      error={error}
      back={back}
      onRetry={onRetry}
    />
  );
}
