import { z } from 'zod';
import { newPasswordSchema } from '@/lib/password-policy';
import { adminSteamxIdSchema } from '../../users/model/admin-steamx-id';

/** Longest value per field; mirrors the backend CreateAdminDto. */
export const ADMIN_LIMITS = { name: 120, email: 254 } as const;

const atMost = (max: number) => `Use at most ${String(max)} characters`;

const base = {
  name: z
    .string()
    .trim()
    .min(1, 'Enter the admin’s name')
    .max(ADMIN_LIMITS.name, atMost(ADMIN_LIMITS.name)),
  email: z
    .string()
    .trim()
    .max(ADMIN_LIMITS.email, atMost(ADMIN_LIMITS.email))
    .refine((v) => v === '' || z.email().safeParse(v).success, { message: 'Enter a valid email' }),
  status: z.enum(['ACTIVE', 'INACTIVE']),
};

export const createAdminSchema = z.object({
  ...base,
  steamxId: adminSteamxIdSchema,
  // The backend also checks the blocklist and SteamX ID; those come back from its response.
  password: newPasswordSchema,
});

// On edit the SteamX ID is read-only (it has its own rename dialog) and never sent.
export const editAdminSchema = z.object({ ...base, steamxId: z.string(), password: z.string() });

export type AdminFormValues = z.infer<typeof createAdminSchema>;
