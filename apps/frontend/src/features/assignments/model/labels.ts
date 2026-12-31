import { plural } from '@/lib/plural';
import type {
  AssignmentBlueprintItem,
  AssignmentItemType,
  AssignmentTemplateSummary,
} from './types';

export const ITEM_TYPE_LABELS: Record<AssignmentItemType, string> = {
  SINGLE_CHOICE: 'Single choice',
  TEXT: 'Text',
  FILE_UPLOAD: 'File upload',
};

/** "4 questions · Single choice · Rubric". */
export function contentsLabel(
  template: Pick<AssignmentTemplateSummary, 'itemCount' | 'itemTypes' | 'hasRubric'>,
) {
  if (template.itemCount === 0) return 'No questions yet';
  return [
    plural(template.itemCount, 'question'),
    ...template.itemTypes.map((type) => ITEM_TYPE_LABELS[type]),
    ...(template.hasRubric ? ['Rubric'] : []),
  ].join(' · ');
}

/** "Module 1 › Lesson 2", "Module 1" or "Whole course". */
export function attachedToLabel({
  moduleTitle,
  lessonTitle,
}: Pick<AssignmentTemplateSummary, 'moduleTitle' | 'lessonTitle'>) {
  return [moduleTitle, lessonTitle].filter(Boolean).join(' › ') || 'Whole course';
}

type FileRules = Extract<AssignmentBlueprintItem, { type: 'FILE_UPLOAD' }>['config'];

/** "PDF, image or PowerPoint, up to 2 files, 10 MiB each". */
export function fileRulesLabel({ allowedTypes, maxFiles, maxSizeMb }: FileRules) {
  const types = [
    ...(allowedTypes.includes('PDF') ? ['PDF'] : []),
    ...(allowedTypes.includes('IMAGE') ? ['image'] : []),
    ...(allowedTypes.includes('PPTX') ? ['PowerPoint'] : []),
  ]
    .join(', ')
    .replace(/, ([^,]+)$/, ' or $1');
  return `${types || 'No file type chosen'}, up to ${plural(maxFiles || 0, 'file')}, ${String(maxSizeMb || 0)} MiB each`;
}
