/**
 * Serializes errors for logs: Prisma errors are reduced to codes, everything else keeps its message and
 * stack, with signed-URL values and storage keys removed at every level, including causes.
 */
import { stdSerializers } from 'pino';
import { getPostgresCode, isPrismaKnownError } from '../common/errors/prisma-error.js';

// Storage keys are `assets/<uuid>/...` or `submissions/<uuid>/...`; submission keys name the school
// and student. Requiring the UUID keeps source paths such as dist/assets/assets.service.js intact.
const STORAGE_KEY_PATTERN =
  /\b(assets|submissions)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[^\s"'<>,;)]*/gi;
// Nested values deeper than this are dropped rather than walked.
const MAX_NESTED_DEPTH = 6;

export function scrubErrorText(value: string): string {
  let scrubbed = value.replace(/https?:\/\/[^\s"'<>]+/gi, (matched) => {
    const trailing = matched.match(/[),.;]+$/)?.[0] ?? '';
    const url = trailing ? matched.slice(0, -trailing.length) : matched;
    try {
      const parsed = new URL(url);
      return `${parsed.origin}${parsed.pathname}${trailing}`;
    } catch {
      return `[redacted URL]${trailing}`;
    }
  });

  scrubbed = scrubbed.replace(
    /((?:X-Amz-[A-Za-z0-9-]+|Signature|Key-Pair-Id|Policy|Expires|Credential))["']?\s*[=:]\s*["']?([^"'\s&,}\]]+)/gi,
    '$1=<redacted>',
  );
  return scrubbed.replace(STORAGE_KEY_PATTERN, '$1/<redacted>');
}

export function serializeError(error: Error): Record<string, unknown> {
  return serializeErrorAt(error, 0);
}

function serializeErrorAt(error: Error, depth: number): Record<string, unknown> {
  if (isPrismaKnownError(error)) {
    const meta =
      typeof error.meta === 'object' && error.meta !== null
        ? (error.meta as Record<string, unknown>)
        : {};
    return {
      type: error.name,
      prismaCode: error.code,
      postgresCode: getPostgresCode(error),
      ...(meta.target !== undefined ? { target: meta.target } : {}),
      ...(typeof meta.modelName === 'string' ? { modelName: meta.modelName } : {}),
    };
  }

  // pino folds cause messages and stacks into `message` and `stack`, and copies other own properties
  // (for example an S3 error's `Key`) as they are, so every value is scrubbed, not only the top level.
  const serialized = stdSerializers.err(error) as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(serialized)) {
    result[key] =
      key === 'aggregateErrors' && error instanceof AggregateError
        ? error.errors.map((inner: unknown) => scrubNested(inner, depth + 1))
        : scrubNested(value, depth + 1);
  }
  return result;
}

function scrubNested(value: unknown, depth: number): unknown {
  if (typeof value === 'string') {
    return scrubErrorText(value);
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  // Also stops cycles, such as an error whose property points back at its parent.
  if (depth >= MAX_NESTED_DEPTH) {
    return '[nested value omitted]';
  }
  if (value instanceof Error) {
    return serializeErrorAt(value, depth);
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubNested(item, depth + 1));
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, scrubNested(item, depth + 1)]),
  );
}
