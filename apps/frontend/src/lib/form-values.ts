/** For optional text fields: the API rejects an empty string, and null clears the field. */
export const toNull = (value: string) => (value === '' ? null : value);

/** Error for a text field that is too long. */
export const atMost = (max: number) => `Use at most ${String(max)} characters`;
