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
    blueprint: z.object({
      items: z.array(
        z.object({
          clientId: z.string(),
          type: z.enum(['SINGLE_CHOICE', 'TEXT', 'FILE_UPLOAD']),
          prompt: z.string(),
          options: z.array(z.object({ text: z.string(), isCorrect: z.boolean() })).optional(),
          config: z
            .object({
              maxLength: z.number().optional(),
              maxFiles: z.number().optional(),
              maxSizeMb: z.number().optional(),
              allowedTypes: z.array(z.enum(['PDF', 'IMAGE', 'PRESENTATION'])).optional(),
            })
            .optional(),
        }),
      ),
      rubric: z
        .array(z.object({ name: z.string(), description: z.string().nullable() }))
        .length(4)
        .nullable()
        .optional(),
    }),
  })
  .refine((values) => !(values.moduleId && values.lessonId), {
    path: ['lessonId'],
    message: 'Choose a module or a lesson, not both',
  });

export type AssignmentTemplateFormValues = z.infer<typeof assignmentTemplateFormSchema>;
