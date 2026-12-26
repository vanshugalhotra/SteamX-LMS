import { plural } from '@/lib/plural';
import type { AssignmentItemType, AssignmentTemplateSummary } from './types';

const ITEM_TYPE_LABELS: Record<AssignmentItemType, string> = {
  SINGLE_CHOICE: 'Single choice',
  TEXT: 'Text',
  FILE_UPLOAD: 'File upload',
};

/** "Module 1 › Lesson 2", "Module 1" or "Whole course". */
export function attachedToLabel({
  moduleTitle,
  lessonTitle,
}: Pick<AssignmentTemplateSummary, 'moduleTitle' | 'lessonTitle'>) {
  return [moduleTitle, lessonTitle].filter(Boolean).join(' › ') || 'Whole course';
}

/** "4 questions · Single choice · Rubric". */
export function contentsLabel(template: AssignmentTemplateSummary) {
  if (template.itemCount === 0) return 'No questions yet';
  return [
    plural(template.itemCount, 'question'),
    ...template.itemTypes.map((type) => ITEM_TYPE_LABELS[type]),
    ...(template.hasRubric ? ['Rubric'] : []),
  ].join(' · ');
}

export function usedInLabel({ deliveryCount = 0 }: AssignmentTemplateSummary) {
  return deliveryCount > 0 ? `Used in ${plural(deliveryCount, 'delivery', 'deliveries')}` : null;
}
