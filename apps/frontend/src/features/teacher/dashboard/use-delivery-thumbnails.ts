import { courseThumbnailKey, type CourseThumbnailKey } from '@/components/course/course-thumbnails';
import { useActiveTeacherDeliveries } from '../deliveries/queries';

/**
 * The course picture of each active delivery, by delivery id. The dashboard lists don't carry it.
 * Empty until the deliveries have loaded, and stays empty if they fail: the pictures are a bonus.
 */
export function useDeliveryThumbnails() {
  const { data } = useActiveTeacherDeliveries();
  return new Map<string, CourseThumbnailKey>(
    data?.map(({ id, course }) => [id, courseThumbnailKey(course)]),
  );
}
