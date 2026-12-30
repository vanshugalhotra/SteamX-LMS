// TODO: these mirror the backend DTOs by hand. Generate them from Swagger
// (or share a typed API client) so they cannot drift.
import type { CourseThumbnail, CourseThumbnailKey } from '@/components/course/course-thumbnails';
import type { ContentStatus } from '@/lib/content-status';
import type { LessonAudience } from '@/features/admin/modules/lessons/model/types';

export interface Course {
  id: string;
  title: string;
  description: string | null;
  thumbnail: CourseThumbnail;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

/** A course in the list, with what is inside it. */
export interface CourseListItem extends Course {
  /** Modules and lessons in any status. */
  moduleCount: number;
  lessonCount: number;
  publishedLessonCount: number;
  archivedLessonCount: number;
}

export interface CourseListParams {
  page: number;
  limit: number;
  q?: string;
  status?: ContentStatus;
  sort?: CourseSort;
}

export type CourseSort = 'title' | 'created' | 'updated';

export type CourseStatusFilter = ContentStatus | 'ALL';

export interface CreateCoursePayload {
  title: string;
  description?: string | null;
  thumbnailKey?: CourseThumbnailKey;
}

export interface UpdateCoursePayload {
  title?: string;
  description?: string | null;
  thumbnailKey?: CourseThumbnailKey;
}

export interface CourseOutlineLesson {
  id: string;
  title: string;
  position: number;
  status: ContentStatus;
  audience: LessonAudience;
  /** Active deliveries with a release. Kept even while the lesson is Teachers only. */
  releaseCount: number;
  /** Top-level blocks; 0 means the lesson is empty. */
  blockCount: number;
}

export interface CourseOutlineModule {
  id: string;
  title: string;
  position: number;
  status: ContentStatus;
  lessons: CourseOutlineLesson[];
}

export interface CourseOutline {
  course: Pick<Course, 'id' | 'title' | 'description' | 'thumbnail' | 'status'>;
  modules: CourseOutlineModule[];
}
