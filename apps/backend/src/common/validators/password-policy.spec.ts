import { describe, expect, it } from 'vitest';
import {
  assertPasswordPolicy,
  getPasswordPolicyViolations,
  PASSWORD_POLICY_VIOLATION,
  PasswordPolicyError,
} from './password-policy.js';

const VALID = 'Valid-pass1';

describe('getPasswordPolicyViolations', () => {
  it.each(['', 'Sh0rt!'])('rejects passwords below the minimum length: %s', (password) => {
    expect(getPasswordPolicyViolations(password, '')).toContain(PASSWORD_POLICY_VIOLATION.LENGTH);
  });

  it('rejects passwords longer than the maximum', () => {
    expect(getPasswordPolicyViolations(`Aa1!${'a'.repeat(97)}`, '')).toContain(
      PASSWORD_POLICY_VIOLATION.LENGTH,
    );
  });

  it.each([` ${VALID}`, `${VALID} `])(
    'rejects passwords with leading or trailing whitespace: %s',
    (password) => {
      expect(getPasswordPolicyViolations(password, '')).toContain(
        PASSWORD_POLICY_VIOLATION.WHITESPACE,
      );
    },
  );

  it.each([
    ['VALID-PASS1', PASSWORD_POLICY_VIOLATION.LOWERCASE],
    ['valid-pass1', PASSWORD_POLICY_VIOLATION.UPPERCASE],
    ['Valid-passX', PASSWORD_POLICY_VIOLATION.NUMBER],
    ['Validpass12', PASSWORD_POLICY_VIOLATION.SPECIAL],
  ])('requires each character class: %s', (password, violation) => {
    expect(getPasswordPolicyViolations(password, '')).toEqual([violation]);
  });

  it('does not count a space as a special character', () => {
    expect(getPasswordPolicyViolations('Valid pass1', '')).toEqual([
      PASSWORD_POLICY_VIOLATION.SPECIAL,
    ]);
  });

  it('rejects blocklisted passwords case-insensitively', () => {
    expect(getPasswordPolicyViolations('PASSWORD123', '')).toContain(
      PASSWORD_POLICY_VIOLATION.COMMON,
    );
  });

  it.each(['Password@123', 'Welcome-123', '!Admin123', 'Qwerty123.'])(
    'rejects a blocklisted password that only adds special characters: %s',
    (password) => {
      expect(getPasswordPolicyViolations(password, '')).toEqual([PASSWORD_POLICY_VIOLATION.COMMON]);
    },
  );

  it('rejects passwords containing the SteamX ID (case-insensitive)', () => {
    expect(getPasswordPolicyViolations('ABcd-9876', 'abcd')).toContain(
      PASSWORD_POLICY_VIOLATION.CONTAINS_STEAMX_ID,
    );
  });

  it.each([VALID, 'R4nd0m words are fine!', 'k7pm-X4qr-9tzw'])(
    'accepts a valid password: %s',
    (password) => {
      expect(getPasswordPolicyViolations(password, 'STEAMX-123')).toHaveLength(0);
    },
  );
});

describe('assertPasswordPolicy', () => {
  it('throws PasswordPolicyError with violations and readable messages', () => {
    let caught: unknown;
    try {
      assertPasswordPolicy('short', '');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(PasswordPolicyError);
    const error = caught as PasswordPolicyError;
    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toMatchObject({
      code: 'PASSWORD_POLICY',
      details: error.violations,
    });
    expect(error.messages).toHaveLength(error.violations.length);
  });

  it('does not throw for a valid password', () => {
    expect(() => assertPasswordPolicy(VALID, 'USER123')).not.toThrow();
  });
});
