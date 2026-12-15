/** Keeps src/entitlement a leaf: features depend on it, never the reverse, and it never depends on src/access (or auth: it has no actor). */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ENTITLEMENT_DIR = dirname(fileURLToPath(import.meta.url));

// Infrastructure only. Unlike src/access, no auth/types: entitlement rules never see the actor.
const ALLOWED_PREFIXES = ['./', '../generated/', '../prisma/', '../config/', '../common/'];

describe('src/entitlement import boundary', () => {
  it('imports no feature module, src/access or auth', () => {
    const violations = readdirSync(ENTITLEMENT_DIR)
      .filter((file) => file.endsWith('.ts'))
      .flatMap((file) => {
        const source = readFileSync(join(ENTITLEMENT_DIR, file), 'utf8');
        const specifiers = [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1] ?? '');
        return specifiers
          .filter((specifier) => specifier.startsWith('.'))
          .filter((specifier) => !ALLOWED_PREFIXES.some((prefix) => specifier.startsWith(prefix)))
          .map((specifier) => `${file} -> ${specifier}`);
      });

    expect(violations).toEqual([]);
  });
});
