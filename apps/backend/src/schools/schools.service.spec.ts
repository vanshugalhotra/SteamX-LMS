import { describe, expect, it, vi } from 'vitest';
import { UserType } from '../generated/prisma/client.js';
import { API_ERROR } from '../common/errors/api-errors.js';
import type { AuthContext } from '../auth/types/auth-context.js';
import { SchoolsRepository } from './schools.repository.js';
import { SchoolsService } from './schools.service.js';

describe('SchoolsService.purge', () => {
  it.each([
    [
      'inactive school refusal',
      {
        code: 'P2010',
        meta: { driverAdapterError: { cause: { originalCode: 'P0003' } } },
      },
      API_ERROR.SCHOOL_NOT_INACTIVE,
    ],
    [
      'active subscription refusal',
      {
        code: 'P2010',
        meta: { driverAdapterError: { cause: { originalCode: 'P0004' } } },
      },
      API_ERROR.SCHOOL_HAS_ACTIVE_SUBSCRIPTION,
    ],
    [
      'missing database execute grant',
      {
        code: 'P2010',
        meta: { driverAdapterError: { cause: { originalCode: '42501' } } },
      },
      API_ERROR.SCHOOL_PURGE_PERMISSION_REQUIRED,
    ],
  ])('maps a %s to its stable API error', async (_caseName, databaseError, apiError) => {
    const repository = {
      findById: vi.fn().mockResolvedValue({ id: 'school-1', code: 'GVS' }),
      purge: vi.fn().mockRejectedValue(
        Object.assign(new Error('database detail'), {
          name: 'PrismaClientKnownRequestError',
          ...databaseError,
        }),
      ),
    };
    const service = new SchoolsService(repository as unknown as SchoolsRepository, {
      setContext: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
    } as never);

    await expect(service.purge(platformActor, 'school-1', 'GVS')).rejects.toMatchObject({
      response: apiError,
    });
  });
});

describe('SchoolsService.delete', () => {
  it('maps an unexpected foreign-key restriction to a resource conflict', async () => {
    const repository = {
      delete: vi.fn().mockRejectedValue(
        Object.assign(new Error('database detail'), {
          name: 'PrismaClientKnownRequestError',
          code: 'P2003',
        }),
      ),
    };
    const service = new SchoolsService(repository as unknown as SchoolsRepository, {
      setContext: vi.fn(),
      info: vi.fn(),
      error: vi.fn(),
    } as never);

    await expect(service.delete(platformActor, 'school-1')).rejects.toMatchObject({
      response: { code: API_ERROR.RESOURCE_IN_USE.code },
    });
  });
});

describe('SchoolsService.onModuleInit', () => {
  it('logs a missing purge grant without failing startup', async () => {
    const repository = { canExecutePurge: vi.fn().mockResolvedValue(false) };
    const logger = { setContext: vi.fn(), info: vi.fn(), error: vi.fn() };
    const service = new SchoolsService(repository as unknown as SchoolsRepository, logger as never);

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledOnce();
  });
});

const platformActor: AuthContext = {
  userId: 'admin-1',
  steamxId: 'ADMIN001',
  name: 'Platform Admin',
  roleKey: 'admin',
  userType: UserType.PLATFORM_STAFF,
  schoolId: null,
  mustChangePassword: false,
};
