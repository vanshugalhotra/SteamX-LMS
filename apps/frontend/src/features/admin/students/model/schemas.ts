import { z } from 'zod';
import { newPasswordSchema } from '@/lib/password-policy';

/** Longest value per field; mirrors the backend CreateStudentDto. */
export const STUDENT_LIMITS = { name: 120, guardianName: 120 } as const;

const atMost = (max: number) => `Use at most ${String(max)} characters`;

const base = {
  name: z
    .string()
    .trim()
    .min(1, 'Enter the student’s name')
    .max(STUDENT_LIMITS.name, atMost(STUDENT_LIMITS.name)),
  guardianName: z
    .string()
    .trim()
    .max(STUDENT_LIMITS.guardianName, atMost(STUDENT_LIMITS.guardianName)),
  classSectionId: z.string().min(1, 'Choose a class section'),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  // Read-only on edit, never sent.
  steamxId: z.string(),
  schoolName: z.string(),
};

export const createStudentSchema = z.object({
  ...base,
  schoolId: z.string().min(1, 'Choose a school'),
  // The backend also checks the blocklist and SteamX ID; those come back from its response.
  password: newPasswordSchema,
});

export const editStudentSchema = z.object({ ...base, schoolId: z.string(), password: z.string() });

export type StudentFormValues = z.infer<typeof createStudentSchema>;
