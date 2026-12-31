import { z } from 'zod';
import type { ClientBlueprintItem } from '@/features/assignments/model/blueprint';
import type { AssignmentRubricCategory } from '@/features/assignments/model/types';

/** Questions and rubric are checked by validateBlueprint, which needs the limits from the API. */
export const assignmentTemplateFormSchema = z.object({
  courseId: z.string().min(1, 'Select a course'),
  moduleId: z.string(),
  lessonId: z.string(),
  title: z
    .string()
    .trim()
    .min(1, 'Enter an assignment title')
    .max(200, 'Use at most 200 characters'),
  description: z.string().trim().max(2000, 'Use at most 2000 characters'),
  allowResubmission: z.boolean(),
  items: z.custom<ClientBlueprintItem[]>(),
  rubric: z.custom<AssignmentRubricCategory[] | null>(),
});

export type AssignmentTemplateFormValues = z.infer<typeof assignmentTemplateFormSchema>;
