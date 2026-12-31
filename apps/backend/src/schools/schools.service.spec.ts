/**
 * Covers the purge-grant handling that a test database owner can't reproduce.
 * Purge refusals and the delete FK backstop run against PostgreSQL in test/db/schools.db-spec.ts.
 */
import { describe, expect, it, vi } from 'vitest';
import { UserType } from '../generated/prisma/client.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { SchoolsRepository } from './schools.repository.js';
import { SchoolsService } from './schools.service.js';

const platformActor: AuthContext = {
  userId: 'admin-1',
  steamxId: 'ADMIN001',
  name: 'Platform Admin',
  roleKey: 'admin',
  userType: UserType.PLATFORM_STAFF,
  schoolId: null,
  mustChangePassword: false,
};

function createService(repository: Partial<Record<keyof SchoolsRepository, unknown>>) {
  const logger = { setContext: vi.fn(), info: vi.fn(), error: vi.fn() };
  const service = new SchoolsService(
    repository as unknown as SchoolsRepository,
    { record: vi.fn() } as never,
    logger as never,
  );
  return { service, logger };
}

describe('SchoolsService purge grant', () => {
  it('answers 403 SCHOOL_PURGE_PERMISSION_REQUIRED when the DB role lacks EXECUTE on purge_school', async () => {
    const { service } = createService({
      findById: vi.fn().mockResolvedValue({ id: 'school-1', code: 'GVS' }),
      purge: vi.fn().mockRejectedValue(
        Object.assign(new Error('permission denied for function purge_school'), {
          name: 'PrismaClientKnownRequestError',
          code: 'P2010',
          meta: { driverAdapterError: { cause: { originalCode: '42501' } } },
        }),
      ),
    });

    await expect(service.purge(platformActor, 'school-1', 'GVS')).rejects.toMatchObject({
      status: 403,
      response: API_ERROR.SCHOOL_PURGE_PERMISSION_REQUIRED,
    });
  });

  // Decided in the school-sections audit: one admin-only route must not stop the whole API booting.
  it('logs an error but still starts when the DB role lacks EXECUTE on purge_school', async () => {
    const { service, logger } = createService({
      canExecutePurge: vi.fn().mockResolvedValue(false),
    });

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledOnce();
  });
});
