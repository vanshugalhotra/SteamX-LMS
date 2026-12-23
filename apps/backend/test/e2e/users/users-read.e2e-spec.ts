/**
 * GET /users and GET /users/:id: filters, pagination, and the visibility rule that school
 * staff see only themselves and their managed students. Teachers are granted user.* here so the
 * service-level scope is exercised even though the seeded role lacks those permissions.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { UserStatus } from '../../../src/generated/prisma/client.js';
import { loginAsCookie as loginAs } from '../../support/login.js';
import { expectError } from '../../support/expect-error.js';
import { startUsersE2e, type CreatedUser, type UsersE2eContext } from '../../support/users-e2e.js';

const ids = (response: { body: { items: { id: string }[] } }) =>
  response.body.items.map((user) => user.id);

describe('User read endpoints (e2e)', () => {
  let ctx: UsersE2eContext;
  beforeAll(async () => {
    ctx = await startUsersE2e();
  });
  afterAll(async () => ctx?.close());

  it('lets platform staff list users of every school and narrow the list to one school', async () => {
    const cookie = await ctx.adminCookie();

    const all = await ctx.listUsers(cookie, { limit: 100 }).expect(200);
    const schoolA = await ctx
      .listUsers(cookie, { schoolId: ctx.fixture.schoolA.school.id, limit: 100 })
      .expect(200);

    expect(ids(all)).toEqual(
      expect.arrayContaining([ctx.fixture.schoolA.teacher.id, ctx.fixture.schoolB.teacher.id]),
    );
    expect(ids(schoolA)).toContain(ctx.fixture.schoolA.teacher.id);
    expect(ids(schoolA)).not.toContain(ctx.fixture.schoolB.teacher.id);
  });

  describe('filters', () => {
    const prefix = `Read${randomUUID().slice(0, 8)}`;
    let teacher: CreatedUser;
    let student: CreatedUser;

    beforeAll(async () => {
      teacher = await ctx.newTeacher({
        name: `${prefix} Teacher`,
        email: `${prefix.toLowerCase()}@mailtest.example`,
      });
      student = await ctx.newStudent({ name: `${prefix} Student` });
      await ctx.prisma.user.update({
        where: { id: teacher.id },
        data: { status: UserStatus.INACTIVE },
      });
    });

    it.each([
      ['role', () => ({ role: 'student', q: prefix }), () => [student.id]],
      ['status', () => ({ status: UserStatus.INACTIVE, q: prefix }), () => [teacher.id]],
      [
        'case-insensitive name',
        () => ({ q: `${prefix.toLowerCase()} teacher` }),
        () => [teacher.id],
      ],
      ['partial SteamX ID', () => ({ q: student.steamxId.toLowerCase() }), () => [student.id]],
      ['partial email', () => ({ q: 'MAILTEST' }), () => [teacher.id]],
    ])('filters by %s', async (_case, query, expected) => {
      const response = await ctx.listUsers(await ctx.adminCookie(), query()).expect(200);
      expect(ids(response)).toEqual(expected());
    });
  });

  it('pages by name with defaults and returns an empty page beyond the last one', async () => {
    const prefix = `Page${randomUUID().slice(0, 8)}`;
    const first = await ctx.newTeacher({ name: `${prefix} A` });
    const second = await ctx.newTeacher({ name: `${prefix} B` });
    const cookie = await ctx.adminCookie();

    const defaults = await ctx.listUsers(cookie, { q: prefix }).expect(200);
    const beyond = await ctx.listUsers(cookie, { q: prefix, page: 3, limit: 1 }).expect(200);

    expect(defaults.body).toMatchObject({ page: 1, limit: 20, total: 2 });
    expect(ids(defaults)).toEqual([first.id, second.id]);
    expect(beyond.body).toMatchObject({ page: 3, total: 2, items: [] });
  });

  it('lists mustChangePassword so admins can see who still has a temporary password', async () => {
    const prefix = `Temp${randomUUID().slice(0, 8)}`;
    const temporary = await ctx.newStudent({ name: `${prefix} A` });
    const changed = await ctx.newStudent({ name: `${prefix} B` });
    await ctx.prisma.user.update({
      where: { id: changed.id },
      data: { mustChangePassword: false },
    });

    const response = await ctx.listUsers(await ctx.adminCookie(), { q: prefix }).expect(200);

    expect(response.body.items).toMatchObject([
      { id: temporary.id, mustChangePassword: true },
      { id: changed.id, mustChangePassword: false },
    ]);
  });

  it('shows school staff only themselves, even when a search or school filter targets others', async () => {
    const cookie = await loginAs(ctx.app, ctx.fixture.schoolA.teacher);
    const unmanaged = ctx.fixture.schoolA.student;

    expect(ids(await ctx.listUsers(cookie).expect(200))).toEqual([ctx.fixture.schoolA.teacher.id]);
    // A search must narrow visibility, never replace it.
    expect(ids(await ctx.listUsers(cookie, { q: unmanaged.steamxId }).expect(200))).toEqual([]);
    expectError(await ctx.getUser(cookie, unmanaged.id), 404, 'NOT_FOUND');
    expectError(
      await ctx.listUsers(cookie, { schoolId: ctx.fixture.schoolB.school.id }),
      404,
      'NOT_FOUND',
    );
  });

  describe('target lookup', () => {
    const routes = [
      ['GET /users/:id', (cookie: string, id: string) => ctx.getUser(cookie, id)],
      [
        'PATCH /users/:id',
        (cookie: string, id: string) => ctx.updateUser(cookie, id, { name: 'X' }),
      ],
      [
        'PATCH /users/:id/status',
        (cookie: string, id: string) => ctx.updateUserStatus(cookie, id, UserStatus.INACTIVE),
      ],
      [
        'PATCH /users/:id/steamx-id',
        (cookie: string, id: string) =>
          ctx.renameSteamxId(cookie, id, `${ctx.fixture.schoolB.school.code}-FOREIGN001`),
      ],
      [
        'POST /users/:id/reset-password',
        (cookie: string, id: string) => ctx.resetUserPassword(cookie, id, 'Foreign reset 2026!'),
      ],
    ] as const;

    it.each(routes)(
      'answers %s for a user of another school exactly as for a missing user',
      async (_route, call) => {
        const cookie = await loginAs(ctx.app, ctx.fixture.schoolA.teacher);

        const foreign = await call(cookie, ctx.fixture.schoolB.teacher.id);
        const missing = await call(cookie, randomUUID());

        expectError(foreign, 404, 'NOT_FOUND');
        expect({ ...foreign.body, requestId: undefined }).toEqual({
          ...missing.body,
          requestId: undefined,
        });
      },
    );
  });

  it.each<Record<string, string | number>>([
    { schoolId: 'invalid-id' },
    { role: 'unknown' },
    { status: 'UNKNOWN' },
    { page: 0 },
    { limit: 101 },
    { q: 'q'.repeat(101) },
  ])('rejects the list query %o', async (query) => {
    expectError(await ctx.listUsers(await ctx.adminCookie(), query), 400, 'VALIDATION_ERROR');
  });
});
