/**
 * Fails when a caller migrated to the account/delivery entitlement rules starts comparing school, user or delivery
 * status itself (`x.status !== SchoolStatus.ACTIVE`, `=== DeliveryStatus.INACTIVE`, `!== 'ACTIVE'`).
 * Limitations: it scans only the files listed below, and it won't catch Prisma `where` filters
 * (`status: DeliveryStatus.ACTIVE`), raw SQL strings (see sql-status-literal-guard.spec.ts), or a check written
 * another way (e.g. `includes`).
 * Positive checks (`body.status === DeliveryStatus.ACTIVE`, "is this request an activation?") are allowed.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

const MIGRATED_CALLERS = [
  'auth/auth.service.ts',
  'auth/guards/auth.guard.ts',
  'schools/schools.service.ts',
  'subscriptions/subscriptions.repository.ts',
  'deliveries/deliveries.service.ts',
  'deliveries/delivery-teachers/delivery-teachers.service.ts',
  'deliveries/enrollments/delivery-enrollments.service.ts',
  'deliveries/delivery-releases/delivery-releases.service.ts',
  'assignments/delivery/delivery-assignment-access.service.ts',
  'assignments/delivery/assignment-publishing.service.ts',
  'assignments/delivery/delivery-assignment-edits.service.ts',
  'assignments/grading/grading.service.ts',
  'learning/learning-access.service.ts',
];

const STATUS_ENUM = String.raw`(?:SchoolStatus|UserStatus|DeliveryStatus)`;
const NEGATIVE_STATUS_CHECKS = [
  new RegExp(String.raw`!==?\s*${STATUS_ENUM}\.ACTIVE\b`, 'g'),
  new RegExp(String.raw`${STATUS_ENUM}\.ACTIVE\s*!==?`, 'g'),
  new RegExp(String.raw`===?\s*${STATUS_ENUM}\.INACTIVE\b`, 'g'),
  new RegExp(String.raw`${STATUS_ENUM}\.INACTIVE\s*===?`, 'g'),
  /\bstatus\s*!==?\s*'ACTIVE'/g,
  /\bstatus\s*===?\s*'INACTIVE'/g,
];

function findStatusChecks(source: string): string[] {
  return NEGATIVE_STATUS_CHECKS.flatMap((pattern) =>
    [...source.matchAll(pattern)].map((match) => {
      const line = source.slice(0, match.index).split('\n').length;
      return `line ${line}: ${match[0]}`;
    }),
  );
}

describe('account and delivery entitlement guard', () => {
  it.each([
    'if (school.status !== SchoolStatus.ACTIVE) {',
    'user.status !== UserStatus.ACTIVE ||',
    'if (delivery.status !== DeliveryStatus.ACTIVE) {',
    'if (DeliveryStatus.ACTIVE !== delivery.status) {',
    'if (teacher.user.status === UserStatus.INACTIVE) {',
    "if (row.status !== 'ACTIVE') {",
    "if (row.status === 'INACTIVE') {",
  ])('flags known-bad snippet %j', (snippet) => {
    expect(findStatusChecks(snippet)).not.toEqual([]);
  });

  it.each([
    'if (schoolBlocker(school.status) !== null) {',
    'if (deliveryStatusBlocker(delivery.status) !== null) {',
    'const blocker = accountBlocker(user);',
    'if (body.status === DeliveryStatus.ACTIVE) {',
    'if (current.status === body.status) {',
    "where: { schoolId, courseId, status: 'ACTIVE' },",
    'if (module.status !== ContentStatus.ACTIVE) {',
  ])('allows known-good snippet %j', (snippet) => {
    expect(findStatusChecks(snippet)).toEqual([]);
  });

  it('finds no inline school, user or delivery status checks in migrated callers', () => {
    const violations = MIGRATED_CALLERS.flatMap((file) =>
      findStatusChecks(readFileSync(join(SRC_DIR, file), 'utf8')).map(
        (violation) => `${file} ${violation}`,
      ),
    );

    expect(violations).toEqual([]);
  });
});
