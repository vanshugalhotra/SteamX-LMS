import { z } from 'zod';

export const DELIVERY_LABEL_MAX_LENGTH = 100;

export const deliveryFormSchema = z.object({
  schoolId: z.string().min(1, 'Choose a school.'),
  courseId: z.string().min(1, 'Choose a course.'),
  academicYear: z.string().min(1, 'Choose an academic year.'),
  label: z
    .string()
    .trim()
    .min(1, 'Enter a delivery name.')
    .max(DELIVERY_LABEL_MAX_LENGTH, 'Use at most 100 characters.'),
});

export type DeliveryFormValues = z.infer<typeof deliveryFormSchema>;
