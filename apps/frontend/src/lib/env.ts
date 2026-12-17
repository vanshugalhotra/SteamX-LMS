import { z } from 'zod';

const envSchema = z.object({
  VITE_API_URL: z.url(),
  VITE_MARKETING_URL: z.union([z.url(), z.literal('')]).optional(),
});

export const env = envSchema.parse(import.meta.env);
