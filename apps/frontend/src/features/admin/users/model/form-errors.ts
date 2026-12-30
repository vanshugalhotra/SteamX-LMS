import { API_ERROR_CODE, getErrorMessage, getFieldErrors, hasErrorCode } from '@/lib/api-errors';

/** Codes that belong to one field but come without field details. */
const CODE_FIELDS = [
  [API_ERROR_CODE.SCHOOL_REQUIRED, 'schoolId'],
  [API_ERROR_CODE.SCHOOL_INACTIVE, 'schoolId'],
  [API_ERROR_CODE.STEAMX_ID_TAKEN, 'steamxId'],
  [API_ERROR_CODE.EMAIL_TAKEN, 'email'],
] as const;

/** The form fields a failed save is about. Empty when the error belongs above the form. */
export function getUserFieldErrors<F extends string>(
  error: unknown,
  fields: F[],
): { field: F; message: string }[] {
  const isField = (name: string): name is F => (fields as string[]).includes(name);

  for (const [code, field] of CODE_FIELDS) {
    if (hasErrorCode(error, code) && isField(field)) {
      return [{ field, message: getErrorMessage(error) }];
    }
  }
  return Object.entries(getFieldErrors(error)).flatMap(([field, message]) =>
    isField(field) ? [{ field, message }] : [],
  );
}
