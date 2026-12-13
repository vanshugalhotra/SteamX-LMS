import { stdSerializers } from 'pino';
import { getPostgresCode, isPrismaKnownError } from '../common/errors/prisma-error.js';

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
  return scrubbed;
}

export function serializeError(error: Error): Record<string, unknown> {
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

  const serialized = stdSerializers.err(error) as Record<string, unknown>;
  if (typeof serialized.message === 'string') {
    serialized.message = scrubErrorText(serialized.message);
  }
  if (typeof serialized.stack === 'string') {
    serialized.stack = scrubErrorText(serialized.stack);
  }
  return serialized;
}
