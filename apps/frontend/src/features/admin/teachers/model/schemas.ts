import { z } from 'zod';
import { newPasswordSchema } from '@/lib/password-policy';

/** Longest value per field; mirrors the backend CreateTeacherDto. */
export const TEACHER_LIMITS = { name: 120, email: 254, primaryAssignment: 120 } as const;

const atMost = (max: number) => `Use at most ${String(max)} characters`;

const base = {
  name: z
    .string()
    .trim()
    .min(1, 'Enter the teacher’s name')
    .max(TEACHER_LIMITS.name, atMost(TEACHER_LIMITS.name)),
  email: z
    .string()
    .trim()
    .max(TEACHER_LIMITS.email, atMost(TEACHER_LIMITS.email))
    .refine((v) => v === '' || z.email().safeParse(v).success, { message: 'Enter a valid email' }),
  primaryAssignment: z
    .string()
    .trim()
    .max(TEACHER_LIMITS.primaryAssignment, atMost(TEACHER_LIMITS.primaryAssignment)),
  status: z.enum(['ACTIVE', 'INACTIVE']),
  // Read-only on edit, never sent.
  steamxId: z.string(),
  schoolName: z.string(),
};

export const createTeacherSchema = z.object({
  ...base,
  schoolId: z.string().min(1, 'Choose a school'),
  // The backend also checks the blocklist and SteamX ID; those come back from its response.
  password: newPasswordSchema,
});

export const editTeacherSchema = z.object({ ...base, schoolId: z.string(), password: z.string() });

export type TeacherFormValues = z.infer<typeof createTeacherSchema>;
