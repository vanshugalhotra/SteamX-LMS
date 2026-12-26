import { z } from 'zod';

const itemBase = { clientId: z.string(), prompt: z.string() };

// Mirrors ClientBlueprintItem, so form values can go to the blueprint editor as they are.
const blueprintItemSchema = z.discriminatedUnion('type', [
  z.object({
    ...itemBase,
    type: z.literal('SINGLE_CHOICE'),
    options: z.array(z.object({ text: z.string(), isCorrect: z.boolean() })),
  }),
  z.object({
    ...itemBase,
    type: z.literal('TEXT'),
    config: z.object({ maxLength: z.number() }).optional(),
  }),
  z.object({
    ...itemBase,
    type: z.literal('FILE_UPLOAD'),
    config: z.object({
      maxFiles: z.number(),
      maxSizeMb: z.number(),
      allowedTypes: z.array(z.enum(['PDF', 'IMAGE', 'PRESENTATION'])),
    }),
  }),
]);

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
      items: z.array(blueprintItemSchema),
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
