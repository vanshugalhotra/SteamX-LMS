import {
  COURSE_THUMBNAIL_KEYS,
  courseThumbnailKey,
  type CourseThumbnailKey,
} from '@/components/course/course-thumbnails';
import type { Course } from './types';

export type ThumbnailUsage = Record<CourseThumbnailKey, number>;

/** How many courses show each thumbnail. Archived ones are retired, so theirs are free again. */
export function countThumbnailUsage(courses: Course[], exceptCourseId?: string): ThumbnailUsage {
  const usage = Object.fromEntries(COURSE_THUMBNAIL_KEYS.map((key) => [key, 0])) as ThumbnailUsage;
  for (const course of courses) {
    if (course.id === exceptCourseId || course.status === 'ARCHIVED') continue;
    usage[courseThumbnailKey(course)] += 1;
  }
  return usage;
}

/** The first of the thumbnails that the fewest courses use. */
export function leastUsedThumbnail(usage: ThumbnailUsage): CourseThumbnailKey {
  return COURSE_THUMBNAIL_KEYS.reduce((best, key) => (usage[key] < usage[best] ? key : best));
}
