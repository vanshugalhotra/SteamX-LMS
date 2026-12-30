import type { Course } from '../../generated/prisma/client.js';
import type { CourseContentCounts } from './courses.repository.js';
import type { CourseListItemDto } from './dto/course-list-response.dto.js';
import type { CourseResponseDto } from './dto/course-response.dto.js';
import { toCourseThumbnail } from './course-thumbnail.mapper.js';

export function toCourseResponse(course: Course): CourseResponseDto {
  return {
    id: course.id,
    title: course.title,
    description: course.description,
    thumbnail: toCourseThumbnail(course),
    status: course.status,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
  };
}

export function toCourseListItem(
  course: Course,
  counts: CourseContentCounts | undefined,
): CourseListItemDto {
  const lessons = counts?.lessons ?? { DRAFT: 0, ACTIVE: 0, ARCHIVED: 0 };
  return {
    ...toCourseResponse(course),
    moduleCount: counts?.modules ?? 0,
    lessonCount: lessons.DRAFT + lessons.ACTIVE + lessons.ARCHIVED,
    publishedLessonCount: lessons.ACTIVE,
    archivedLessonCount: lessons.ARCHIVED,
  };
}
