import { z } from 'zod';

/** Applies to the class and to the section; mirrors the backend DTOs. */
export const CLASS_SECTION_NAME_MAX_LENGTH = 50;
const TOO_LONG = `Use at most ${String(CLASS_SECTION_NAME_MAX_LENGTH)} characters`;

const className = z
  .string()
  .trim()
  .min(1, 'Enter the class')
  .max(CLASS_SECTION_NAME_MAX_LENGTH, TOO_LONG);

export const createClassSectionSchema = z.object({
  schoolId: z.string().min(1, 'Choose a school'),
  className,
  // Optional on create: the backend uses "All" when it is not sent.
  sectionName: z.string().trim().max(CLASS_SECTION_NAME_MAX_LENGTH, TOO_LONG),
  schoolName: z.string(),
});

// The backend rejects an empty section name on update, so it is required on edit.
export const editClassSectionSchema = z.object({
  schoolId: z.string(),
  className,
  sectionName: z
    .string()
    .trim()
    .min(1, 'Enter the section')
    .max(CLASS_SECTION_NAME_MAX_LENGTH, TOO_LONG),
  schoolName: z.string(),
});

export type ClassSectionFormValues = z.infer<typeof createClassSectionSchema>;
