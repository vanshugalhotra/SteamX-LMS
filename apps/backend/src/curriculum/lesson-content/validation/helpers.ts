import { MAX_ALT_OR_CAPTION, MAX_ISSUES, MAX_TITLE } from './limits.js';
import type { Issue } from './types.js';

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function recordContent(
  content: unknown,
  path: string,
  issues: Issue[],
): Record<string, unknown> {
  if (isObject(content)) return content;
  addIssue(issues, path, 'INVALID_CONTENT', 'Block content must be an object.');
  return {};
}

export function addIssue(issues: Issue[], path: string, code: string, message: string): void {
  if (issues.length < MAX_ISSUES) issues.push({ path, code, message });
}

/**
 * PostgreSQL jsonb cannot store U+0000; reject it here so the save returns a field path
 * instead of failing at insert.
 * @returns true when the value is allowed.
 */
export function checkNoNulCharacter(value: string, path: string, issues: Issue[]): boolean {
  if (!value.includes('\u0000')) return true;
  addIssue(issues, path, 'INVALID_CHARACTER', 'Text must not contain NUL characters.');
  return false;
}

export function rejectUnknownFields(
  content: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  issues: Issue[],
): void {
  Object.keys(content).forEach((key) => {
    if (!allowed.includes(key)) {
      addIssue(issues, `${path}.${key}`, 'UNKNOWN_FIELD', 'Unknown content field.');
    }
  });
}

export function optionalText(
  value: unknown,
  path: string,
  max: typeof MAX_TITLE | typeof MAX_ALT_OR_CAPTION,
  issues: Issue[],
): string | undefined {
  if (typeof value !== 'string') {
    addIssue(issues, path, 'INVALID_CONTENT', 'Value must be a string.');
    return undefined;
  }
  if (!checkNoNulCharacter(value, path, issues)) return undefined;
  const trimmed = value.trim();
  if (trimmed.length > max) {
    addIssue(issues, path, 'TOO_LONG', `Value must be at most ${max} characters.`);
    return undefined;
  }
  return trimmed || undefined;
}

/**
 * Reads an optional display option that must be one of `allowed`.
 * @returns The value, or undefined when it is absent or invalid (an issue is added when invalid).
 */
export function optionalChoice<T extends string>(
  value: unknown,
  path: string,
  allowed: readonly T[],
  issues: Issue[],
): T | undefined {
  if (value === undefined) return undefined;
  const match = allowed.find((option) => option === value);
  if (match === undefined) {
    addIssue(issues, path, 'INVALID_CONTENT', `Value must be one of: ${allowed.join(', ')}.`);
  }
  return match;
}
