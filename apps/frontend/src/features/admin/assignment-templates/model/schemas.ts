import { z } from 'zod';
import type { ClientBlueprintItem } from '@/features/assignments/model/blueprint';
import type { AssignmentRubricCategory } from '@/features/assignments/model/types';

/** Same as the backend, which also sends them with the assignment defaults. The form opens before those. */
export const TEMPLATE_TEXT_LIMITS = { title: 200, description: 2000 } as const;

/** Questions and rubric are checked by validateBlueprint, which needs the limits from the API. */
export const assignmentTemplateFormSchema = z.object({
  courseId: z.string().min(1, 'Select a course'),
  moduleId: z.string(),
  lessonId: z.string(),
  title: z
    .string()
    .trim()
    .min(1, 'Enter an assignment title')
    .max(
      TEMPLATE_TEXT_LIMITS.title,
      `Use at most ${String(TEMPLATE_TEXT_LIMITS.title)} characters`,
    ),
  description: z
    .string()
    .trim()
    .max(
      TEMPLATE_TEXT_LIMITS.description,
      `Use at most ${String(TEMPLATE_TEXT_LIMITS.description)} characters`,
    ),
  allowResubmission: z.boolean(),
  items: z.custom<ClientBlueprintItem[]>(),
  rubric: z.custom<AssignmentRubricCategory[] | null>(),
});

export type AssignmentTemplateFormValues = z.infer<typeof assignmentTemplateFormSchema>;
