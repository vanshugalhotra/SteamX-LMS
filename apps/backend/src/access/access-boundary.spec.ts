/** Keeps src/access a leaf: features depend on it, never the reverse, so no import cycles form. */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ACCESS_DIR = dirname(fileURLToPath(import.meta.url));

// Infrastructure only; auth/types holds the request identity type, not auth feature logic.
const ALLOWED_PREFIXES = [
  './',
  '../generated/',
  '../prisma/',
  '../config/',
  '../common/',
  '../auth/types/',
];

describe('src/access import boundary', () => {
  it('imports no feature module', () => {
    const violations = readdirSync(ACCESS_DIR)
      .filter((file) => file.endsWith('.ts'))
      .flatMap((file) => {
        const source = readFileSync(join(ACCESS_DIR, file), 'utf8');
        const specifiers = [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1] ?? '');
        return specifiers
          .filter((specifier) => specifier.startsWith('.'))
          .filter((specifier) => !ALLOWED_PREFIXES.some((prefix) => specifier.startsWith(prefix)))
          .map((specifier) => `${file} -> ${specifier}`);
      });

    expect(violations).toEqual([]);
  });
});
