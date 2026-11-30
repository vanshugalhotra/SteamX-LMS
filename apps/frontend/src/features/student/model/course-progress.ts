import type { StudentLearningCourse } from './types';

export function getProgressPercentage(completedLessons: number, totalLessons: number) {
  return totalLessons > 0
    ? Math.min(100, Math.round((completedLessons / totalLessons) * 100))
    : 0;
}

export function getCourseProgress(course: StudentLearningCourse) {
  return getProgressPercentage(course.completedLessons, course.totalLessons);
}
