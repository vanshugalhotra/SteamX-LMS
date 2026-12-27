import type { StudentLearningModule } from './types';

export function getProgressPercentage(completedLessons: number, totalLessons: number) {
  return totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;
}

/** Counts from the outline, which holds exactly the lessons released to this student. */
export function getOutlineProgress(modules: StudentLearningModule[]) {
  const lessons = modules.flatMap((module) => module.lessons);
  return {
    lessons,
    completed: lessons.filter((lesson) => lesson.completed).length,
    next: lessons.find((lesson) => !lesson.completed),
  };
}
