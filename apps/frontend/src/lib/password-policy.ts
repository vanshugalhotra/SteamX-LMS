/**
 * Password rules for the live checklist and the generator. Mirrors the backend rules in
 * apps/backend/src/common/validators/password-policy.ts. The backend is the authority and also
 * checks the blocklist and the SteamX ID, which the form cannot.
 */
import { z } from 'zod';

const MIN_PASSWORD_CHARACTERS = 8;
const MAX_PASSWORD_CHARACTERS = 100;
const GENERATED_PASSWORD_LENGTH = 12;

export interface PasswordRule {
  id: string;
  label: string;
  test: (password: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  {
    id: 'length',
    label: `${String(MIN_PASSWORD_CHARACTERS)}-${String(MAX_PASSWORD_CHARACTERS)} characters`,
    test: (password) => {
      const count = Array.from(password).length;
      return count >= MIN_PASSWORD_CHARACTERS && count <= MAX_PASSWORD_CHARACTERS;
    },
  },
  { id: 'lowercase', label: 'A lowercase letter', test: (password) => /[a-z]/.test(password) },
  { id: 'uppercase', label: 'An uppercase letter', test: (password) => /[A-Z]/.test(password) },
  { id: 'number', label: 'A number', test: (password) => /[0-9]/.test(password) },
  {
    id: 'special',
    label: 'A special character (e.g. ! @ # -)',
    test: (password) => /[^A-Za-z0-9\s]/.test(password),
  },
  {
    id: 'whitespace',
    label: 'No space at the start or end',
    test: (password) => password.length > 0 && password === password.trim(),
  },
];

export function meetsPasswordRules(password: string): boolean {
  return PASSWORD_RULES.every((rule) => rule.test(password));
}

/** For a password being set. The checklist shows which rule is missing. */
export const newPasswordSchema = z
  .string()
  .min(1, 'Enter a password')
  .refine(meetsPasswordRules, 'Password does not meet every rule below');

// No look-alike characters (0/O, 1/l/I) so a printed password is easy to type.
const LOWERCASE = 'abcdefghijkmnpqrstuvwxyz';
const UPPERCASE = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SPECIALS = '!@#$%&*-?';
const ALL = LOWERCASE + UPPERCASE + DIGITS + SPECIALS;

/** Uniform random index below `max`, using rejection sampling to avoid modulo bias. */
function randomIndex(max: number): number {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    const value = buffer[0];
    if (value < limit) return value % max;
  }
}

function pick(chars: string): string {
  return chars.charAt(randomIndex(chars.length));
}

/** Random password that always meets the policy: one of each class, then random, then shuffled. */
export function generatePassword(): string {
  const chars = [pick(LOWERCASE), pick(UPPERCASE), pick(DIGITS), pick(SPECIALS)];
  while (chars.length < GENERATED_PASSWORD_LENGTH) chars.push(pick(ALL));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j] ?? '', chars[i] ?? ''];
  }
  return chars.join('');
}
