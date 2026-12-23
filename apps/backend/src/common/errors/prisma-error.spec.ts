import { Prisma } from '../../generated/prisma/client.js';
import {
  getPostgresCode,
  getPrismaReason,
  isDbGuardViolation,
  isForeignKeyViolation,
  isPrimaryKeyConflict,
  isPrismaKnownError,
  isEmailUniqueViolation,
  isSteamxIdUniqueViolation,
  mapPrismaError,
  throwConflictOnDuplicate,
  uniqueViolationTargets,
} from './prisma-error.js';

function createPrismaError(
  code: string,
  meta?: Record<string, unknown>,
  message = 'Prisma error',
): Error {
  return new Prisma.PrismaClientKnownRequestError(message, {
    code,
    clientVersion: '7.10.0',
    meta,
  });
}

describe('Prisma error helpers', () => {
  it('distinguishes primary-key conflicts from other unique constraints', () => {
    expect(isPrimaryKeyConflict(createPrismaError('P2002', { target: ['id'] }))).toBe(true);
    expect(isPrimaryKeyConflict(createPrismaError('P2002', { target: ['users_pkey'] }))).toBe(true);
    expect(
      isPrimaryKeyConflict(
        createPrismaError('P2002', {
          driverAdapterError: { cause: { constraint: { index: 'assignments_pkey' } } },
        }),
      ),
    ).toBe(true);
    expect(isPrimaryKeyConflict(createPrismaError('P2002', { target: ['email'] }))).toBe(false);
    expect(isPrimaryKeyConflict(createPrismaError('P2002', { target: ['steamx_id'] }))).toBe(false);
  });

  it('treats an id target reported by both Prisma and the adapter as a primary-key conflict', () => {
    expect(
      isPrimaryKeyConflict(
        createPrismaError('P2002', {
          target: ['id'],
          driverAdapterError: { cause: { constraint: { fields: ['id'] } } },
        }),
      ),
    ).toBe(true);
  });

  it('reads unique-violation targets from Prisma target and adapter index or fields', () => {
    expect(uniqueViolationTargets(createPrismaError('P2002', { target: ['steamx_id'] }))).toEqual([
      'steamx_id',
    ]);
    expect(
      uniqueViolationTargets(
        createPrismaError('P2002', {
          driverAdapterError: { cause: { constraint: { index: 'users_steamx_id_key' } } },
        }),
      ),
    ).toEqual(['users_steamx_id_key']);
    expect(
      uniqueViolationTargets(
        createPrismaError('P2002', {
          driverAdapterError: { cause: { constraint: { fields: ['email'] } } },
        }),
      ),
    ).toEqual(['email']);
    expect(uniqueViolationTargets(createPrismaError('P2002'))).toEqual([]);
    expect(uniqueViolationTargets(createPrismaError('P2025', { target: ['id'] }))).toBeUndefined();
    expect(uniqueViolationTargets(new Error('ordinary error'))).toBeUndefined();
  });

  it('recognizes SteamX ID unique violations only', () => {
    expect(isSteamxIdUniqueViolation(createPrismaError('P2002', { target: ['steamxId'] }))).toBe(
      true,
    );
    expect(
      isSteamxIdUniqueViolation(
        createPrismaError('P2002', {
          driverAdapterError: { cause: { constraint: { fields: ['steamx_id'] } } },
        }),
      ),
    ).toBe(true);
    expect(isSteamxIdUniqueViolation(createPrismaError('P2002', { target: ['email'] }))).toBe(
      false,
    );
    expect(isSteamxIdUniqueViolation(createPrismaError('P2003', { target: ['steamx_id'] }))).toBe(
      false,
    );
  });

  it('identifies email unique violations from Prisma or adapter metadata only', () => {
    expect(isEmailUniqueViolation(createPrismaError('P2002', { target: ['email'] }))).toBe(true);
    expect(
      isEmailUniqueViolation(
        createPrismaError('P2002', {
          driverAdapterError: { cause: { constraint: { index: 'users_email_key' } } },
        }),
      ),
    ).toBe(true);
    expect(isEmailUniqueViolation(createPrismaError('P2002', { target: ['steamx_id'] }))).toBe(
      false,
    );
    expect(isEmailUniqueViolation(createPrismaError('P2003', { target: ['email'] }))).toBe(false);
  });

  it('does not identify unrelated errors as primary-key conflicts', () => {
    expect(isPrimaryKeyConflict(new Error('ordinary error'))).toBe(false);
    expect(isPrimaryKeyConflict(createPrismaError('P2025', { target: ['id'] }))).toBe(false);
    expect(isPrimaryKeyConflict(createPrismaError('P2002'))).toBe(false);
  });
  it('throws the configured conflict response for duplicate errors', () => {
    expect(() =>
      throwConflictOnDuplicate(createPrismaError('P2002'), {
        code: 'SCHOOL_CODE_EXISTS',
        message: 'School code already exists',
      }),
    ).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({ code: 'SCHOOL_CODE_EXISTS' }),
        status: 409,
      }),
    );
  });

  it('does not throw for Prisma errors that are not duplicates', () => {
    expect(() =>
      throwConflictOnDuplicate(createPrismaError('P2025'), {
        code: 'SCHOOL_CODE_EXISTS',
        message: 'School code already exists',
      }),
    ).not.toThrow();
  });

  it.each([
    ['P2002', 409, 'CONFLICT'],
    ['P2003', 409, 'RELATED_DATA_CONFLICT'],
    ['P2025', 404, 'NOT_FOUND'],
    ['P1001', 503, 'DATABASE_UNAVAILABLE'],
    ['P1002', 503, 'DATABASE_UNAVAILABLE'],
    ['P1017', 503, 'DATABASE_UNAVAILABLE'],
    ['P2028', 503, 'DATABASE_UNAVAILABLE'],
  ])('maps %s to its generic HTTP response', (code, status, publicCode) => {
    const mapped = mapPrismaError(createPrismaError(code));

    expect(mapped?.getStatus()).toBe(status);
    expect(mapped?.getResponse()).toMatchObject({ code: publicCode });
  });

  it('maps PostgreSQL statement cancellations to a stable service-unavailable error', () => {
    const error = createPrismaError('P2010', {
      driverAdapterError: { cause: { originalCode: '57014' } },
    });
    const mapped = mapPrismaError(error);

    expect(mapped?.getStatus()).toBe(503);
    expect(mapped?.getResponse()).toMatchObject({ code: 'DATABASE_QUERY_TIMEOUT' });
  });

  it.each([createPrismaError('P2010'), new Error('ordinary error')])(
    'does not map unknown errors',
    (error) => {
      expect(mapPrismaError(error)).toBeUndefined();
    },
  );

  it('reads PostgreSQL codes from the driver adapter cause', () => {
    const error = createPrismaError('P2010', {
      driverAdapterError: {
        cause: {
          originalCode: '57014',
        },
      },
    });

    expect(isPrismaKnownError(error)).toBe(true);
    if (isPrismaKnownError(error)) {
      expect(getPostgresCode(error)).toBe('57014');
    }
  });

  it('reads PostgreSQL codes from adapter errors thrown at transaction commit', () => {
    expect(
      getPostgresCode({
        name: 'DriverAdapterError',
        cause: {
          kind: 'postgres',
          code: '23P01',
          message: 'conflicting key value violates exclusion constraint',
        },
      }),
    ).toBe('23P01');
  });

  it.each(['P2003', 'P3003'])('recognizes Prisma foreign-key error %s', (code) => {
    expect(isForeignKeyViolation(createPrismaError(code))).toBe(true);
  });

  it('recognizes PostgreSQL foreign-key errors from adapter metadata', () => {
    expect(
      isForeignKeyViolation(
        createPrismaError('P2010', {
          driverAdapterError: { cause: { originalCode: '23503' } },
        }),
      ),
    ).toBe(true);
    expect(isForeignKeyViolation(createPrismaError('P2010'))).toBe(false);
  });

  it('recognizes DB guard (trigger) violations from Prisma P2004 or PostgreSQL 23000', () => {
    expect(isDbGuardViolation(createPrismaError('P2004'))).toBe(true);
    expect(
      isDbGuardViolation(
        createPrismaError('P2010', { driverAdapterError: { cause: { originalCode: '23000' } } }),
      ),
    ).toBe(true);
    expect(
      isDbGuardViolation({
        name: 'DriverAdapterError',
        cause: { kind: 'postgres', code: '23000' },
      }),
    ).toBe(true);
  });

  it('does not treat other database errors as DB guard violations', () => {
    expect(isDbGuardViolation(createPrismaError('P2002'))).toBe(false);
    expect(
      isDbGuardViolation(
        createPrismaError('P2010', { driverAdapterError: { cause: { originalCode: '23514' } } }),
      ),
    ).toBe(false);
    expect(isDbGuardViolation(new Error('delivery_enrollments require an ACTIVE student'))).toBe(
      false,
    );
  });

  it('returns the last non-empty trimmed message line', () => {
    const error = createPrismaError(
      'P2010',
      undefined,
      '\nInvalid query invocation:\n\n  canceling statement due to statement timeout \n',
    );

    if (!isPrismaKnownError(error)) {
      throw new Error('Expected a Prisma known error');
    }

    expect(getPrismaReason(error)).toBe('canceling statement due to statement timeout');
  });
});
