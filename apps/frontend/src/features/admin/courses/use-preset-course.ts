import { useSearchParams } from 'react-router';
import { useCourse } from './queries';

/**
 * The course a create form starts with, from `?courseId=`. A missing, unknown or unpublished
 * course counts as none: the API only accepts published courses.
 */
export function usePresetCourse() {
  const [params] = useSearchParams();
  const { data, isLoading } = useCourse(params.get('courseId') ?? '');
  return { course: data?.status === 'ACTIVE' ? data : undefined, isLoading };
}
