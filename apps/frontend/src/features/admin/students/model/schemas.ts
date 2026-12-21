import { z } from 'zod';
import { newPasswordSchema } from '@/lib/password-policy';

// Limits mirror the backend DTOs (CreateStudentDto).
const base = {
  name: z.string().trim().min(1, 'Enter the student’s name').max(120, 'Use at most 120 characters'),
  guardianName: z.string().trim().max(120, 'Use at most 120 characters'),
  classSectionId: z.string(),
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
