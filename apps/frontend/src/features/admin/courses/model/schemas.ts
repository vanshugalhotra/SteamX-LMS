import { z } from 'zod';
import { COURSE_THUMBNAIL_KEYS } from '@/components/course/course-thumbnails';

/** Longest value per field; mirrors the backend course DTOs. */
export const COURSE_LIMITS = { title: 200, description: 2000 } as const;

const atMost = (max: number) => `Use at most ${String(max)} characters`;

export const courseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Enter a course title')
    .max(COURSE_LIMITS.title, atMost(COURSE_LIMITS.title)),
  description: z.string().trim().max(COURSE_LIMITS.description, atMost(COURSE_LIMITS.description)),
  /** Missing on a new course until the admin picks one; the form then sends its suggestion. */
  thumbnailKey: z.enum(COURSE_THUMBNAIL_KEYS).optional(),
});

export type CourseFormValues = z.infer<typeof courseSchema>;
