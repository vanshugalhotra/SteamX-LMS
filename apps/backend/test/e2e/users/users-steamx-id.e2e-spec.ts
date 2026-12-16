/**
 * PATCH /users/:id/steamx-id: the only way to change a login ID. School users keep their school
 * prefix, IDs stay unique, and the login moves to the new ID without ending the current session.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { TENANCY_TEST_PASSWORD } from '../../support/factories/fixtures.js';
import { expectError } from '../../support/expect-error.js';
import { startUsersE2e, type UsersE2eContext } from '../../support/users-e2e.js';

describe('User SteamX ID rename endpoint (e2e)', () => {
  let ctx: UsersE2eContext;
  beforeAll(async () => {
    ctx = await startUsersE2e();
  });
  afterAll(async () => ctx?.close());

  const rename = async (id: string, steamxId: unknown) =>
    request(ctx.app.getHttpServer())
      .patch(`/api/v1/users/${id}/steamx-id`)
      .set('Origin', ctx.origin)
      .set('Cookie', await ctx.adminCookie())
      .send({ steamxId });
  const login = (steamxId: string) =>
    request(ctx.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', ctx.origin)
      .send({ steamxId, password: TENANCY_TEST_PASSWORD });

  it('moves the login to the normalized new ID and keeps the current session valid', async () => {
    const target = await ctx.newTeacher();
    const session = await ctx.loginAsNew(target);
    const renamedId = `${ctx.fixture.schoolA.school.code}-RENAMED001`;

    const response = await rename(target.id, ` ${renamedId.toLowerCase()} `);

    expect(response.status).toBe(200);
    expect(response.body.steamxId).toBe(renamedId);
    await ctx.getUser(session, target.id).expect(200);
    expectError(await login(target.steamxId), 401, 'AUTHENTICATION_FAILED');
    await login(renamedId).expect(200);
  });

  it('renames a platform admin to a free-form ID', async () => {
    const admin = await ctx.newAdmin();

    const response = await rename(admin.id, 'ADMIN_RENAMED_2026');

    expect(response.status).toBe(200);
    expect(response.body.steamxId).toBe('ADMIN_RENAMED_2026');
  });

  it.each([
    ['another school’s prefix', () => `${ctx.fixture.schoolB.school.code}-VALID001`],
    ['a name part that is too short', () => `${ctx.fixture.schoolA.school.code}-BAD1`],
    ['a name part that is too long', () => `${ctx.fixture.schoolA.school.code}-TOOLONGNAME001`],
  ])('rejects a school user ID with %s', async (_case, steamxId) => {
    const target = await ctx.newTeacher();

    expectError(await rename(target.id, steamxId()), 400, 'INVALID_STEAMX_ID');
  });

  it('rejects an ID that another user already has', async () => {
    const target = await ctx.newTeacher();
    const other = await ctx.newTeacher();

    expectError(await rename(target.id, other.steamxId), 409, 'STEAMX_ID_TAKEN');
  });

  it('returns the user unchanged when the current ID is submitted again', async () => {
    const target = await ctx.newTeacher();

    const response = await rename(target.id, target.steamxId);

    expect(response.status).toBe(200);
    expect(response.body.steamxId).toBe(target.steamxId);
  });

  it.each(['', 4, 'X'.repeat(33)])('rejects the malformed ID %o', async (steamxId) => {
    const target = await ctx.newTeacher();

    expectError(await rename(target.id, steamxId), 400, 'VALIDATION_ERROR');
  });
});
