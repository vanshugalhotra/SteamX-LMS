/**
 * School routes over HTTP: admin-only access, platform-only create/delete/purge, scope pinning,
 * validation that matches the DB checks, and the lifecycle (status, delete, purge).
 * Purge refusals, rollback and concurrency are covered against PostgreSQL in test/db/schools.db-spec.ts.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PERMISSION } from '../../src/auth/permissions.js';
import type { Env } from '../../src/config/env.schema.js';
import { ContentStatus, SchoolStatus } from '../../src/generated/prisma/client.js';
import type { School } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createTestSchool,
  createTwoSchoolFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { grantPermissions } from '../support/setup/grant-permissions.js';
import { loginAsCookie as loginAs } from '../support/login.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';

type Method = 'get' | 'post' | 'patch' | 'delete';
type RouteCase = [
  label: string,
  method: Method,
  path: (school: School) => string,
  body: (school: School) => object | undefined,
];

const REQUIRED_SCHOOL_FIELDS = {
  name: 'New Academy',
  city: 'Seattle',
  state: 'Washington',
  postalCode: '98101',
  country: 'United States',
};

function newCode(prefix = 'S'): string {
  return `${prefix}${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`;
}

function schoolBody(code: string, fields: Record<string, unknown> = {}) {
  return { code, ...REQUIRED_SCHOOL_FIELDS, ...fields };
}

/** Every school route, for the role sweep. */
const SCHOOL_ROUTES: RouteCase[] = [
  ['POST /schools', 'post', () => '/schools', () => schoolBody(newCode())],
  ['GET /schools', 'get', () => '/schools', () => undefined],
  ['GET /schools/:id', 'get', (s) => `/schools/${s.id}`, () => undefined],
  ['PATCH /schools/:id', 'patch', (s) => `/schools/${s.id}`, () => ({ name: 'Denied' })],
  [
    'PATCH /schools/:id/status',
    'patch',
    (s) => `/schools/${s.id}/status`,
    () => ({ status: SchoolStatus.INACTIVE }),
  ],
  [
    'POST /schools/:id/purge',
    'post',
    (s) => `/schools/${s.id}/purge`,
    (s) => ({ confirmSchoolCode: s.code }),
  ],
  ['DELETE /schools/:id', 'delete', (s) => `/schools/${s.id}`, () => undefined],
];

describe('Schools endpoints (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let adminCookie: string;

  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin = app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', {
      infer: true,
    })[0]!;
    fixture = await createTwoSchoolFixture(prisma);
    adminCookie = await loginAs(app, fixture.admin);
  });

  afterAll(async () => {
    await app?.close();
  });

  function send(
    target: INestApplication<App>,
    cookie: string,
    method: Method,
    path: string,
    body?: object,
  ) {
    const call = request(target.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
    return body === undefined ? call : call.send(body);
  }

  function login(steamxId: string, password: string) {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', origin)
      .send({ steamxId, password });
  }

  async function createInactiveSchool(): Promise<School> {
    const school = await createTestSchool(prisma);
    return prisma.school.update({
      where: { id: school.id },
      data: { status: SchoolStatus.INACTIVE },
    });
  }

  // The access matrix skips /schools, so this is the only check that default roles can't reach them.
  it.each(SCHOOL_ROUTES)(
    'denies %s to default teachers and students with 403 and changes nothing',
    async (_route, method, path, body) => {
      const school = fixture.schoolA.school;
      for (const user of [fixture.schoolA.teacher, fixture.schoolA.student]) {
        const cookie = await loginAs(app, user);
        expectError(
          await send(app, cookie, method, path(school), body(school)),
          403,
          'PERMISSION_REQUIRED',
        );
      }
      await expect(
        prisma.school.findUniqueOrThrow({ where: { id: school.id } }),
      ).resolves.toMatchObject({ name: school.name, status: SchoolStatus.ACTIVE });
    },
  );

  describe('create', () => {
    // The DB CHECKs require an uppercase code and a lowercase email; the API must normalize first.
    it('stores a trimmed, uppercased code and a lowercased contact email', async () => {
      const code = newCode('N');
      const response = await send(
        app,
        adminCookie,
        'post',
        '/schools',
        schoolBody(` ${code.toLowerCase()} `, { contactEmail: '  CONTACT@EXAMPLE.COM ' }),
      ).expect(201);

      expect(response.body).toMatchObject({
        code,
        contactEmail: 'contact@example.com',
        status: SchoolStatus.ACTIVE,
      });
      await expect(
        prisma.school.findUniqueOrThrow({ where: { id: response.body.id as string } }),
      ).resolves.toMatchObject({ code, contactEmail: 'contact@example.com' });
    });

    it('rejects a code that matches an existing school after normalization with 409', async () => {
      const code = newCode('D');
      await send(app, adminCookie, 'post', '/schools', schoolBody(code)).expect(201);

      const duplicate = await send(
        app,
        adminCookie,
        'post',
        '/schools',
        schoolBody(code.toLowerCase()),
      );

      expectError(duplicate, 409, 'SCHOOL_CODE_EXISTS');
      await expect(prisma.school.count({ where: { code } })).resolves.toBe(1);
    });

    it.each(['AB', 'ABCDEFGHIJ-_'])('accepts the boundary-length code %s', async (code) => {
      await send(app, adminCookie, 'post', '/schools', schoolBody(code)).expect(201);
    });

    // Code and blank-name rows mirror the DB CHECKs, so bad input is a 400, never a DB error.
    it.each([
      ['a disallowed character in the code', { code: 'BAD!' }],
      ['a one-character code', { code: 'A' }],
      ['a thirteen-character code', { code: 'A'.repeat(13) }],
      ['a blank name', { name: '   ' }],
      ['an invalid contact email', { contactEmail: 'not-an-email' }],
      ['an unknown field', { schoolId: randomUUID() }],
    ])('rejects a body with %s as VALIDATION_ERROR', async (_case, fields) => {
      const response = await send(
        app,
        adminCookie,
        'post',
        '/schools',
        schoolBody(newCode('V'), fields),
      );

      expectError(response, 400, 'VALIDATION_ERROR');
    });
  });

  describe('update', () => {
    it('trims text, lowercases the contact email and clears nullable fields', async () => {
      const school = await createTestSchool(prisma);

      const response = await send(app, adminCookie, 'patch', `/schools/${school.id}`, {
        name: '  Renamed Academy  ',
        contactEmail: '  OFFICE@EXAMPLE.COM  ',
        contactName: null,
      }).expect(200);

      expect(response.body).toMatchObject({
        id: school.id,
        code: school.code,
        name: 'Renamed Academy',
        contactEmail: 'office@example.com',
        contactName: null,
      });
    });

    it.each([
      ['a code change', { code: 'CHANGED1' }, 'VALIDATION_ERROR'],
      ['an empty body', {}, 'EMPTY_UPDATE'],
      ['a null required field', { name: null }, 'VALIDATION_ERROR'],
      ['a blank required field', { city: '   ' }, 'VALIDATION_ERROR'],
    ])('rejects %s with 400 and leaves the school unchanged', async (_case, body, code) => {
      const school = await createTestSchool(prisma);

      expectError(await send(app, adminCookie, 'patch', `/schools/${school.id}`, body), 400, code);

      await expect(prisma.school.findUniqueOrThrow({ where: { id: school.id } })).resolves.toEqual(
        school,
      );
    });
  });

  describe('status', () => {
    it("rejects the deactivated school's sessions and logins, leaves other schools alone, and reactivation restores login", async () => {
      const target = fixture.schoolB;
      const targetCookie = await loginAs(app, target.teacher);
      const otherCookie = await loginAs(app, fixture.schoolA.teacher);
      try {
        await send(app, adminCookie, 'patch', `/schools/${target.school.id}/status`, {
          status: SchoolStatus.INACTIVE,
        }).expect(200);

        await send(app, targetCookie, 'get', '/auth/me').expect(401);
        await login(target.teacher.steamxId, target.teacher.password).expect(401);
        await send(app, otherCookie, 'get', '/auth/me').expect(200);

        await send(app, adminCookie, 'patch', `/schools/${target.school.id}/status`, {
          status: SchoolStatus.ACTIVE,
        }).expect(200);
        await login(target.teacher.steamxId, target.teacher.password).expect(200);
      } finally {
        await prisma.school.update({
          where: { id: target.school.id },
          data: { status: SchoolStatus.ACTIVE },
        });
      }
    });

    it('returns the school without writing when the requested status is already current', async () => {
      const school = await createTestSchool(prisma);

      const response = await send(app, adminCookie, 'patch', `/schools/${school.id}/status`, {
        status: SchoolStatus.ACTIVE,
      }).expect(200);

      expect(response.body.updatedAt).toBe(school.updatedAt.toISOString());
      await expect(prisma.school.findUniqueOrThrow({ where: { id: school.id } })).resolves.toEqual(
        school,
      );
    });

    it('rejects an unknown status value as VALIDATION_ERROR', async () => {
      const response = await send(
        app,
        adminCookie,
        'patch',
        `/schools/${fixture.schoolA.school.id}/status`,
        { status: 'PAUSED' },
      );

      expectError(response, 400, 'VALIDATION_ERROR');
    });
  });

  describe('list', () => {
    it('filters by status and searches name and code case-insensitively', async () => {
      const prefix = `List-${randomUUID().slice(0, 8)}`;
      const alpha = await createTestSchool(prisma, `${prefix} Alpha`);
      const beta = await createTestSchool(prisma, `${prefix} Beta`);
      const gamma = await createTestSchool(prisma, `${prefix} Gamma`);
      await prisma.school.update({
        where: { id: gamma.id },
        data: { status: SchoolStatus.INACTIVE },
      });
      const ids = (response: request.Response) =>
        response.body.items.map((item: { id: string }) => item.id);

      const byName = await send(app, adminCookie, 'get', `/schools?q=${prefix.toUpperCase()}`);
      const active = await send(
        app,
        adminCookie,
        'get',
        `/schools?q=${prefix}&status=${SchoolStatus.ACTIVE}`,
      );
      const byCode = await send(app, adminCookie, 'get', `/schools?q=${beta.code.toLowerCase()}`);

      expect(ids(byName)).toEqual([alpha.id, beta.id, gamma.id]);
      expect(ids(active)).toEqual([alpha.id, beta.id]);
      expect(ids(byCode)).toEqual([beta.id]);
    });

    it('orders by name then id, so pages stay stable when names tie', async () => {
      const prefix = `Order-${randomUUID().slice(0, 8)}`;
      const first = await createTestSchool(prisma, `${prefix} A`);
      const tied = [
        await createTestSchool(prisma, `${prefix} B`),
        await createTestSchool(prisma, `${prefix} B`),
      ].sort((left, right) => left.id.localeCompare(right.id));

      const page = await send(app, adminCookie, 'get', `/schools?q=${prefix}&page=2&limit=1`);
      const all = await send(app, adminCookie, 'get', `/schools?q=${prefix}`);

      expect(page.body).toMatchObject({
        page: 2,
        limit: 1,
        total: 3,
        items: [{ id: tied[0]!.id }],
      });
      expect(all.body.items.map((item: { id: string }) => item.id)).toEqual([
        first.id,
        tied[0]!.id,
        tied[1]!.id,
      ]);
    });
  });

  describe('delete', () => {
    it('refuses to delete a school with users, subscriptions and deliveries and names every blocker', async () => {
      const schoolId = fixture.schoolA.school.id;
      const course = await prisma.course.create({
        data: { title: `Delete blocker ${randomUUID()}`, status: ContentStatus.ACTIVE },
      });
      await prisma.subscription.create({
        data: {
          schoolId,
          courseId: course.id,
          startDate: new Date('2020-01-01T00:00:00.000Z'),
          endDate: new Date('2099-12-31T00:00:00.000Z'),
          maxDeliveries: 10,
        },
      });
      await prisma.delivery.create({
        data: { schoolId, courseId: course.id, label: 'Blocker', academicYear: '2026-27' },
      });

      const response = await send(app, adminCookie, 'delete', `/schools/${schoolId}`);

      expectError(response, 409, 'RESOURCE_IN_USE');
      expect(response.body.details.blockers).toEqual(['users', 'subscriptions', 'deliveries']);
      await expect(prisma.school.findUnique({ where: { id: schoolId } })).resolves.not.toBeNull();
    });

    it('deletes an unused school with its class sections, and a repeated delete returns 404', async () => {
      const school = await createTestSchool(prisma);
      const section = await prisma.classSection.create({
        data: { schoolId: school.id, className: 'Setup only' },
      });

      await send(app, adminCookie, 'delete', `/schools/${school.id}`).expect(204);

      await expect(prisma.school.findUnique({ where: { id: school.id } })).resolves.toBeNull();
      await expect(
        prisma.classSection.findUnique({ where: { id: section.id } }),
      ).resolves.toBeNull();
      expectError(
        await send(app, adminCookie, 'delete', `/schools/${school.id}`),
        404,
        'NOT_FOUND',
      );
    });
  });

  describe('purge', () => {
    it('refuses a confirmation that differs from the school code, even only in case', async () => {
      const school = await createInactiveSchool();

      const response = await send(app, adminCookie, 'post', `/schools/${school.id}/purge`, {
        confirmSchoolCode: school.code.toLowerCase(),
      });

      expectError(response, 400, 'SCHOOL_CONFIRMATION_MISMATCH');
      await expect(prisma.school.findUnique({ where: { id: school.id } })).resolves.not.toBeNull();
    });

    // Pins the response contract: one count per purged table, keyed by table name.
    it('purges an inactive school, returns per-table counts, and a repeated purge returns 404', async () => {
      const school = await createInactiveSchool();
      const purge = () =>
        send(app, adminCookie, 'post', `/schools/${school.id}/purge`, {
          confirmSchoolCode: school.code,
        });

      const response = await purge().expect(200);

      expect(response.body).toEqual({
        submission_files: 0,
        submission_answers: 0,
        submissions: 0,
        assignment_item_options: 0,
        assignment_items: 0,
        assignments: 0,
        lesson_completions: 0,
        delivery_lesson_releases: 0,
        delivery_lesson_teachings: 0,
        delivery_enrollments: 0,
        delivery_teachers: 0,
        deliveries: 0,
        subscriptions: 0,
        student_profiles: 0,
        teacher_profiles: 0,
        users: 0,
        class_sections: 0,
        schools: 1,
      });
      expectError(await purge(), 404, 'NOT_FOUND');
    });
  });

  // No production role gives school users these permissions; the service and the repository
  // scope must still hold if a grant is ever added.
  describe('when school users hold school permissions', () => {
    let scopedApp: INestApplication<App>;
    let revoke: (() => Promise<void>) | undefined;
    let teacherCookie: string;

    beforeAll(async () => {
      ({ revoke } = await grantPermissions(prisma, 'teacher', [
        PERMISSION.SCHOOL_READ,
        PERMISSION.SCHOOL_MANAGE,
        PERMISSION.SCHOOL_PURGE,
      ]));
      // Grants load at startup, so this second app sees them and the default-role app does not.
      scopedApp = await createTestApp(AppModule);
      teacherCookie = await loginAs(scopedApp, fixture.schoolA.teacher);
    });

    afterAll(async () => {
      await scopedApp?.close();
      await revoke?.();
    });

    it.each<[...RouteCase, string]>([
      [
        'create a school',
        'post',
        () => '/schools',
        () => schoolBody(newCode()),
        'SCHOOL_FORBIDDEN',
      ],
      ['delete its own school', 'delete', (s) => `/schools/${s.id}`, () => undefined, 'FORBIDDEN'],
      [
        'purge its own school',
        'post',
        (s) => `/schools/${s.id}/purge`,
        (s) => ({ confirmSchoolCode: s.code }),
        'FORBIDDEN',
      ],
    ])('refuses to let a school user %s', async (_case, method, path, body, code) => {
      const school = fixture.schoolA.school;
      const schoolsBefore = await prisma.school.count();

      expectError(
        await send(scopedApp, teacherCookie, method, path(school), body(school)),
        403,
        code,
      );

      await expect(prisma.school.count()).resolves.toBe(schoolsBefore);
      await expect(prisma.school.findUnique({ where: { id: school.id } })).resolves.not.toBeNull();
    });

    it.each<RouteCase>([
      ['GET /schools/:id', 'get', (s) => `/schools/${s.id}`, () => undefined],
      ['PATCH /schools/:id', 'patch', (s) => `/schools/${s.id}`, () => ({ name: 'Foreign' })],
      [
        'PATCH /schools/:id/status',
        'patch',
        (s) => `/schools/${s.id}/status`,
        () => ({ status: SchoolStatus.INACTIVE }),
      ],
    ])(
      'answers %s for a foreign school exactly like a missing one and changes nothing',
      async (_route, method, path, body) => {
        const foreign = await prisma.school.findUniqueOrThrow({
          where: { id: fixture.schoolB.school.id },
        });
        const missing = { ...foreign, id: randomUUID() };

        const foreignResponse = await send(
          scopedApp,
          teacherCookie,
          method,
          path(foreign),
          body(foreign),
        );
        const missingResponse = await send(
          scopedApp,
          teacherCookie,
          method,
          path(missing),
          body(missing),
        );

        expectError(foreignResponse, 404, 'NOT_FOUND');
        const { requestId: _foreignRequestId, ...foreignBody } = foreignResponse.body;
        const { requestId: _missingRequestId, ...missingBody } = missingResponse.body;
        expect(foreignBody).toEqual(missingBody);
        await expect(
          prisma.school.findUniqueOrThrow({ where: { id: foreign.id } }),
        ).resolves.toEqual(foreign);
      },
    );

    it("lists only the school user's own school", async () => {
      const response = await send(scopedApp, teacherCookie, 'get', '/schools').expect(200);

      expect(response.body.items.map((item: { id: string }) => item.id)).toEqual([
        fixture.schoolA.school.id,
      ]);
    });
  });
});
