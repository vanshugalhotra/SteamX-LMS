import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { getErrorMessage, getFieldErrors, hasErrorCode, type API_ERROR_CODE } from './api-errors';

type ErrorCode = keyof typeof API_ERROR_CODE;

/**
 * Shows a refused save on the form fields it is about. False when it is about none of them, so the
 * error belongs above the form. `codeFields` is for codes that come without field details.
 */
export function setServerErrors<V extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<V>,
  fields: readonly Path<V>[],
  codeFields: Partial<Record<ErrorCode, string>> = {},
): boolean {
  const messages = getFieldErrors(error);
  for (const [code, field] of Object.entries(codeFields)) {
    if (hasErrorCode(error, code as ErrorCode)) messages[field] = getErrorMessage(error);
  }
  const refused = fields.filter((field) => Object.hasOwn(messages, field));
  for (const field of refused) setError(field, { message: messages[field] });
  return refused.length > 0;
}
