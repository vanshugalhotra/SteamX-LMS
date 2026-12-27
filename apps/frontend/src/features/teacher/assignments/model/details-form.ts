import type { AssignmentDefaults } from '@/features/assignments/model/types';
import { fromDateTimeLocal } from '@/lib/due-date';

/** The fields every assignment form has. `dueAt` is the local value of the date field. */
export interface AssignmentDetailsValues {
  title: string;
  description: string;
  dueAt: string;
  allowResubmission: boolean;
}

/** `dueAtRequired` holds the message for an assignment that can't be without a due date. */
export function validateDetails(
  { title, description, dueAt }: AssignmentDetailsValues,
  { limits }: AssignmentDefaults,
  dueAtRequired: string | null,
) {
  const errors: Record<string, string> = {};
  if (!title.trim()) errors.title = 'Enter a title';
  else if (title.trim().length > limits.titleMaxLength) {
    errors.title = `Use at most ${String(limits.titleMaxLength)} characters`;
  }
  if (description.length > limits.descriptionMaxLength) {
    errors.description = `Use at most ${String(limits.descriptionMaxLength)} characters`;
  }
  if (!dueAt && dueAtRequired) errors.dueAt = dueAtRequired;
  return errors;
}

export function toDetailsPayload({ title, description, dueAt }: AssignmentDetailsValues) {
  return {
    title: title.trim(),
    description: description.trim() || null,
    dueAt: fromDateTimeLocal(dueAt),
  };
}
