/**
 * Access boundary for every curriculum route: 401 without a session, 403 for school roles even when
 * they hold curriculum permissions (assertPlatformStaff), then 400 for a malformed ID and 404 for an
 * unknown one. These routes are outside the access matrix (NO_RECORD_SCOPE), so this is their only guard.
 */
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PERMISSION } from '../../src/auth/permissions.js';
import type { Env } from '../../src/config/env.schema.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestApp } from '../support/create-test-app.js';
import { createTwoSchoolFixture, type TwoSchoolFixture } from '../support/factories/fixtures.js';
import { createTestCurriculumLesson } from '../support/factories/curriculum.js';
import { grantPermissions } from '../support/setup/grant-permissions.js';
import { loginAsCookie } from '../support/login.js';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Ids = { course: string; module: string; lesson: string };
type Route = {
  method: Method;
  path: (ids: Ids) => string;
  body?: object;
  /** The ID key the route reads from its path; absent for routes without a path ID. */
  idParam?: keyof Ids;
};

const ROUTES: Route[] = [
  { method: 'post', path: () => '/courses', body: { title: 'Denied' } },
  { method: 'get', path: () => '/courses' },
  { method: 'get', path: (ids) => `/courses/${ids.course}`, idParam: 'course' },
  {
    method: 'patch',
    path: (ids) => `/courses/${ids.course}`,
    body: { title: 'Denied' },
    idParam: 'course',
  },
  {
    method: 'patch',
    path: (ids) => `/courses/${ids.course}/status`,
    body: { status: 'ACTIVE' },
    idParam: 'course',
  },
  { method: 'delete', path: (ids) => `/courses/${ids.course}`, idParam: 'course' },
  { method: 'get', path: (ids) => `/courses/${ids.course}/outline`, idParam: 'course' },
  {
    method: 'post',
    path: (ids) => `/courses/${ids.course}/modules`,
    body: { title: 'Denied' },
    idParam: 'course',
  },
  { method: 'get', path: (ids) => `/courses/${ids.course}/modules`, idParam: 'course' },
  {
    method: 'put',
    path: (ids) => `/courses/${ids.course}/modules/order`,
    body: { moduleIds: [] },
    idParam: 'course',
  },
  { method: 'get', path: (ids) => `/modules/${ids.module}`, idParam: 'module' },
  {
    method: 'patch',
    path: (ids) => `/modules/${ids.module}`,
    body: { title: 'Denied' },
    idParam: 'module',
  },
  {
    method: 'patch',
    path: (ids) => `/modules/${ids.module}/status`,
    body: { status: 'ACTIVE' },
    idParam: 'module',
  },
  { method: 'delete', path: (ids) => `/modules/${ids.module}`, idParam: 'module' },
  {
    method: 'post',
    path: (ids) => `/modules/${ids.module}/lessons`,
    body: { title: 'Denied' },
    idParam: 'module',
  },
  { method: 'get', path: (ids) => `/modules/${ids.module}/lessons`, idParam: 'module' },
  {
    method: 'put',
    path: (ids) => `/modules/${ids.module}/lessons/order`,
    body: { lessonIds: [] },
    idParam: 'module',
  },
  { method: 'get', path: (ids) => `/lessons/${ids.lesson}`, idParam: 'lesson' },
  {
    method: 'post',
    path: (ids) => `/lessons/${ids.lesson}/copy`,
    body: { moduleId: randomUUID() },
    idParam: 'lesson',
  },
  {
    method: 'patch',
    path: (ids) => `/lessons/${ids.lesson}`,
    body: { title: 'Denied' },
    idParam: 'lesson',
  },
  {
    method: 'patch',
    path: (ids) => `/lessons/${ids.lesson}/status`,
    body: { status: 'ACTIVE' },
    idParam: 'lesson',
  },
  { method: 'delete', path: (ids) => `/lessons/${ids.lesson}`, idParam: 'lesson' },
  { method: 'get', path: (ids) => `/lessons/${ids.lesson}/content`, idParam: 'lesson' },
  {
    method: 'put',
    path: (ids) => `/lessons/${ids.lesson}/content`,
    body: { expectedVersion: 0, blocks: [] },
    idParam: 'lesson',
  },
];

const routeName = (route: Route) => `${route.method.toUpperCase()} ${route.path(PLACEHOLDER_IDS)}`;
const PLACEHOLDER_IDS: Ids = { course: ':id', module: ':id', lesson: ':id' };
const ROUTES_WITH_ID = ROUTES.filter((route) => route.idParam !== undefined);

describe('Curriculum route access (e2e)', () => {
  let app: INestApplication<App>;
  let setupPool: Pool;
  let setupClient: PrismaClient;
  let origin: string;
  let fixture: TwoSchoolFixture;
  let ids: Ids;
  let adminCookie: string;
  let schoolCookies: Array<[string, string]>;
  const revokes: Array<() => Promise<void>> = [];

  beforeAll(async () => {
    setupPool = new Pool({ connectionString: process.env.DATABASE_URL });
    setupClient = new PrismaClient({ adapter: new PrismaPg(setupPool) });
    // Grants load once at app start, so they must exist before the app is created.
    const curriculum = [PERMISSION.CURRICULUM_READ, PERMISSION.CURRICULUM_WRITE];
    for (const role of ['teacher', 'student']) {
      revokes.push((await grantPermissions(setupClient, role, curriculum)).revoke);
    }

    app = await createTestApp(AppModule);
    origin = app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', {
      infer: true,
    })[0]!;
    const prisma = app.get(PrismaService);
    fixture = await createTwoSchoolFixture(prisma);
    const seeded = await createTestCurriculumLesson(prisma);
    ids = { course: seeded.courseId, module: seeded.moduleId, lesson: seeded.lessonId };
    adminCookie = await loginAsCookie(app, fixture.admin);
    schoolCookies = [
      ['teacher', await loginAsCookie(app, fixture.schoolA.teacher)],
      ['student', await loginAsCookie(app, fixture.schoolA.student)],
    ];
  });

  // The database is reset per file; only the role grants live outside it.
  afterAll(async () => {
    await app?.close();
    for (const revoke of revokes) {
      await revoke();
    }
    await setupClient?.$disconnect();
    await setupPool?.end();
  });

  function send(route: Route, routeIds: Ids, cookie?: string) {
    const call = request(app.getHttpServer())
      [route.method](`/api/v1${route.path(routeIds)}`)
      .set('Origin', origin);
    if (cookie) {
      call.set('Cookie', cookie);
    }
    return route.body ? call.send(route.body) : call;
  }

  it.each(ROUTES.map((route) => [routeName(route), route] as const))(
    '%s returns 401 without a session',
    async (_name, route) => {
      await send(route, ids).expect(401);
    },
  );

  it.each(ROUTES.map((route) => [routeName(route), route] as const))(
    '%s returns 403 to teachers and students that hold curriculum permissions',
    async (_name, route) => {
      for (const [role, cookie] of schoolCookies) {
        const response = await send(route, ids, cookie);
        expect(response.status, role).toBe(403);
        expect(response.body.code, role).toBe('FORBIDDEN');
      }
    },
  );

  it.each(ROUTES_WITH_ID.map((route) => [routeName(route), route] as const))(
    '%s returns 400 for a malformed ID and 404 for an unknown ID without internals',
    async (_name, route) => {
      const key = route.idParam!;
      const malformed = await send(route, { ...ids, [key]: 'not-a-uuid' }, adminCookie);
      expect(malformed.status).toBe(400);
      expect(malformed.body.code).toBe('BAD_REQUEST');

      const unknown = await send(route, { ...ids, [key]: randomUUID() }, adminCookie);
      expect(unknown.status).toBe(404);
      expect(unknown.body.code).toBe('NOT_FOUND');
      expect(unknown.body).toHaveProperty('requestId');
      expect(JSON.stringify(unknown.body)).not.toMatch(/node_modules|PrismaClient|at \w+\s*\(/);
    },
  );
});
