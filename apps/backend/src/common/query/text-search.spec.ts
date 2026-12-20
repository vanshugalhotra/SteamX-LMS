import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import { ilikeSql, searchAny, textMatch } from './text-search.js';

describe('list text search', () => {
  it('escapes LIKE wildcards and backslashes so they match literally', () => {
    expect(textMatch('50%_a\\b')).toEqual({ contains: '50\\%\\_a\\\\b', mode: 'insensitive' });
  });

  it('adds no filter for a missing or empty term', () => {
    expect(searchAny(['name'], undefined)).toEqual({});
    expect(searchAny(['name'], '')).toEqual({});
  });

  it('matches any of the given fields', () => {
    expect(searchAny(['name', 'code'], 'ab')).toEqual({
      OR: [
        { name: { contains: 'ab', mode: 'insensitive' } },
        { code: { contains: 'ab', mode: 'insensitive' } },
      ],
    });
  });

  it('passes the escaped raw-SQL pattern as a parameter, never as SQL text', () => {
    const sql = ilikeSql(Prisma.sql`u.name`, 'a_b');
    expect(sql.values).toEqual(['%a\\_b%']);
    expect(sql.sql).not.toContain('a_b');
  });
});
