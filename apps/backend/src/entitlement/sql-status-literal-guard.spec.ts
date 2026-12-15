/**
 * Fails when code outside src/entitlement writes a quoted status value (`'ACTIVE'`, `'GRADED'`, ...) as a raw SQL
 * predicate: compared to a status column, in a status IN list, or cast (`'X'::*`). Such a string keeps running after an
 * enum value is renamed; use a status-rules.ts fragment for a shared rule, or `${Enum.X}::type` for a one-off.
 * The values come from the generated enums. Response labels (`THEN 'OVERDUE'`, `reason = 'INACTIVE'`), TS `===`
 * checks and Prisma filters are not SQL predicates on a status column and are not flagged.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AssetFileStatus,
  AssignmentStatus,
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  SchoolStatus,
  SubmissionStatus,
  UserStatus,
} from '../generated/prisma/client.js';

const ENTITLEMENT_DIR = dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = join(ENTITLEMENT_DIR, '..', '..');
const SCANNED_ROOTS = ['src', 'scripts'].filter((root) => existsSync(join(BACKEND_DIR, root)));
const SKIPPED_DIRS = [join('src', 'entitlement'), join('src', 'generated')];

/** Deliberate exceptions: file (relative to apps/backend, forward slashes), the matched text, and why. */
const ALLOWLIST: { file: string; match: string; reason: string }[] = [];

const STATUS_VALUES = [
  ...new Set(
    [
      AssetFileStatus,
      AssignmentStatus,
      ContentStatus,
      DeliveryStatus,
      EnrollmentStatus,
      SchoolStatus,
      SubmissionStatus,
      UserStatus,
    ].flatMap((statusEnum) => Object.values(statusEnum)),
  ),
];
const VALUE = `'(?:${STATUS_VALUES.join('|')})'`;
const STATUS_COLUMN = String.raw`(?:\bstatus\b|"status")`;
const COMPARE = String.raw`(?:=|<>|!=)`;

const RULES: { name: string; pattern: RegExp }[] = [
  // `=` must be followed by the quote, so TS `===`/`!==` never match.
  {
    name: 'status compared to a literal',
    pattern: new RegExp(`${STATUS_COLUMN}\\s*${COMPARE}\\s*${VALUE}`, 'g'),
  },
  {
    name: 'literal compared to status',
    pattern: new RegExp(`${VALUE}\\s*${COMPARE}\\s*[\\w."]*${STATUS_COLUMN}`, 'g'),
  },
  {
    name: 'status IN list with a literal',
    pattern: new RegExp(`${STATUS_COLUMN}\\s+(?:NOT\\s+)?IN\\s*\\([^)]*${VALUE}`, 'gi'),
  },
  { name: 'cast status literal', pattern: new RegExp(`${VALUE}::`, 'g') },
];

function findViolations(source: string): { line: number; rule: string; match: string }[] {
  return RULES.flatMap(({ name, pattern }) =>
    [...source.matchAll(pattern)].map((match) => ({
      line: source.slice(0, match.index).split('\n').length,
      rule: name,
      match: match[0].replace(/\s+/g, ' ').trim(),
    })),
  );
}

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return SKIPPED_DIRS.includes(relative(BACKEND_DIR, path)) ? [] : listSourceFiles(path);
    }
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

function scan(): { file: string; line: number; rule: string; match: string }[] {
  return SCANNED_ROOTS.flatMap((root) =>
    listSourceFiles(join(BACKEND_DIR, root)).flatMap((path) => {
      const file = relative(BACKEND_DIR, path).split('\\').join('/');
      return findViolations(readFileSync(path, 'utf8')).map((violation) => ({
        file,
        ...violation,
      }));
    }),
  );
}

const isAllowed = (violation: { file: string; match: string }) =>
  ALLOWLIST.some((entry) => entry.file === violation.file && entry.match === violation.match);

describe('SQL status literal guard', () => {
  it.each([
    "AND school.status = 'ACTIVE'",
    "WHERE e.status = 'ACTIVE'::enrollment_status",
    `AND u."status" = 'ACTIVE'`,
    "l.status IN ('ACTIVE'::content_status, 'ARCHIVED'::content_status)",
    "AND course.status IN ('ACTIVE', 'ARCHIVED')",
    "COUNT(*) FILTER (WHERE d.status = 'ACTIVE')::int",
    "WHERE 'ACTIVE' = delivery.status",
    "WHERE assignment.status <> 'DRAFT'",
    "AND e.status not in ('REMOVED', 'COMPLETED')",
    "COUNT(*) FILTER (WHERE s.status = 'GRADED'::submission_status)",
    "AND school.status =\n        'INACTIVE'",
  ])('flags known-bad snippet %j', (snippet) => {
    expect(findViolations(snippet)).not.toEqual([]);
  });

  it.each([
    "AND ${activeSchoolSql('school')}",
    'AND s.status = ${SubmissionStatus.GRADED}::submission_status',
    "WHEN latest.status = ${AssetFileStatus.FAILED}::asset_file_status THEN 'FAILED'",
    "(status = 'OVERDUE') DESC,",
    "CASE WHEN candidate.reason = 'INACTIVE' THEN candidate.last_activity_at ELSE NULL END",
    "ELSE 'INACTIVE'",
    "if (row.status === 'ACTIVE') {",
    "if (summary.file?.status !== 'READY') {",
    "where: { schoolId, courseId, status: 'ACTIVE' },",
    "AND u.user_type = 'STUDENT'::user_type",
    "@ApiProperty({ enum: ['ACTIVE', 'INACTIVE'] })",
  ])('allows known-good snippet %j', (snippet) => {
    expect(findViolations(snippet)).toEqual([]);
  });

  it('finds no quoted status literal in raw SQL outside src/entitlement and the allowlist', () => {
    expect(scan().filter((violation) => !isAllowed(violation))).toEqual([]);
  });

  it('has no stale allowlist entries', () => {
    const violations = scan();
    const stale = ALLOWLIST.filter(
      (entry) => !violations.some((v) => v.file === entry.file && v.match === entry.match),
    );
    expect(stale).toEqual([]);
  });
});
