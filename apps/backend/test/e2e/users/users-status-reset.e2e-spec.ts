import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { UserStatus, UserType } from '../../../src/generated/prisma/client.js';
import { createTestUser, TENANCY_TEST_PASSWORD } from '../../support/factories/fixtures.js';
import { loginAsCookie as loginAs } from '../../support/login.js';
import { expectError } from '../../support/expect-error.js';
import { createTeacherBody, startUsersE2e, type UsersE2eContext } from '../../support/users-e2e.js';
import { PasswordService } from '../../../src/auth/services/password.service.js';
import { API_ERROR } from '../../../src/common/errors/api-errors.js';
import { UsersRepository } from '../../../src/users/users.repository.js';

describe('User status and password reset endpoints (e2e)', () => {
  let ctx: UsersE2eContext;
  beforeAll(async () => {
    ctx = await startUsersE2e();
  });
  afterEach(() => vi.useRealTimers());
  afterAll(async () => ctx?.close());

  it('requires authentication to change user status or reset a password', async () => {
    expectError(
      await ctx.updateUserStatus('', ctx.fixture.schoolA.teacher.id, UserStatus.INACTIVE),
      401,
      'AUTHENTICATION_FAILED',
    );
    expectError(
      await ctx.resetUserPassword('', ctx.fixture.schoolA.teacher.id, 'New password 2026!'),
      401,
      'AUTHENTICATION_FAILED',
    );
  });

  it('deactivates a user immediately and restores the existing session on reactivation', async () => {
    const adminCookie = await loginAs(ctx.app, ctx.fixture.admin);
    const target = await ctx
      .createTeacher(adminCookie, createTeacherBody(ctx.fixture.schoolA.school.id, 'Status Target'))
      .expect(201);
    ctx.trackUser(target.body);
    await ctx.prisma.user.update({
      where: { id: target.body.id },
      data: { mustChangePassword: false },
    });
    const targetCookie = await loginAs(ctx.app, {
      steamxId: target.body.steamxId,
      password: TENANCY_TEST_PASSWORD,
    });

    const deactivated = await ctx
      .updateUserStatus(adminCookie, target.body.id, UserStatus.INACTIVE)
      .expect(200);
    expect(deactivated.body.status).toBe(UserStatus.INACTIVE);
    expect(JSON.stringify(deactivated.body)).not.toContain('passwordHash');
    expectError(await ctx.getUser(targetCookie, target.body.id), 401, 'AUTHENTICATION_FAILED');
    await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ctx.origin)
      .send({ steamxId: target.body.steamxId, password: TENANCY_TEST_PASSWORD })
      .expect(401);

    await ctx.updateUserStatus(adminCookie, target.body.id, UserStatus.ACTIVE).expect(200);
    await ctx.updateUserStatus(adminCookie, target.body.id, UserStatus.ACTIVE).expect(200);
    expect((await ctx.getUser(targetCookie, target.body.id).expect(200)).body.status).toBe(
      UserStatus.ACTIVE,
    );
  });

  it('rejects self-deactivation, permits platform-staff status, and rejects malformed status requests', async () => {
    const adminCookie = await loginAs(ctx.app, ctx.fixture.admin);
    const platformStaff = await ctx.prisma.$transaction((tx) =>
      createTestUser(tx, {
        userType: UserType.PLATFORM_STAFF,
        name: 'Protected Status Target',
        passwordHash: 'test-only-password-hash',
      }),
    );
    ctx.trackUser(platformStaff);
    expectError(
      await ctx.updateUserStatus(adminCookie, ctx.fixture.admin.id, UserStatus.INACTIVE),
      400,
      'CANNOT_DEACTIVATE_SELF',
    );
    await ctx.updateUserStatus(adminCookie, platformStaff.id, UserStatus.INACTIVE).expect(200);
    await ctx.updateUserStatus(adminCookie, platformStaff.id, UserStatus.ACTIVE).expect(200);

    for (const body of [{}, { status: null }, { status: 'BAD' }, { status: 2 }, { extra: true }]) {
      const response = await request(ctx.app.getHttpServer())
        .patch(`/api/v1/users/${ctx.fixture.schoolA.teacher.id}/status`)
        .set('Origin', ctx.origin)
        .set('Cookie', adminCookie)
        .send(body)
        .expect(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    }
    expectError(
      await ctx.updateUserStatus(adminCookie, 'invalid-id', UserStatus.ACTIVE),
      400,
      'BAD_REQUEST',
    );
    expectError(
      await ctx.updateUserStatus(adminCookie, randomUUID(), UserStatus.ACTIVE),
      404,
      'NOT_FOUND',
    );
  });

  /**
   * Leaves only the given admins active while `run` executes, then restores every status it touched.
   * Earlier tests in this file create extra active platform admins.
   */
  async function withOnlyActiveAdmins(adminIds: string[], run: () => Promise<void>) {
    const parked = await ctx.prisma.user.findMany({
      where: {
        userType: UserType.PLATFORM_STAFF,
        status: UserStatus.ACTIVE,
        id: { notIn: adminIds },
      },
      select: { id: true },
    });
    const parkedIds = parked.map((user) => user.id);
    await ctx.prisma.user.updateMany({
      where: { id: { in: parkedIds } },
      data: { status: UserStatus.INACTIVE },
    });
    try {
      await run();
    } finally {
      await ctx.prisma.user.updateMany({
        where: { id: { in: [...parkedIds, ...adminIds] } },
        data: { status: UserStatus.ACTIVE },
      });
    }
  }

  it('keeps one active admin when two admins deactivate each other at the same time', async () => {
    const otherAdmin = ctx.trackUser(
      await ctx.prisma.$transaction(async (tx) =>
        createTestUser(tx, {
          userType: UserType.PLATFORM_STAFF,
          name: 'Mutual Deactivation Admin',
          passwordHash: await new PasswordService().hash(TENANCY_TEST_PASSWORD),
        }),
      ),
    );
    const adminCookie = await loginAs(ctx.app, ctx.fixture.admin);
    const otherCookie = await loginAs(ctx.app, {
      steamxId: otherAdmin.steamxId,
      password: TENANCY_TEST_PASSWORD,
    });

    await withOnlyActiveAdmins([ctx.fixture.admin.id, otherAdmin.id], async () => {
      const responses = await Promise.all([
        ctx.updateUserStatus(adminCookie, otherAdmin.id, UserStatus.INACTIVE),
        ctx.updateUserStatus(otherCookie, ctx.fixture.admin.id, UserStatus.INACTIVE),
      ]);

      // The loser is either blocked by the guard (409) or already signed out by the winner (401).
      expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
      const loser = responses.find((response) => response.status !== 200);
      expect([401, 409]).toContain(loser?.status);
      if (loser?.status === 409) {
        expect(loser.body.code).toBe('LAST_ADMIN_CANNOT_BE_DEACTIVATED');
      }
      const stillActive = await ctx.prisma.user.count({
        where: {
          id: { in: [ctx.fixture.admin.id, otherAdmin.id] },
          status: UserStatus.ACTIVE,
        },
      });
      expect(stillActive).toBe(1);
    });
  });

  it('rejects deactivating the last active admin at the repository boundary', async () => {
    const users = ctx.app.get(UsersRepository);
    await withOnlyActiveAdmins([ctx.fixture.admin.id], async () => {
      await expect(
        users.updateStatus(ctx.fixture.admin.id, { id: ctx.fixture.admin.id }, UserStatus.INACTIVE),
      ).rejects.toMatchObject({ response: API_ERROR.LAST_ADMIN_CANNOT_BE_DEACTIVATED });
      const admin = await ctx.prisma.user.findUniqueOrThrow({
        where: { id: ctx.fixture.admin.id },
        select: { status: true },
      });
      expect(admin.status).toBe(UserStatus.ACTIVE);
    });
  });

  it('hides foreign status and reset targets and denies student requests', async () => {
    const teacherCookie = await loginAs(ctx.app, ctx.fixture.schoolA.teacher);
    expectError(
      await ctx.updateUserStatus(
        teacherCookie,
        ctx.fixture.schoolB.teacher.id,
        UserStatus.INACTIVE,
      ),
      404,
      'NOT_FOUND',
    );
    expectError(
      await ctx.updateUserStatus(
        teacherCookie,
        ctx.fixture.schoolA.teacher.id,
        UserStatus.INACTIVE,
      ),
      400,
      'CANNOT_DEACTIVATE_SELF',
    );
    expectError(
      await ctx.resetUserPassword(
        teacherCookie,
        ctx.fixture.schoolB.teacher.id,
        'Admin selected password 2026!',
      ),
      404,
      'NOT_FOUND',
    );
    expectError(
      await ctx.resetUserPassword(
        teacherCookie,
        ctx.fixture.schoolA.teacher.id,
        'Admin selected password 2026!',
      ),
      400,
      'CANNOT_RESET_OWN_PASSWORD',
    );

    const studentCookie = await loginAs(ctx.app, ctx.fixture.schoolA.student);
    expectError(
      await ctx.updateUserStatus(
        studentCookie,
        ctx.fixture.schoolA.student.id,
        UserStatus.INACTIVE,
      ),
      403,
      'PERMISSION_REQUIRED',
    );
    expectError(
      await ctx.resetUserPassword(
        studentCookie,
        ctx.fixture.schoolA.student.id,
        'Admin selected password 2026!',
      ),
      403,
      'PERMISSION_REQUIRED',
    );
  });

  it('resets another user password, revokes old tokens, and forces a password change', async () => {
    const adminCookie = await loginAs(ctx.app, ctx.fixture.admin);
    const target = await ctx
      .createTeacher(adminCookie, createTeacherBody(ctx.fixture.schoolA.school.id, 'Reset Target'))
      .expect(201);
    ctx.trackUser(target.body);
    await ctx.prisma.user.update({
      where: { id: target.body.id },
      data: { mustChangePassword: false },
    });
    const oldCookie = await loginAs(ctx.app, {
      steamxId: target.body.steamxId,
      password: TENANCY_TEST_PASSWORD,
    });
    const newPassword = 'Administrator reset password 2026!';

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 2_000);
    const result = await ctx
      .resetUserPassword(adminCookie, target.body.id, newPassword)
      .expect(204);
    expect(JSON.stringify(result.body)).not.toContain('passwordHash');
    expectError(await ctx.getUser(oldCookie, target.body.id), 401, 'AUTHENTICATION_FAILED');

    const newLogin = await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ctx.origin)
      .send({ steamxId: target.body.steamxId, password: newPassword })
      .expect(200);
    expect(newLogin.body.mustChangePassword).toBe(true);
    expect(JSON.stringify(newLogin.body)).not.toContain('passwordHash');
    await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ctx.origin)
      .send({ steamxId: target.body.steamxId, password: TENANCY_TEST_PASSWORD })
      .expect(401);
  });

  it('validates reset passwords and rejects resetting the caller account', async () => {
    const adminCookie = await loginAs(ctx.app, ctx.fixture.admin);
    for (const body of [{}, { newPassword: 42 }, { newPassword: 'P'.repeat(101) }]) {
      const invalid = await request(ctx.app.getHttpServer())
        .post(`/api/v1/users/${ctx.fixture.schoolA.teacher.id}/reset-password`)
        .set('Origin', ctx.origin)
        .set('Cookie', adminCookie)
        .send(body)
        .expect(400);
      expect(invalid.body.code).toBe('VALIDATION_ERROR');
      expect(JSON.stringify(invalid.body)).not.toContain('passwordHash');
    }
    expectError(
      await ctx.resetUserPassword(adminCookie, ctx.fixture.schoolA.teacher.id, 'short'),
      400,
      'PASSWORD_POLICY',
    );
    expectError(
      await ctx.resetUserPassword(adminCookie, ctx.fixture.admin.id, 'Admin reset password 2026!'),
      400,
      'CANNOT_RESET_OWN_PASSWORD',
    );
    expectError(
      await ctx.resetUserPassword(adminCookie, 'invalid-id', 'Admin reset password 2026!'),
      400,
      'BAD_REQUEST',
    );
    expectError(
      await ctx.resetUserPassword(adminCookie, randomUUID(), 'Admin reset password 2026!'),
      404,
      'NOT_FOUND',
    );
  });

  it('resets a visible platform-staff target', async () => {
    const adminCookie = await loginAs(ctx.app, ctx.fixture.admin);
    const platformStaff = await ctx.prisma.$transaction((tx) =>
      createTestUser(tx, {
        userType: UserType.PLATFORM_STAFF,
        name: 'Protected Password Target',
        passwordHash: 'test-only-password-hash',
      }),
    );
    ctx.trackUser(platformStaff);
    await ctx
      .resetUserPassword(adminCookie, platformStaff.id, 'New platform password 2026!')
      .expect(204);
  });
});
