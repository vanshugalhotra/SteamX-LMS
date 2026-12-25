import type {
  CourseOutline,
  CourseOutlineLesson,
  CourseOutlineModule,
} from '@/features/admin/courses/model/types';

export interface LessonLocation {
  courseTitle: string;
  module: CourseOutlineModule;
  /** Place in the list, as on the curriculum page. `position` can have gaps after a delete. */
  moduleNumber: number;
  lessonNumber: number;
  lesson: CourseOutlineLesson;
  previous?: CourseOutlineLesson;
  next?: CourseOutlineLesson;
}

/** Finds a lesson in its course outline, with its neighbours across module borders. */
export function locateLesson(
  outline: CourseOutline | undefined,
  lessonId: string,
): LessonLocation | undefined {
  if (!outline) return undefined;
  const lessons = outline.modules.flatMap((module) => module.lessons);
  const index = lessons.findIndex((lesson) => lesson.id === lessonId);
  const module = outline.modules.find((item) => item.lessons.includes(lessons[index]));
  if (!module) return undefined;
  return {
    courseTitle: outline.course.title,
    module,
    moduleNumber: outline.modules.indexOf(module) + 1,
    lessonNumber: module.lessons.indexOf(lessons[index]) + 1,
    lesson: lessons[index],
    previous: lessons[index - 1],
    next: lessons[index + 1],
  };
}
