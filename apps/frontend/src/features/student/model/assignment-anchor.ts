import type { StudentLearningModule } from './types';

/**
 * The module and lesson an assignment belongs to. The API sets a module or a lesson, never both, so
 * the module of lesson work is found through its lesson.
 */
export function findAssignmentAnchor(
  modules: StudentLearningModule[],
  { moduleId, lessonId }: { moduleId: string | null; lessonId: string | null },
) {
  for (const module of modules) {
    const lesson = module.lessons.find(({ id }) => id === lessonId);
    if (lesson || module.id === moduleId) return { module, lesson };
  }
  return { module: undefined, lesson: undefined };
}
