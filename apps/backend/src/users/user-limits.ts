/**
 * Input length limits shared by the user create and update DTOs.
 * No DB constraint enforces them, so create and update must read the same values.
 */
export const USER_NAME_MAX_LENGTH = 120;
export const USER_EMAIL_MAX_LENGTH = 254;
// Teacher primaryAssignment and student guardianName.
export const USER_PROFILE_TEXT_MAX_LENGTH = 120;
