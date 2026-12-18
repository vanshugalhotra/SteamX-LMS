/**
 * Fails when code outside src/entitlement re-derives subscription validity: a direct has_course_access( call,
 * a SQL start_date/end_date comparison against a plain date, or a Prisma startDate/endDate range filter.
 * Offsets such as `end_date <= today + N` are reporting windows layered on the gate and stay allowed.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ENTITLEMENT_DIR = dirname(fileURLToPath(import.meta.url));
const BACKEND_DIR = join(ENTITLEMENT_DIR, '..', '..');
// test/ is not scanned: DB tests call has_course_access directly to test the function itself.
// scripts/ may be absent: git does not keep empty folders, so a fresh checkout has none.
const SCANNED_ROOTS = ['src', 'scripts'].filter((root) => existsSync(join(BACKEND_DIR, root)));
const SKIPPED_DIRS = [join('src', 'entitlement'), join('src', 'generated')];

// A single date operand (`${today}::date`, business_today(), a column or bind) that is not part of +/- arithmetic.
const DATE_OPERAND = String.raw`(?:\$\{[^}]*\}|business_today\(\)|\?|[\w.]+)(?:::date)?(?![\w:])(?!\s*[+-])`;
const DATE_COLUMN = String.raw`\b(?:start_date|end_date)\b`;
const COMPARISON = String.raw`(?:<=|>=|<|>)`;

const RULES: { name: string; pattern: RegExp }[] = [
  { name: 'direct has_course_access call', pattern: /\bhas_course_access\s*\(/g },
  {
    name: 'SQL subscription date comparison',
    pattern: new RegExp(`${DATE_COLUMN}\\s*${COMPARISON}\\s*${DATE_OPERAND}`, 'g'),
  },
  {
    name: 'SQL subscription date comparison',
    pattern: new RegExp(
      `(?<![+-]\\s*)${DATE_OPERAND}\\s*${COMPARISON}\\s*[\\w.]*${DATE_COLUMN}`,
      'g',
    ),
  },
  {
    name: 'Prisma subscription date range filter',
    pattern: /\b(?:startDate|endDate)\s*:\s*\{\s*(?:lt|lte|gt|gte)\b/g,
  },
];

function findViolations(source: string): string[] {
  return RULES.flatMap(({ name, pattern }) =>
    [...source.matchAll(pattern)].map((match) => {
      const line = source.slice(0, match.index).split('\n').length;
      return `line ${line}: ${name}: ${match[0].trim()}`;
    }),
  );
}

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      const skipped = SKIPPED_DIRS.includes(relative(BACKEND_DIR, path));
      return skipped ? [] : listSourceFiles(path);
    }
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

describe('subscription entitlement guard', () => {
  it.each([
    'SELECT has_course_access(d.school_id, d.course_id, business_today())',
    'WHERE s.start_date <= ${today}::date AND s.end_date >= ${today}::date',
    'AND start_date <= business_today() AND business_today() <= end_date',
    'WHERE latest.end_date < ${today}::date',
    'WHERE s.start_date > ?',
    '{ startDate: { lte: today }, endDate: { gte: today } }',
    '{ endDate:\n  { lt: businessDate } }',
  ])('flags known-bad snippet %j', (snippet) => {
    expect(findViolations(snippet)).not.toEqual([]);
  });

  it.each([
    "${subscriptionStatusSql('s', SubscriptionStatus.ACTIVE, businessDateSql(today))}",
    "${courseAccessSql('d')} AS has_access",
    'AND s.end_date <= ${today}::date + ${EXPIRING_WINDOW_DAYS}::int',
    'AND latest.end_date >= ${today}::date - ${RECENTLY_EXPIRED_WINDOW_DAYS}::int',
    'AND s.start_date < ${today}::date - ${SETUP_GRACE_DAYS}::int',
    '(s.end_date - ${today}::date)::int AS "daysLeft"',
    'ORDER BY s.school_id, s.course_id, s.end_date DESC',
    'MAX(s.end_date)::text AS "latestEndDate"',
    "{ startDate: 'desc' }",
    'startDate: dateValue(data.startDate),',
  ])('allows known-good snippet %j', (snippet) => {
    expect(findViolations(snippet)).toEqual([]);
  });

  it('finds no re-derived subscription validity outside src/entitlement', () => {
    const violations = SCANNED_ROOTS.flatMap((root) =>
      listSourceFiles(join(BACKEND_DIR, root)).flatMap((file) =>
        findViolations(readFileSync(file, 'utf8')).map(
          (violation) => `${relative(BACKEND_DIR, file)} ${violation}`,
        ),
      ),
    );

    expect(violations).toEqual([]);
  });
});
