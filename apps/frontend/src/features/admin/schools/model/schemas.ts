import { z } from 'zod';

/** Longest value per field; mirrors the backend CreateSchoolDto. */
export const SCHOOL_LIMITS = {
  name: 120,
  code: 12,
  city: 100,
  state: 100,
  postalCode: 20,
  country: 100,
  streetAddress: 255,
  contactName: 120,
  contactPhone: 32,
  contactEmail: 254,
} as const;

const required = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}`)
    .max(max, `Use at most ${String(max)} characters`);

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${String(max)} characters`);

const shared = {
  name: required('school name', SCHOOL_LIMITS.name),
  city: required('city', SCHOOL_LIMITS.city),
  state: required('state', SCHOOL_LIMITS.state),
  postalCode: required('postal code', SCHOOL_LIMITS.postalCode),
  country: required('country', SCHOOL_LIMITS.country),
  streetAddress: optional(SCHOOL_LIMITS.streetAddress),
  contactName: optional(SCHOOL_LIMITS.contactName),
  contactPhone: optional(SCHOOL_LIMITS.contactPhone),
  contactEmail: optional(SCHOOL_LIMITS.contactEmail).refine(
    (v) => v === '' || z.email().safeParse(v).success,
    {
      message: 'Enter a valid email',
    },
  ),
};

const statusSchema = z.enum(['ACTIVE', 'INACTIVE']);

export const createSchoolSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9][A-Z0-9_-]{1,11}$/,
      'Use 2 to 12 letters, numbers, "-" or "_", starting with a letter or number',
    ),
  ...shared,
  status: statusSchema,
});

// The code is read-only on edit, so it is not validated.
export const editSchoolSchema = z.object({
  code: z.string(),
  ...shared,
  status: statusSchema,
});

export type SchoolFormValues = z.infer<typeof createSchoolSchema>;
