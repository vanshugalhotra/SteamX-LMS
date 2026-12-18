/**
 * Logs a process-ending error once, at fatal, then exits. Before the app logger exists it writes the
 * same JSON shape to stderr, so the error alarm (level error or fatal) still sees startup crashes.
 */
import type { PinoLogger } from 'nestjs-pino';
import { serializeError } from './serialize-error.js';

const FATAL_MESSAGE = 'Fatal process error';

export function toError(value: unknown, fallbackMessage: string): Error {
  if (value instanceof Error) {
    return value;
  }
  return new Error(typeof value === 'string' ? value : fallbackMessage);
}

/** One JSON line in the app's log format, for crashes that happen before Nest's logger is ready. */
export function formatFatalFallback(error: Error, now = new Date()): string {
  return `${JSON.stringify({
    level: 'fatal',
    time: now.toISOString(),
    service: 'steamx-api',
    msg: FATAL_MESSAGE,
    err: serializeError(error),
  })}\n`;
}

export function exitOnFatalError(logger: PinoLogger<string> | undefined, error: Error): void {
  if (logger) {
    logger.fatal({ err: error }, FATAL_MESSAGE);
    logger.logger.flush(() => process.exit(1));
    return;
  }
  process.stderr.write(formatFatalFallback(error));
  process.exit(1);
}
