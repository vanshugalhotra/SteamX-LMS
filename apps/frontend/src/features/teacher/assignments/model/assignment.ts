/** What a teacher's assignment means on screen: who sees it, what it hangs on, why it is locked. */
import { normalizeBlueprintItems } from '@/features/assignments/model/blueprint';
import type { ReleaseOutlineResponse } from '@/features/deliveries/model/types';
import type {
  DeliveryAssignmentDetail,
  DeliveryAssignmentItem,
  DeliveryAssignmentSummary,
} from './types';

export function countToGrade({
  submittedCount,
  gradedCount,
}: Pick<DeliveryAssignmentSummary, 'submittedCount' | 'gradedCount'>) {
  return submittedCount - gradedCount;
}

export function hasSingleChoice(items: { type: string }[]) {
  return items.some(({ type }) => type === 'SINGLE_CHOICE');
}

/** The outline leaves out archived lessons and modules, so the name can be missing. */
export function anchorLabel(
  { moduleId, lessonId }: Pick<DeliveryAssignmentSummary, 'moduleId' | 'lessonId'>,
  outline: ReleaseOutlineResponse | undefined,
) {
  const modules = outline?.modules ?? [];
  if (lessonId) {
    const lesson = modules.flatMap(({ lessons }) => lessons).find(({ id }) => id === lessonId);
    return lesson ? `Lesson: ${lesson.title}` : 'A lesson';
  }
  if (moduleId) {
    const module = modules.find(({ id }) => id === moduleId);
    return module ? `Module: ${module.title}` : 'A module';
  }
  return 'Whole course';
}

/** Why questions and rubric can't be edited, or null when they can. */
export function contentLockReason(
  assignment: Pick<
    DeliveryAssignmentDetail,
    'contentEditable' | 'sourceTemplateId' | 'submissionCount'
  >,
) {
  if (assignment.contentEditable) return null;
  if (assignment.sourceTemplateId) return "Questions copied from a template can't be changed.";
  if (assignment.submissionCount > 0) {
    return "Questions and rubric can't be changed after a student has submitted.";
  }
  return 'To change the questions or rubric, unpublish this assignment first.';
}

/** In question and option order, in the shape the editor and the read-only list use. */
export function toBlueprintItems(items: DeliveryAssignmentItem[]) {
  return normalizeBlueprintItems(
    [...items]
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        ...item,
        options: [...item.options].sort((a, b) => a.position - b.position),
      })),
  );
}
