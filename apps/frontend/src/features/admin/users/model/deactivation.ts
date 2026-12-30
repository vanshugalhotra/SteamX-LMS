const DEACTIVATE_USER =
  'They will not be able to sign in until you activate the account again. Nothing is deleted.';

/** Text of the "Deactivate?" dialog on the lists and the edit pages. */
export const DEACTIVATE_DESCRIPTION = {
  teacher: `${DEACTIVATE_USER} They stay on their deliveries. Add another teacher so lessons can be released and work graded.`,
  student: DEACTIVATE_USER,
  admin: DEACTIVATE_USER,
} as const;
