import { describe, expect, it } from 'vitest';
import { generatePassword, meetsPasswordRules, PASSWORD_RULES } from './password-policy';

describe('password policy', () => {
  it.each([
    ['Valid-pass1', true],
    ['Sh0rt!', false],
    ['valid-pass1', false],
    ['VALID-PASS1', false],
    ['Valid-passX', false],
    ['Validpass12', false],
    ['Valid pass1', false],
    [' Valid-pass1', false],
  ])('checks %s', (password, expected) => {
    expect(meetsPasswordRules(password)).toBe(expected);
  });

  it('marks every rule as not met for an empty password', () => {
    expect(PASSWORD_RULES.filter((rule) => rule.test(''))).toEqual([]);
  });

  it('always generates a 12-character password that meets every rule', () => {
    const generated = Array.from({ length: 200 }, generatePassword);
    for (const password of generated) {
      expect(password).toHaveLength(12);
      expect(meetsPasswordRules(password)).toBe(true);
      expect(password).not.toMatch(/[0O1lI]/);
    }
    expect(new Set(generated).size).toBe(generated.length);
  });
});
