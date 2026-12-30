import type { CourseThumbnailDto } from './dto/course-thumbnail.dto.js';

/** Every response that shows a course uses this, so its thumbnail looks the same everywhere. */
export function toCourseThumbnail(course: { thumbnailKey: string | null }): CourseThumbnailDto {
  return { key: course.thumbnailKey };
}
