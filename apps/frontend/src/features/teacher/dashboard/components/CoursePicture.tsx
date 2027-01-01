import { CourseCover } from '@/components/course/CourseCover';
import type { CourseThumbnailKey } from '@/components/course/course-thumbnails';

/** Small course picture in a list row. A grey tile holds its place until the course is known. */
export function CoursePicture({ thumbnail }: { thumbnail: CourseThumbnailKey | undefined }) {
  return thumbnail ? (
    <CourseCover thumbnail={thumbnail} className="size-12 shrink-0 rounded-lg" />
  ) : (
    <span aria-hidden="true" className="size-12 shrink-0 rounded-lg bg-neutral-100" />
  );
}
