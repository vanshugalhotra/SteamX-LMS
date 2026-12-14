import { API_ERROR } from './api-errors.js';

describe('API_ERROR frontend contract', () => {
  it('keeps frontend-dependent code strings stable', () => {
    const codes = [
      'PASSWORD_CHANGE_REQUIRED',
      'SCHOOL_REQUIRED',
      'SCHOOL_INACTIVE',
      'CANNOT_RESET_OWN_PASSWORD',
      'STEAMX_ID_NOT_RENAMABLE',
      'STEAMX_ID_TAKEN',
      'INVALID_STEAMX_ID',
      'USER_NOT_MANAGEABLE',
      'RESOURCE_IN_USE',
      'CLASS_SECTION_EXISTS',
      'SCHOOL_CODE_EXISTS',
      'SUBSCRIPTION_OVERLAP',
      'DELIVERY_CAP_BELOW_ACTIVE',
      'VERSION_CONFLICT',
      'PASSWORD_POLICY',
      'VALIDATION_ERROR',
    ] as const;

    for (const code of codes) {
      expect(API_ERROR[code].code).toBe(code);
    }
  });
});
