/**
 * Shared password policy for every account, whoever creates it: API, setup CLI or recovery.
 * The frontend checklist mirrors these rules in apps/frontend/src/lib/password-policy.ts.
 */
import { BadRequestException } from '@nestjs/common';
import { API_ERROR } from '../errors/api-errors.js';

export const MIN_PASSWORD_CHARACTERS = 8;
export const MAX_PASSWORD_CHARACTERS = 100;
// Compared as lowercase letters and digits only. Add entries in that form.
const WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'qwerty123',
  'qwertyuiop',
  'letmein123',
  'admin123',
  'welcome123',
  'iloveyou',
  '12345678',
  '123456789',
  '123123123',
]);

export const PASSWORD_POLICY_VIOLATION = {
  LENGTH: 'PASSWORD_LENGTH',
  WHITESPACE: 'PASSWORD_WHITESPACE',
  LOWERCASE: 'PASSWORD_LOWERCASE',
  UPPERCASE: 'PASSWORD_UPPERCASE',
  NUMBER: 'PASSWORD_NUMBER',
  SPECIAL: 'PASSWORD_SPECIAL',
  COMMON: 'PASSWORD_COMMON',
  CONTAINS_STEAMX_ID: 'PASSWORD_CONTAINS_STEAMX_ID',
} as const;

export type PasswordPolicyViolation =
  (typeof PASSWORD_POLICY_VIOLATION)[keyof typeof PASSWORD_POLICY_VIOLATION];

const PASSWORD_POLICY_MESSAGES: Record<PasswordPolicyViolation, string> = {
  [PASSWORD_POLICY_VIOLATION.LENGTH]: `Password must be between ${MIN_PASSWORD_CHARACTERS} and ${MAX_PASSWORD_CHARACTERS} characters.`,
  [PASSWORD_POLICY_VIOLATION.WHITESPACE]: 'Password must not start or end with whitespace.',
  [PASSWORD_POLICY_VIOLATION.LOWERCASE]: 'Password must contain a lowercase letter.',
  [PASSWORD_POLICY_VIOLATION.UPPERCASE]: 'Password must contain an uppercase letter.',
  [PASSWORD_POLICY_VIOLATION.NUMBER]: 'Password must contain a number.',
  [PASSWORD_POLICY_VIOLATION.SPECIAL]: 'Password must contain a special character.',
  [PASSWORD_POLICY_VIOLATION.COMMON]: 'Password is too common.',
  [PASSWORD_POLICY_VIOLATION.CONTAINS_STEAMX_ID]: 'Password must not contain your SteamX ID.',
};

// ASCII classes keep the rules predictable and identical to the frontend checklist.
// Anything that is not an ASCII letter, digit or whitespace counts as special.
const LOWERCASE_PATTERN = /[a-z]/;
const UPPERCASE_PATTERN = /[A-Z]/;
const NUMBER_PATTERN = /[0-9]/;
const SPECIAL_PATTERN = /[^A-Za-z0-9\s]/;
const NON_ALPHANUMERIC_PATTERN = /[^a-z0-9]/g;

/** Thrown with machine-readable violations; maps to 400 PASSWORD_POLICY through the global filter. */
export class PasswordPolicyError extends BadRequestException {
  constructor(readonly violations: PasswordPolicyViolation[]) {
    super({ ...API_ERROR.PASSWORD_POLICY, details: violations });
    this.name = PasswordPolicyError.name;
  }

  /** Human-readable form for CLI output. */
  get messages(): string[] {
    return this.violations.map((violation) => PASSWORD_POLICY_MESSAGES[violation]);
  }
}

/** Returns machine-readable violations so API and CLI callers can format them differently. */
export function getPasswordPolicyViolations(
  password: string,
  steamxId: string,
): PasswordPolicyViolation[] {
  const violations: PasswordPolicyViolation[] = [];
  const characterCount = Array.from(password).length;

  if (characterCount < MIN_PASSWORD_CHARACTERS || characterCount > MAX_PASSWORD_CHARACTERS) {
    violations.push(PASSWORD_POLICY_VIOLATION.LENGTH);
  }
  if (password !== password.trim()) {
    violations.push(PASSWORD_POLICY_VIOLATION.WHITESPACE);
  }
  if (!LOWERCASE_PATTERN.test(password)) {
    violations.push(PASSWORD_POLICY_VIOLATION.LOWERCASE);
  }
  if (!UPPERCASE_PATTERN.test(password)) {
    violations.push(PASSWORD_POLICY_VIOLATION.UPPERCASE);
  }
  if (!NUMBER_PATTERN.test(password)) {
    violations.push(PASSWORD_POLICY_VIOLATION.NUMBER);
  }
  if (!SPECIAL_PATTERN.test(password)) {
    violations.push(PASSWORD_POLICY_VIOLATION.SPECIAL);
  }
  // A special character is required, so "Password@123" must still match "password123".
  if (WEAK_PASSWORDS.has(password.toLowerCase().replace(NON_ALPHANUMERIC_PATTERN, ''))) {
    violations.push(PASSWORD_POLICY_VIOLATION.COMMON);
  }

  const normalizedSteamxId = steamxId.trim().toLowerCase();
  if (normalizedSteamxId.length > 0 && password.toLowerCase().includes(normalizedSteamxId)) {
    violations.push(PASSWORD_POLICY_VIOLATION.CONTAINS_STEAMX_ID);
  }

  return violations;
}

/**
 * Throws when the password breaks the policy.
 * @throws PasswordPolicyError listing every violated rule.
 */
export function assertPasswordPolicy(password: string, steamxId: string): void {
  const violations = getPasswordPolicyViolations(password, steamxId);
  if (violations.length > 0) {
    throw new PasswordPolicyError(violations);
  }
}
