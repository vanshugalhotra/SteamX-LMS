import type { AssignmentTemplateSummary } from '@/features/assignments/model/types';
import type { ContentStatus } from '@/lib/content-status';
import type { CourseOutline, CourseOutlineLesson, CourseOutlineModule } from './types';

export interface BundleLesson extends CourseOutlineLesson {
  assignments: AssignmentTemplateSummary[];
}

export interface BundleModule extends Omit<CourseOutlineModule, 'lessons'> {
  lessons: BundleLesson[];
  /** Linked to the module itself, not to one of its lessons. */
  assignments: AssignmentTemplateSummary[];
}

export interface CourseBundle {
  modules: BundleModule[];
  courseAssignments: AssignmentTemplateSummary[];
  /** Linked to a lesson or module that is not in the bundle. Teachers can still copy published ones. */
  detachedAssignments: AssignmentTemplateSummary[];
}

/**
 * What a school gets with the course. A draft course has no published modules, and archiving a
 * course archives its published ones, so those two show the content that shares the course's status:
 * what schools will get, or what they got.
 */
export function buildCourseBundle(
  { course, modules }: CourseOutline,
  templates: AssignmentTemplateSummary[],
): CourseBundle {
  const isIncluded = ({ status }: { status: ContentStatus }) =>
    status === 'ACTIVE' || status === course.status;
  const assignments = templates.filter(isIncluded);

  const bundleModules = modules.filter(isIncluded).map((module) => ({
    ...module,
    lessons: module.lessons.filter(isIncluded).map((lesson) => ({
      ...lesson,
      assignments: assignments.filter(({ lessonId }) => lessonId === lesson.id),
    })),
    assignments: assignments.filter(({ moduleId }) => moduleId === module.id),
  }));

  const courseAssignments = assignments.filter(({ moduleId, lessonId }) => !moduleId && !lessonId);
  const placed = new Set([
    ...courseAssignments,
    ...bundleModules.flatMap((module) => [
      ...module.assignments,
      ...module.lessons.flatMap((lesson) => lesson.assignments),
    ]),
  ]);

  return {
    modules: bundleModules,
    courseAssignments,
    detachedAssignments: assignments.filter((assignment) => !placed.has(assignment)),
  };
}
