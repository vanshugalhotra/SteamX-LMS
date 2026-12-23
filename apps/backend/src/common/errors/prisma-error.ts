/** Extracts safe Prisma error information and maps known constraint cases to API exceptions. */
import {
  ConflictException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { API_ERROR } from './api-errors.js';

const PG_POOL_TIMEOUT_MESSAGE = 'timeout exceeded when trying to connect';

// The database is down, restarting or too busy, so the client can safely retry.
const DB_UNAVAILABLE_CODES: ReadonlySet<string> = new Set([
  'P1001', // can't reach server
  'P1002', // connect timed out
  'P1017', // server closed the connection
  'P2028', // transaction got no connection in time, or ran too long and was rolled back
]);

/** Identifies pg-pool's connection-acquisition timeout without matching unrelated failures. */
export function isPgPoolTimeoutError(error: unknown): error is Error {
  return error instanceof Error && error.message === PG_POOL_TIMEOUT_MESSAGE;
}

type PrismaKnownError = {
  name: 'PrismaClientKnownRequestError';
  code: string;
  message?: unknown;
  meta?: unknown;
};

/** Identifies known Prisma request errors without trusting an arbitrary thrown value. */
export function isPrismaKnownError(error: unknown): error is PrismaKnownError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'PrismaClientKnownRequestError' &&
    'code' in error &&
    typeof error.code === 'string'
  );
}

/** Extracts PostgreSQL's code from Prisma metadata or an adapter error at transaction commit. */
export function getPostgresCode(error: unknown): string | undefined {
  let adapterCause: unknown;
  if (isPrismaKnownError(error)) {
    if (
      typeof error.meta === 'object' &&
      error.meta !== null &&
      'driverAdapterError' in error.meta
    ) {
      const driverAdapterError = error.meta.driverAdapterError;
      if (typeof driverAdapterError === 'object' && driverAdapterError !== null) {
        adapterCause = 'cause' in driverAdapterError ? driverAdapterError.cause : undefined;
      }
    }
  } else if (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    error.name === 'DriverAdapterError' &&
    'cause' in error
  ) {
    adapterCause = error.cause;
  }

  if (typeof adapterCause !== 'object' || adapterCause === null) {
    return undefined;
  }
  if ('originalCode' in adapterCause && typeof adapterCause.originalCode === 'string') {
    return adapterCause.originalCode;
  }
  if (
    'kind' in adapterCause &&
    adapterCause.kind === 'postgres' &&
    'code' in adapterCause &&
    typeof adapterCause.code === 'string'
  ) {
    return adapterCause.code;
  }
  return undefined;
}

/** Identifies Prisma and PostgreSQL foreign-key violations. */
export function isForeignKeyViolation(error: unknown): boolean {
  return (
    isPrismaKnownError(error) &&
    (error.code === 'P2003' || error.code === 'P3003' || getPostgresCode(error) === '23503')
  );
}

/**
 * Identifies a rejection raised by a DB guard trigger. Triggers RAISE with integrity_constraint_violation
 * (23000), which Prisma reports as P2004 or as the adapter's PostgreSQL code. Callers match the message.
 */
export function isDbGuardViolation(error: unknown): boolean {
  return (
    (isPrismaKnownError(error) && error.code === 'P2004') || getPostgresCode(error) === '23000'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function stringsOf(value: unknown): string[] {
  const values = Array.isArray(value) ? value : [value];
  return values.filter((item): item is string => typeof item === 'string');
}

/**
 * Lists what a unique violation (P2002) names: Prisma's `target`, or the driver adapter's
 * constraint index or fields. Returns undefined for any other error.
 */
export function uniqueViolationTargets(error: unknown): string[] | undefined {
  if (!isPrismaKnownError(error) || error.code !== 'P2002') {
    return undefined;
  }
  const meta = isRecord(error.meta) ? error.meta : {};
  const adapterError = isRecord(meta.driverAdapterError) ? meta.driverAdapterError : {};
  const cause = isRecord(adapterError.cause) ? adapterError.cause : {};
  const constraint = isRecord(cause.constraint) ? cause.constraint : {};
  return [
    ...stringsOf(meta.target),
    ...stringsOf(constraint.index),
    ...stringsOf(constraint.fields),
  ];
}

/** Identifies a unique violation on the SteamX ID column or its index. */
export function isSteamxIdUniqueViolation(error: unknown): boolean {
  return (uniqueViolationTargets(error) ?? []).some((target) => /steamx.?id/i.test(target));
}

/** Identifies a unique violation on the email column or its index. */
export function isEmailUniqueViolation(error: unknown): boolean {
  return (uniqueViolationTargets(error) ?? []).some((target) => /email/i.test(target));
}

/** Identifies a primary-key uniqueness conflict without matching email or SteamX ID constraints. */
export function isPrimaryKeyConflict(error: unknown): boolean {
  const targets = uniqueViolationTargets(error) ?? [];
  return (
    targets.some((target) => /(?:^|_)pkey$/i.test(target)) ||
    // Prisma's target and the adapter's fields can both report the same single `id` column.
    (targets.length > 0 && targets.every((target) => target.toLowerCase() === 'id'))
  );
}

/** Returns the final non-empty line from a Prisma or adapter error message. */
export function getPrismaReason(error: unknown): string {
  if (typeof error !== 'object' || error === null || !('message' in error)) {
    return '';
  }
  const message = error.message;
  if (typeof message !== 'string') {
    return '';
  }

  return (
    message
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .at(-1) ?? ''
  );
}

/** Translates only unique-constraint errors; unrelated failures continue to the caller. */
export function throwConflictOnDuplicate(
  error: unknown,
  response: { code: string; message: string },
): void {
  if (isPrismaKnownError(error) && error.code === 'P2002') {
    throw new ConflictException(response);
  }
}

/** Translates a missing-record Prisma error while leaving unrelated failures untouched. */
export function throwNotFoundOnMissing(error: unknown): void {
  if (isPrismaKnownError(error) && error.code === 'P2025') {
    throw new NotFoundException(API_ERROR.NOT_FOUND);
  }
}

/** Maps common Prisma constraint failures to safe API exceptions. */
export function mapPrismaError(error: unknown): HttpException | undefined {
  if (getPostgresCode(error) === '57014') {
    return new ServiceUnavailableException(API_ERROR.DATABASE_QUERY_TIMEOUT);
  }

  if (!isPrismaKnownError(error)) {
    return undefined;
  }
  if (DB_UNAVAILABLE_CODES.has(error.code)) {
    return new ServiceUnavailableException(API_ERROR.DATABASE_UNAVAILABLE);
  }

  switch (error.code) {
    case 'P2002':
      return new ConflictException(API_ERROR.CONFLICT);
    case 'P2003':
      return new ConflictException(API_ERROR.RELATED_DATA_CONFLICT);
    case 'P2025':
      return new NotFoundException(API_ERROR.NOT_FOUND);
    default:
      return undefined;
  }
}
