import { plural } from '@/lib/plural';
import type { AssignmentTemplateSummary } from '@/features/assignments/model/types';

/** "Module 1 › Lesson 2", "Module 1" or "Whole course". */
export function attachedToLabel({
  moduleTitle,
  lessonTitle,
}: Pick<AssignmentTemplateSummary, 'moduleTitle' | 'lessonTitle'>) {
  return [moduleTitle, lessonTitle].filter(Boolean).join(' › ') || 'Whole course';
}

export function usedInLabel({ deliveryCount = 0 }: AssignmentTemplateSummary) {
  return deliveryCount > 0 ? `Used in ${plural(deliveryCount, 'delivery', 'deliveries')}` : null;
}
