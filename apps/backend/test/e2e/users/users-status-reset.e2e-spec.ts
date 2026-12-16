/**
 * PATCH /users/:id/status and POST /users/:id/reset-password: immediate session effects,
 * self-protection, and the rule that the platform always keeps one active admin.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { UserStatus } from '../../../src/generated/prisma/client.js';
import { API_ERROR } from '../../../src/common/errors/api-errors.js';
import { UsersRepository } from '../../../src/users/users.repository.js';
import { TENANCY_TEST_PASSWORD } from '../../support/factories/fixtures.js';
import { loginAsCookie as loginAs } from '../../support/login.js';
import { expectError } from '../../support/expect-error.js';
import { startUsersE2e, type UsersE2eContext } from '../../support/users-e2e.js';

const RESET_PASSWORD = 'Administrator reset password 2026!';

describe('User status and password reset endpoints (e2e)', () => {
  let ctx: UsersE2eContext;
  beforeAll(async () => {
    ctx = await startUsersE2e();
  });
  afterEach(() => vi.useRealTimers());
  afterAll(async () => ctx?.close());

  const login = (steamxId: string, password: string) =>
    request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ctx.origin)
      .send({ steamxId, password });

  it('deactivation rejects the user’s existing session and new logins immediately', async () => {
    const target = await ctx.newTeacher();
    const targetCookie = await ctx.loginAsNew(target);

    const response = await ctx
      .updateUserStatus(await ctx.adminCookie(), target.id, UserStatus.INACTIVE)
      .expect(200);

    expect(response.body.status).toBe(UserStatus.INACTIVE);
    expectError(await ctx.getUser(targetCookie, target.id), 401, 'AUTHENTICATION_FAILED');
    expectError(await login(target.steamxId, TENANCY_TEST_PASSWORD), 401, 'AUTHENTICATION_FAILED');
  });

  it('reactivation restores the user’s existing session', async () => {
    const target = await ctx.newTeacher();
    const targetCookie = await ctx.loginAsNew(target);
    const adminCookie = await ctx.adminCookie();
    await ctx.updateUserStatus(adminCookie, target.id, UserStatus.INACTIVE).expect(200);

    await ctx.updateUserStatus(adminCookie, target.id, UserStatus.ACTIVE).expect(200);

    await ctx.getUser(targetCookie, target.id).expect(200);
  });

  it.each([
    [
      'deactivate',
      (cookie: string, id: string) => ctx.updateUserStatus(cookie, id, UserStatus.INACTIVE),
      'CANNOT_DEACTIVATE_SELF',
    ],
    [
      'reset the password of',
      (cookie: string, id: string) => ctx.resetUserPassword(cookie, id, RESET_PASSWORD),
      'CANNOT_RESET_OWN_PASSWORD',
    ],
    ['delete', (cookie: string, id: string) => ctx.deleteUser(cookie, id), 'CANNOT_DELETE_SELF'],
  ] as const)('rejects an admin trying to %s their own account', async (_action, call, code) => {
    expectError(await call(await ctx.adminCookie(), ctx.fixture.admin.id), 400, code);
    await expect(
      ctx.prisma.user.findUniqueOrThrow({
        where: { id: ctx.fixture.admin.id },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: UserStatus.ACTIVE });
  });

  it('keeps one active admin when two admins deactivate each other at the same time', async () => {
    const other = await ctx.newAdmin();
    const adminCookie = await ctx.adminCookie();
    const otherCookie = await loginAs(ctx.app, other);

    await ctx.withOnlyActiveAdmins([ctx.fixture.admin.id, other.id], async () => {
      const responses = await Promise.all([
        ctx.updateUserStatus(adminCookie, other.id, UserStatus.INACTIVE),
        ctx.updateUserStatus(otherCookie, ctx.fixture.admin.id, UserStatus.INACTIVE),
      ]);

      // The loser is either blocked by the guard (409) or already signed out by the winner (401).
      expect(responses.filter((response) => response.status === 200)).toHaveLength(1);
      const loser = responses.find((response) => response.status !== 200);
      expect(loser?.status === 401 || loser?.body.code === 'LAST_ADMIN_CANNOT_BE_DEACTIVATED').toBe(
        true,
      );
      await expect(
        ctx.prisma.user.count({
          where: { id: { in: [ctx.fixture.admin.id, other.id] }, status: UserStatus.ACTIVE },
        }),
      ).resolves.toBe(1);
    });
  });

  // Over HTTP the self-check hides this branch; the repository is where the rule is enforced.
  it('refuses to deactivate the last active admin', async () => {
    const users = ctx.app.get(UsersRepository);
    const admin = ctx.fixture.admin.id;

    await ctx.withOnlyActiveAdmins([admin], async () => {
      await expect(
        users.updateStatus(admin, { id: admin }, UserStatus.INACTIVE),
      ).rejects.toMatchObject({ response: API_ERROR.LAST_ADMIN_CANNOT_BE_DEACTIVATED });
      await expect(
        ctx.prisma.user.findUniqueOrThrow({ where: { id: admin }, select: { status: true } }),
      ).resolves.toEqual({ status: UserStatus.ACTIVE });
    });
  });

  it('a password reset revokes existing sessions, replaces the password and forces a change', async () => {
    const target = await ctx.newTeacher();
    const oldCookie = await ctx.loginAsNew(target);
    // Session revocation compares whole-second token times with passwordChangedAt.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 2_000);

    await ctx.resetUserPassword(await ctx.adminCookie(), target.id, RESET_PASSWORD).expect(204);

    expectError(await ctx.getUser(oldCookie, target.id), 401, 'AUTHENTICATION_FAILED');
    expectError(await login(target.steamxId, TENANCY_TEST_PASSWORD), 401, 'AUTHENTICATION_FAILED');
    const fresh = await login(target.steamxId, RESET_PASSWORD).expect(200);
    expect(fresh.body.mustChangePassword).toBe(true);
  });

  it('rejects a reset password that violates the password policy', async () => {
    const target = await ctx.newTeacher();
    expectError(
      await ctx.resetUserPassword(await ctx.adminCookie(), target.id, 'short'),
      400,
      'PASSWORD_POLICY',
    );
  });

  it.each([{}, { status: 'BAD' }, { status: UserStatus.INACTIVE, extra: true }])(
    'rejects the invalid status body %o',
    async (body) => {
      const target = await ctx.newTeacher();
      const response = await request(ctx.app.getHttpServer())
        .patch(`/api/v1/users/${target.id}/status`)
        .set('Origin', ctx.origin)
        .set('Cookie', await ctx.adminCookie())
        .send(body);
      expectError(response, 400, 'VALIDATION_ERROR');
    },
  );
});
