import { z } from 'zod';

export const assignmentTemplateFormSchema = z
  .object({
    courseId: z.string().min(1, 'Select a course'),
    moduleId: z.string(),
    lessonId: z.string(),
    title: z
      .string()
      .trim()
      .min(1, 'Enter a template title')
      .max(200, 'Use at most 200 characters'),
    description: z.string().trim().max(2000, 'Use at most 2000 characters'),
  })
  .refine((values) => !(values.moduleId && values.lessonId), {
    path: ['lessonId'],
    message: 'Choose a module or a lesson, not both',
  });

export type AssignmentTemplateFormValues = z.infer<typeof assignmentTemplateFormSchema>;
