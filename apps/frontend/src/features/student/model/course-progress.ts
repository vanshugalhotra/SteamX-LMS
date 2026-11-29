import type { StudentLearningCourse } from './types';

export function getCourseProgress(course: StudentLearningCourse) {
  return course.totalLessons > 0
    ? Math.min(100, Math.round((course.completedLessons / course.totalLessons) * 100))
    : 0;
}
