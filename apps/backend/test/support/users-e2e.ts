import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PERMISSION } from '../../src/auth/permissions.js';
import type { Env } from '../../src/config/env.schema.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import { PrismaClient, UserStatus, UserType } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  TENANCY_TEST_PASSWORD,
  createTestUser,
  createTwoSchoolFixture,
  type TestUserFixture,
  type TwoSchoolFixture,
} from './factories/fixtures.js';
import { createTestApp } from './create-test-app.js';
import { loginAsCookie } from './login.js';
import { cleanupFixtures } from './setup/cleanup.js';
import { grantPermissions } from './setup/grant-permissions.js';

export type UsersE2eContext = {
  app: INestApplication<App>;
  prisma: PrismaService;
  setupClient: PrismaClient;
  fixture: TwoSchoolFixture;
  origin: string;
  createdUserIds: string[];
  createdClassSectionIds: string[];
  close: () => Promise<void>;
  createAdmin: (cookie: string, body: object) => request.Test;
  createTeacher: (cookie: string, body: object) => request.Test;
  createStudent: (cookie: string, body: object) => request.Test;
  listUsers: (cookie: string, query?: Record<string, string | number>) => request.Test;
  getUser: (cookie: string, id: string) => request.Test;
  updateUser: (cookie: string, id: string, body: object) => request.Test;
  updateUserStatus: (cookie: string, id: string, status: UserStatus) => request.Test;
  renameSteamxId: (cookie: string, id: string, steamxId: string) => request.Test;
  resetUserPassword: (cookie: string, id: string, newPassword: string) => request.Test;
  deleteUser: (cookie: string, id: string) => request.Test;
  trackUser: <T extends { id: string }>(user: T) => T;
  /** Fixture admin's session, created once per file. */
  adminCookie: () => Promise<string>;
  /** Creates a school-A teacher through the API as the fixture admin. */
  newTeacher: (fields?: Record<string, unknown>) => Promise<CreatedUser>;
  /** Creates a school-A student through the API as the fixture admin. */
  newStudent: (fields?: Record<string, unknown>) => Promise<CreatedUser>;
  /** Inserts an active platform admin who can log in with TENANCY_TEST_PASSWORD. */
  newAdmin: (status?: UserStatus) => Promise<TestUserFixture>;
  /** Logs in as a user created by newTeacher/newStudent/newAdmin, past the forced password change. */
  loginAsNew: (user: { id: string; steamxId: string }) => Promise<string>;
  /**
   * Leaves only the given admins active while `run` executes, then reactivates every admin it
   * touched. Makes last-active-admin checks independent of admins other tests created.
   */
  withOnlyActiveAdmins: (adminIds: string[], run: () => Promise<void>) => Promise<void>;
};

export type CreatedUser = {
  id: string;
  steamxId: string;
  name: string;
  email: string | null;
  schoolId: string | null;
  userType: UserType;
  status: UserStatus;
  mustChangePassword: boolean;
  createdAt: string;
  profile: Record<string, unknown> | null;
};

export async function startUsersE2e(): Promise<UsersE2eContext> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('Users e2e tests require DATABASE_URL.');
  }

  const setupPool = new Pool({ connectionString: databaseUrl });
  const setupClient = new PrismaClient({ adapter: new PrismaPg(setupPool) });
  await setupClient.$connect();
  const grant = await grantPermissions(setupClient, 'teacher', [
    PERMISSION.USER_READ,
    PERMISSION.USER_STEAMX_ID_UPDATE,
    PERMISSION.USER_UPDATE,
    PERMISSION.USER_DEACTIVATE,
  ]);

  const app = (await createTestApp(AppModule)) as INestApplication<App>;
  const prisma = app.get(PrismaService);
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const origin = config.get('CORS_ORIGINS', { infer: true })[0] ?? '';
  if (!origin) {
    throw new Error('Users e2e tests require a configured CORS_ORIGINS entry.');
  }
  const fixture = await createTwoSchoolFixture(prisma);
  const createdUserIds: string[] = [];
  const createdClassSectionIds: string[] = [];

  const get = (route: string, cookie: string) =>
    request(app.getHttpServer()).get(route).set('Cookie', cookie);
  const patch = (route: string, cookie: string) =>
    request(app.getHttpServer()).patch(route).set('Origin', origin).set('Cookie', cookie);
  const post = (route: string, cookie: string) =>
    request(app.getHttpServer()).post(route).set('Origin', origin).set('Cookie', cookie);

  let adminSession: string | undefined;
  const adminCookie = async () => (adminSession ??= await loginAsCookie(app, fixture.admin));
  const created = async (response: request.Test): Promise<CreatedUser> => {
    const body = (await response.expect(201)).body as CreatedUser;
    createdUserIds.push(body.id);
    return body;
  };
  let passwordHash: Promise<string> | undefined;

  return {
    app,
    prisma,
    setupClient,
    fixture,
    origin,
    createdUserIds,
    createdClassSectionIds,
    trackUser<T extends { id: string }>(user: T): T {
      createdUserIds.push(user.id);
      return user;
    },
    createAdmin: (cookie, body) => post('/api/v1/users/admins', cookie).send(body),
    createTeacher: (cookie, body) => post('/api/v1/users/teachers', cookie).send(body),
    createStudent: (cookie, body) => post('/api/v1/users/students', cookie).send(body),
    listUsers: (cookie, query = {}) => get('/api/v1/users', cookie).query(query),
    getUser: (cookie, id) => get(`/api/v1/users/${id}`, cookie),
    updateUser: (cookie, id, body) => patch(`/api/v1/users/${id}`, cookie).send(body),
    updateUserStatus: (cookie, id, status) =>
      patch(`/api/v1/users/${id}/status`, cookie).send({ status }),
    renameSteamxId: (cookie, id, steamxId) =>
      patch(`/api/v1/users/${id}/steamx-id`, cookie).send({ steamxId }),
    resetUserPassword: (cookie, id, newPassword) =>
      post(`/api/v1/users/${id}/reset-password`, cookie).send({ newPassword }),
    deleteUser: (cookie, id) =>
      request(app.getHttpServer())
        .delete(`/api/v1/users/${id}`)
        .set('Origin', origin)
        .set('Cookie', cookie),
    adminCookie,
    newTeacher: async (fields = {}) =>
      created(
        post('/api/v1/users/teachers', await adminCookie()).send(
          createTeacherBody(fixture.schoolA.school.id, 'Seeded Teacher', fields),
        ),
      ),
    newStudent: async (fields = {}) =>
      created(
        post('/api/v1/users/students', await adminCookie()).send(
          createStudentBody(
            fixture.schoolA.school.id,
            fixture.schoolA.section.id,
            'Seeded Student',
            fields,
          ),
        ),
      ),
    async newAdmin(status = UserStatus.ACTIVE) {
      const hash = await (passwordHash ??= new PasswordService().hash(TENANCY_TEST_PASSWORD));
      const admin = await prisma.$transaction((tx) =>
        createTestUser(tx, {
          userType: UserType.PLATFORM_STAFF,
          name: 'Seeded Admin',
          passwordHash: hash,
          status,
        }),
      );
      createdUserIds.push(admin.id);
      return { ...admin, password: TENANCY_TEST_PASSWORD };
    },
    async loginAsNew(user) {
      await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: false } });
      return loginAsCookie(app, { steamxId: user.steamxId, password: TENANCY_TEST_PASSWORD });
    },
    async withOnlyActiveAdmins(adminIds, run) {
      const parked = await prisma.user.findMany({
        where: {
          userType: UserType.PLATFORM_STAFF,
          status: UserStatus.ACTIVE,
          id: { notIn: adminIds },
        },
        select: { id: true },
      });
      const parkedIds = parked.map((user) => user.id);
      await prisma.user.updateMany({
        where: { id: { in: parkedIds } },
        data: { status: UserStatus.INACTIVE },
      });
      try {
        await run();
      } finally {
        await prisma.user.updateMany({
          where: { id: { in: [...parkedIds, ...adminIds] } },
          data: { status: UserStatus.ACTIVE },
        });
      }
    },
    async close() {
      await cleanupFixtures(
        prisma,
        [
          fixture.admin.id,
          fixture.schoolA.teacher.id,
          fixture.schoolA.student.id,
          fixture.schoolB.teacher.id,
          fixture.schoolB.student.id,
          ...createdUserIds,
        ],
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id, ...createdClassSectionIds],
      );
      await app.close();
      await grant.revoke();
      await setupClient.$disconnect();
      await setupPool.end();
    },
  };
}

export function createTeacherBody(
  schoolId: string,
  name = 'Created Teacher',
  fields: Record<string, unknown> = {},
) {
  return { name, password: TENANCY_TEST_PASSWORD, schoolId, ...fields };
}

export function createStudentBody(
  schoolId: string,
  classSectionId: string,
  name = 'Created Student',
  fields: Record<string, unknown> = {},
) {
  return { name, password: TENANCY_TEST_PASSWORD, schoolId, classSectionId, ...fields };
}
