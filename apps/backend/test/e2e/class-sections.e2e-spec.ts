/**
 * Class-section routes over HTTP: create/update/delete rules, DB-constraint mapping, list search,
 * and school scope for school users who can manage sections.
 * The default role grid (admin/teacher/student, own vs other school) lives in the access matrix.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PERMISSION } from '../../src/auth/permissions.js';
import type { Env } from '../../src/config/env.schema.js';
import { SchoolStatus } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createTestClassSection,
  createTestSchool,
  createTwoSchoolFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { grantPermissions } from '../support/setup/grant-permissions.js';
import { loginAsCookie as loginAs } from '../support/login.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';

type Method = 'get' | 'post' | 'patch' | 'delete';

function uniqueName(label: string): string {
  return `${label}-${randomUUID().slice(0, 8)}`;
}

describe('Class sections endpoints (e2e)', () => {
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

  function createSection(schoolId: string, className: string, sectionName: string) {
    return prisma.classSection.create({ data: { schoolId, className, sectionName } });
  }

  describe('create', () => {
    it('stores trimmed names and defaults the section name to "All"', async () => {
      const className = uniqueName('Grade');
      const schoolId = fixture.schoolA.school.id;

      const defaulted = await send(app, adminCookie, 'post', '/class-sections', {
        schoolId,
        className: `  ${className}  `,
      }).expect(201);
      const named = await send(app, adminCookie, 'post', '/class-sections', {
        schoolId,
        className,
        sectionName: ' B ',
      }).expect(201);

      expect(defaulted.body).toMatchObject({ schoolId, className, sectionName: 'All' });
      expect(named.body).toMatchObject({ schoolId, className, sectionName: 'B' });
    });

    it('rejects a class and section that already exist in the school, ignoring case, but accepts them in another school', async () => {
      const className = uniqueName('Dup');
      await createSection(fixture.schoolA.school.id, className, 'A');

      const duplicate = await send(app, adminCookie, 'post', '/class-sections', {
        schoolId: fixture.schoolA.school.id,
        className: className.toUpperCase(),
        sectionName: 'a',
      });
      const otherSchool = await send(app, adminCookie, 'post', '/class-sections', {
        schoolId: fixture.schoolB.school.id,
        className,
        sectionName: 'A',
      });

      expectError(duplicate, 409, 'CLASS_SECTION_EXISTS');
      expect(otherSchool.status).toBe(201);
    });

    it.each([
      ['no schoolId from platform staff', 'none', 400, 'SCHOOL_REQUIRED'],
      ['an unknown school', 'unknown', 404, 'NOT_FOUND'],
      ['an inactive school', 'inactive', 409, 'SCHOOL_INACTIVE'],
    ] as const)('refuses a section for %s', async (_case, target, status, code) => {
      const className = uniqueName('Refused');
      let schoolId: string | undefined;
      if (target === 'unknown') {
        schoolId = randomUUID();
      } else if (target === 'inactive') {
        const school = await createTestSchool(prisma);
        await prisma.school.update({
          where: { id: school.id },
          data: { status: SchoolStatus.INACTIVE },
        });
        schoolId = school.id;
      }

      const response = await send(app, adminCookie, 'post', '/class-sections', {
        className,
        ...(schoolId === undefined ? {} : { schoolId }),
      });

      expectError(response, status, code);
      await expect(prisma.classSection.count({ where: { className } })).resolves.toBe(0);
    });

    // A null sectionName must be a 400, not a NOT NULL violation from the database.
    it.each([
      ['a missing className', {}],
      ['a blank className', { className: '   ' }],
      ['a blank sectionName', { className: 'Valid', sectionName: '   ' }],
      ['a null sectionName', { className: 'Valid', sectionName: null }],
      ['an unknown field', { className: 'Valid', unexpected: true }],
    ])('rejects a body with %s as VALIDATION_ERROR', async (_case, body) => {
      const response = await send(app, adminCookie, 'post', '/class-sections', {
        schoolId: fixture.schoolA.school.id,
        ...body,
      });

      expectError(response, 400, 'VALIDATION_ERROR');
    });
  });

  describe('update', () => {
    it('renames a section, including a case-only change of its own name', async () => {
      const className = uniqueName('Rename');
      const section = await createSection(fixture.schoolA.school.id, className, 'A');

      const response = await send(app, adminCookie, 'patch', `/class-sections/${section.id}`, {
        className: className.toUpperCase(),
        sectionName: 'a',
      }).expect(200);

      expect(response.body).toMatchObject({
        id: section.id,
        className: className.toUpperCase(),
        sectionName: 'a',
      });
    });

    it('rejects a rename onto an existing class and section with 409 and leaves the section unchanged', async () => {
      const className = uniqueName('Clash');
      const section = await createSection(fixture.schoolA.school.id, className, 'A');
      await createSection(fixture.schoolA.school.id, className, 'B');

      const response = await send(app, adminCookie, 'patch', `/class-sections/${section.id}`, {
        sectionName: 'b',
      });

      expectError(response, 409, 'CLASS_SECTION_EXISTS');
      await expect(
        prisma.classSection.findUniqueOrThrow({ where: { id: section.id } }),
      ).resolves.toEqual(section);
    });

    it.each([
      ['an empty body', () => ({}), 'EMPTY_UPDATE'],
      // Sections never move between schools; the DB trigger is the backstop.
      [
        'a schoolId',
        (f: TwoSchoolFixture) => ({ schoolId: f.schoolB.school.id }),
        'VALIDATION_ERROR',
      ],
      ['a null className', () => ({ className: null }), 'VALIDATION_ERROR'],
    ] as const)(
      'rejects %s with 400 and leaves the section unchanged',
      async (_case, body, code) => {
        const section = await createTestClassSection(prisma, fixture.schoolA.school.id);

        const response = await send(
          app,
          adminCookie,
          'patch',
          `/class-sections/${section.id}`,
          body(fixture),
        );

        expectError(response, 400, code);
        await expect(
          prisma.classSection.findUniqueOrThrow({ where: { id: section.id } }),
        ).resolves.toEqual(section);
      },
    );
  });

  describe('delete', () => {
    it('deletes an empty section, and a repeated delete returns 404', async () => {
      const section = await createTestClassSection(prisma, fixture.schoolA.school.id);

      await send(app, adminCookie, 'delete', `/class-sections/${section.id}`).expect(204);

      await expect(
        prisma.classSection.findUnique({ where: { id: section.id } }),
      ).resolves.toBeNull();
      expectError(
        await send(app, adminCookie, 'delete', `/class-sections/${section.id}`),
        404,
        'NOT_FOUND',
      );
    });

    it('refuses to delete a section that students belong to with 409 RESOURCE_IN_USE', async () => {
      const { section, student } = fixture.schoolA;

      const response = await send(app, adminCookie, 'delete', `/class-sections/${section.id}`);

      expectError(response, 409, 'RESOURCE_IN_USE');
      await expect(
        prisma.studentProfile.findUniqueOrThrow({
          where: { userId: student.id },
          select: { classSectionId: true },
        }),
      ).resolves.toEqual({ classSectionId: section.id });
    });
  });

  describe('list', () => {
    it('searches class and section names case-insensitively, ordered by class, section, then id', async () => {
      const prefix = uniqueName('Lst');
      const schoolId = fixture.schoolA.school.id;
      const beta = await createSection(schoolId, `${prefix} Beta`, 'All');
      const alphaY = await createSection(schoolId, `${prefix} Alpha`, 'Y');
      const alphaX = await createSection(schoolId, `${prefix} Alpha`, 'X');
      const bySectionName = await createSection(schoolId, 'Zulu', `${prefix} Section`);

      const response = await send(
        app,
        adminCookie,
        'get',
        `/class-sections?q=${prefix.toUpperCase()}`,
      ).expect(200);

      expect(response.body.items.map((item: { id: string }) => item.id)).toEqual([
        alphaX.id,
        alphaY.id,
        beta.id,
        bySectionName.id,
      ]);
    });

    it('limits a platform list to the requested schoolId', async () => {
      const className = uniqueName('Filter');
      await createSection(fixture.schoolA.school.id, className, 'All');
      const inB = await createSection(fixture.schoolB.school.id, className, 'All');

      const response = await send(
        app,
        adminCookie,
        'get',
        `/class-sections?q=${className}&schoolId=${fixture.schoolB.school.id}`,
      ).expect(200);

      expect(response.body.items.map((item: { id: string }) => item.id)).toEqual([inB.id]);
    });
  });

  // Default teachers can't manage sections (see the access matrix); with the grant, every write
  // must still stay inside the teacher's own school.
  describe('when teachers may manage sections', () => {
    let scopedApp: INestApplication<App>;
    let revoke: (() => Promise<void>) | undefined;
    let teacherCookie: string;

    beforeAll(async () => {
      ({ revoke } = await grantPermissions(prisma, 'teacher', [PERMISSION.CLASSSECTION_MANAGE]));
      // Grants load at startup, so this second app sees them and the default-role app does not.
      scopedApp = await createTestApp(AppModule);
      teacherCookie = await loginAs(scopedApp, fixture.schoolA.teacher);
    });

    afterAll(async () => {
      await scopedApp?.close();
      await revoke?.();
    });

    it("creates the section in the teacher's own school when the body names none", async () => {
      const response = await send(scopedApp, teacherCookie, 'post', '/class-sections', {
        className: uniqueName('Own'),
      }).expect(201);

      expect(response.body.schoolId).toBe(fixture.schoolA.school.id);
    });

    it.each([
      [
        'POST /class-sections',
        'post',
        () => '/class-sections',
        (schoolId: string) => ({ schoolId, className: 'Foreign create' }),
      ],
      [
        'PATCH /class-sections/:id',
        'patch',
        (sectionId: string) => `/class-sections/${sectionId}`,
        () => ({ className: 'Foreign rename' }),
      ],
      [
        'DELETE /class-sections/:id',
        'delete',
        (sectionId: string) => `/class-sections/${sectionId}`,
        () => undefined,
      ],
    ] as const)(
      'answers %s for another school exactly like a missing one and changes nothing',
      async (_route, method, path, body) => {
        const foreignSection = await prisma.classSection.findUniqueOrThrow({
          where: { id: fixture.schoolB.section.id },
        });
        const sectionsInB = await prisma.classSection.count({
          where: { schoolId: fixture.schoolB.school.id },
        });

        const foreign = await send(
          scopedApp,
          teacherCookie,
          method,
          path(foreignSection.id),
          body(fixture.schoolB.school.id),
        );
        const missing = await send(
          scopedApp,
          teacherCookie,
          method,
          path(randomUUID()),
          body(randomUUID()),
        );

        expectError(foreign, 404, 'NOT_FOUND');
        const { requestId: _foreignRequestId, ...foreignBody } = foreign.body;
        const { requestId: _missingRequestId, ...missingBody } = missing.body;
        expect(foreignBody).toEqual(missingBody);
        await expect(
          prisma.classSection.findUniqueOrThrow({ where: { id: foreignSection.id } }),
        ).resolves.toEqual(foreignSection);
        await expect(
          prisma.classSection.count({ where: { schoolId: fixture.schoolB.school.id } }),
        ).resolves.toBe(sectionsInB);
      },
    );
  });
});
