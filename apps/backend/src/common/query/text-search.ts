/**
 * Builds case-insensitive partial-match filters for list search (`q`).
 * LIKE wildcards in the term are escaped so `_` and `%` match literally.
 */
import { Prisma } from '../../generated/prisma/client.js';

type TextMatch = { contains: string; mode: 'insensitive' };

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

/** Prisma string filter for a partial, case-insensitive match. */
export function textMatch(term: string): TextMatch {
  return { contains: escapeLike(term), mode: 'insensitive' };
}

/** Matches when any of the fields contains the term; an empty or missing term adds no filter. */
export function searchAny<Field extends string>(
  fields: readonly Field[],
  term: string | undefined,
): { OR?: Partial<Record<Field, TextMatch>>[] } {
  if (!term) {
    return {};
  }
  const match = textMatch(term);
  return { OR: fields.map((field) => ({ [field]: match }) as Partial<Record<Field, TextMatch>>) };
}

/** Parameterized ILIKE condition for raw SQL lists: `column ILIKE '%term%'`. */
export function ilikeSql(column: Prisma.Sql, term: string): Prisma.Sql {
  return Prisma.sql`${column} ILIKE ${`%${escapeLike(term)}%`}`;
}
