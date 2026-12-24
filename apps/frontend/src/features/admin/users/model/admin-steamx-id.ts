import { z } from 'zod';

export const ADMIN_STEAMX_ID_MAX_LENGTH = 32;
export const ADMIN_STEAMX_ID_HELP =
  '3-32 characters: letters, digits, dots, hyphens or underscores. Starts with a letter or digit.';

/** Admin IDs are typed by hand. Mirrors apps/backend/src/common/validators/steamx-id.ts. */
export const adminSteamxIdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, 'Enter a SteamX ID')
  .regex(/^[A-Z0-9][A-Z0-9._-]{2,31}$/, `Use ${ADMIN_STEAMX_ID_HELP}`);
