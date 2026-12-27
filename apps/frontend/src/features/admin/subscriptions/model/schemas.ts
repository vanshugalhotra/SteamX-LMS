import { z } from 'zod';

/** Mirrors MAX_DELIVERIES_PER_SUBSCRIPTION in the backend. */
const MAX_DELIVERIES = 1000;

/** Mirrors DATE_ONLY_PATTERN in the backend. A date input allows years of five or six digits. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MESSAGE = 'Enter a date with a 4-digit year.';

export const subscriptionFormSchema = z
  .object({
    schoolId: z.string().min(1, 'Choose a school.'),
    courseId: z.string().min(1, 'Choose a course.'),
    startDate: z.string().min(1, 'Enter a start date.').regex(DATE_ONLY, YEAR_MESSAGE),
    endDate: z.string().min(1, 'Enter an end date.').regex(DATE_ONLY, YEAR_MESSAGE),
    maxDeliveries: z
      .number({ error: 'Enter a number greater than 0.' })
      .int('Enter a whole number.')
      .min(1, 'Enter a number greater than 0.')
      .max(MAX_DELIVERIES, 'Enter 1000 or less.'),
  })
  .superRefine(({ startDate, endDate }, context) => {
    if (startDate && endDate && endDate < startDate) {
      context.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'End date must be on or after the start date.',
      });
    }
  });

export type SubscriptionFormValues = z.infer<typeof subscriptionFormSchema>;
