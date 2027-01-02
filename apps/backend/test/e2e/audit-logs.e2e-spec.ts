/**
 * What the audit log records and how admins read it, over HTTP on a real database.
 * The database rules that protect entries are in test/db/audit-logs.db-spec.ts.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { AuditRepository } from '../../src/audit/audit.repository.js';
import type { AuditLogResponseDto } from '../../src/audit/dto/audit-log-response.dto.js';
import type { Env } from '../../src/config/env.schema.js';
import { SchoolStatus } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import {
  assignTeacherRow,
  createDeliveryRow,
  createStudentIn,
  createSubscribedCourse,
  createTeacherIn,
} from '../support/factories/deliveries.js';
import { createTwoSchoolFixture, type TwoSchoolFixture } from '../support/factories/fixtures.js';
import { loginAsCookie } from '../support/login.js';

describe('Audit log (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let schoolId: string;
  let adminCookie: string;
  let teacherCookie: string;
  let studentCookie: string;

  // The test database is reset per file, so nothing needs teardown.
  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    fixture = await createTwoSchoolFixture(prisma);
    schoolId = fixture.schoolA.school.id;
    [adminCookie, teacherCookie, studentCookie] = await Promise.all([
      loginAsCookie(app, fixture.admin),
      loginAsCookie(app, fixture.schoolA.teacher),
      loginAsCookie(app, fixture.schoolA.student),
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  // -------------------- Helpers --------------------

  function send(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    body?: object,
    cookie = adminCookie,
  ) {
    const call = request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
    return body === undefined ? call : call.send(body);
  }

  async function entries(query: Record<string, string>): Promise<AuditLogResponseDto[]> {
    const response = await send(
      'get',
      `/audit-logs?${new URLSearchParams(query).toString()}`,
    ).expect(200);
    return response.body.items as AuditLogResponseDto[];
  }

  // -------------------- Who can read --------------------

  it('is readable by admins only', async () => {
    await request(app.getHttpServer()).get('/api/v1/audit-logs').expect(401);
    await send('get', '/audit-logs', undefined, teacherCookie).expect(403);
    await send('get', '/audit-logs', undefined, studentCookie).expect(403);
    await send('get', '/audit-logs').expect(200);
  });

  // -------------------- What is recorded --------------------

  it('records who changed a user, and the old and new value of only the changed fields', async () => {
    const teacher = await createTeacherIn(prisma, schoolId);
    const before = await prisma.user.findUniqueOrThrow({ where: { id: teacher.id } });

    const response = await send('patch', `/users/${teacher.id}`, { name: 'New Name' }).expect(200);

    expect(await entries({ targetId: teacher.id })).toEqual([
      {
        id: expect.any(String),
        createdAt: expect.any(String),
        actor: {
          id: fixture.admin.id,
          name: expect.any(String),
          steamxId: fixture.admin.steamxId,
          role: 'admin',
        },
        action: 'user.updated',
        target: { type: 'user', id: teacher.id, name: 'New Name' },
        schoolId,
        changes: { name: { old: before.name, new: 'New Name' } },
        details: null,
        requestId: response.headers['x-request-id'],
      },
    ]);
  });

  it('records nothing for reads or for an update that changes nothing', async () => {
    const teacher = await createTeacherIn(prisma, schoolId);
    const { name } = await prisma.user.findUniqueOrThrow({ where: { id: teacher.id } });

    await send('get', `/users/${teacher.id}`).expect(200);
    await send('patch', `/users/${teacher.id}`, { name }).expect(200);

    expect(await entries({ targetId: teacher.id })).toEqual([]);
  });

  it('records a password reset without the password', async () => {
    const teacher = await createTeacherIn(prisma, schoolId);
    const newPassword = `Audit#${randomUUID()}`;

    await send('post', `/users/${teacher.id}/reset-password`, { newPassword }).expect(204);

    const found = await entries({ targetId: teacher.id });
    expect(found).toMatchObject([{ action: 'user.password_reset' }]);
    expect(JSON.stringify(found)).not.toContain(newPassword);
  });

  it('records the old and new terms of a subscription', async () => {
    const { subscriptionId } = await createSubscribedCourse(prisma, schoolId, { maxDeliveries: 5 });

    await send('patch', `/subscriptions/${subscriptionId}`, { maxDeliveries: 9 }).expect(200);

    expect(await entries({ targetId: subscriptionId })).toMatchObject([
      { action: 'subscription.updated', changes: { maxDeliveries: { old: 5, new: 9 } } },
    ]);
  });

  it('records a teacher grading and then changing the grade', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolId);
    const deliveryId = await createDeliveryRow(prisma, { schoolId, courseId });
    const teacher = fixture.schoolA.teacher;
    const student = await createStudentIn(prisma, schoolId, fixture.schoolA.section.id);
    await assignTeacherRow(prisma, { schoolId, deliveryId, teacherId: teacher.id });
    await prisma.deliveryEnrollment.create({
      data: { schoolId, deliveryId, studentId: student.id },
    });
    const assignment = await prisma.assignment.create({
      data: {
        schoolId,
        deliveryId,
        courseId,
        title: 'Essay',
        dueAt: new Date('2099-12-31'),
        items: { create: { type: 'TEXT', position: 1, prompt: 'Explain.' } },
      },
      select: { id: true },
    });
    // Items can only be added while the assignment is a draft.
    await prisma.assignment.update({
      where: { id: assignment.id },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
    });
    const submission = await prisma.submission.create({
      data: { schoolId, deliveryId, assignmentId: assignment.id, studentId: student.id },
      select: { id: true },
    });
    const path = `/deliveries/${deliveryId}/assignments/${assignment.id}/submissions/${submission.id}`;
    const detail = await send('get', path, undefined, teacherCookie).expect(200);
    const grade = (level: string) =>
      send(
        'put',
        `${path}/grade`,
        { submittedAt: detail.body.submission.submittedAt, level },
        teacherCookie,
      ).expect(200);

    await grade('2');
    await grade('4');

    const [changed, first] = await entries({ action: 'submission.graded', actorId: teacher.id });
    expect(first).toMatchObject({
      actor: { role: 'teacher' },
      changes: { gradePercent: { old: null, new: expect.any(Number) } },
    });
    expect(changed!.changes!.gradePercent!.old).toBe(first!.changes!.gradePercent!.new);
    expect(changed!.changes!.gradePercent!.new).not.toBe(first!.changes!.gradePercent!.new);
  });

  it('keeps the old values of a deleted assignment', async () => {
    const { courseId } = await createSubscribedCourse(prisma, schoolId);
    const deliveryId = await createDeliveryRow(prisma, { schoolId, courseId });
    const assignment = await prisma.assignment.create({
      data: {
        schoolId,
        deliveryId,
        courseId,
        title: 'Essay',
        dueAt: new Date('2099-12-31'),
        items: { create: { type: 'TEXT', position: 1, prompt: 'Explain.' } },
      },
      select: { id: true },
    });
    const teacher = fixture.schoolA.teacher;
    await assignTeacherRow(prisma, { schoolId, deliveryId, teacherId: teacher.id });

    await send(
      'delete',
      `/deliveries/${deliveryId}/assignments/${assignment.id}`,
      undefined,
      teacherCookie,
    ).expect(204);

    const [entry] = await entries({ targetId: assignment.id });
    expect(entry).toMatchObject({
      action: 'assignment.deleted',
      changes: {
        title: { old: 'Essay', new: null },
        dueAt: { old: '2099-12-31T00:00:00.000Z', new: null },
        questions: { old: 1, new: null },
      },
    });
  });

  it('keeps only the purge entry after a school is purged', async () => {
    const created = await send('post', '/schools', {
      name: 'Purged School',
      city: 'Kotkapura',
      state: 'Punjab',
      postalCode: '151204',
      country: 'India',
      code: `P-${randomUUID().slice(0, 6).toUpperCase()}`,
    }).expect(201);
    const id = created.body.id as string;
    await send('patch', `/schools/${id}`, { name: 'Purged School 2' }).expect(200);
    await prisma.school.update({ where: { id }, data: { status: SchoolStatus.INACTIVE } });
    expect(await entries({ targetId: id })).toHaveLength(2);

    await send('post', `/schools/${id}/purge`, { confirmSchoolCode: created.body.code }).expect(
      200,
    );

    expect(await entries({ targetId: id })).toMatchObject([
      { action: 'school.purged', target: { name: 'Purged School 2' } },
    ]);
  });

  // The change is committed by then, so an error would make the admin repeat it.
  it('still succeeds when the entry cannot be saved', async () => {
    const teacher = await createTeacherIn(prisma, schoolId);
    vi.spyOn(app.get(AuditRepository), 'create').mockRejectedValue(new Error('no database'));

    await send('patch', `/users/${teacher.id}`, { name: 'Saved Anyway' }).expect(200);

    const saved = await prisma.user.findUniqueOrThrow({ where: { id: teacher.id } });
    expect(saved.name).toBe('Saved Anyway');
  });

  // -------------------- Filters --------------------

  it('filters by school, time and search text, newest first', async () => {
    const mark = randomUUID();
    const otherSchoolId = fixture.schoolB.school.id;
    const add = (targetName: string, school: string, createdAt: string) =>
      prisma.auditLog.create({
        data: {
          actorId: fixture.admin.id,
          actorName: 'Admin',
          actorSteamxId: fixture.admin.steamxId,
          actorRole: 'admin',
          action: 'user.created',
          targetType: 'user',
          targetId: randomUUID(),
          targetName: `${targetName} ${mark}`,
          schoolId: school,
          createdAt: new Date(createdAt),
        },
      });
    await add('first', schoolId, '2026-01-01T00:00:00Z');
    await add('second', schoolId, '2026-01-02T00:00:00Z');
    await add('other', otherSchoolId, '2026-01-02T00:00:00Z');
    const names = async (query: Record<string, string>) =>
      (await entries({ q: mark, ...query })).map((entry) => entry.target.name.split(' ')[0]);

    expect(await names({ schoolId })).toEqual(['second', 'first']);
    expect(await names({ schoolId, from: '2026-01-02T00:00:00Z' })).toEqual(['second']);
    expect(await names({ schoolId, to: '2026-01-02T00:00:00Z' })).toEqual(['first']);
    expect(await names({ schoolId: otherSchoolId })).toEqual(['other']);
  });

  it('filters by added, modified and deleted records, also while searching', async () => {
    const mark = randomUUID();
    const add = (action: string, changes?: object) =>
      prisma.auditLog.create({
        data: {
          actorId: fixture.admin.id,
          actorName: 'Admin',
          actorSteamxId: fixture.admin.steamxId,
          actorRole: 'admin',
          action,
          targetType: action.split('.')[0]!,
          targetId: randomUUID(),
          targetName: `${action} ${mark}`,
          changes,
        },
      });
    await add('course.created');
    await add('asset.file_uploaded', { file: { old: null, new: 'a.pdf' } });
    await add('asset.file_uploaded', { file: { old: 'a.pdf', new: 'b.pdf' } });
    await add('delivery.teacher_removed');
    await add('subscription.revoked', { endDate: { old: '2026-12-31', new: '2026-06-30' } });
    await add('subscription.revoked', { endDate: { old: '2026-12-31', new: null } });
    await add('course.deleted');
    const found = async (event: string) =>
      (await entries({ q: mark, event })).map((entry) => entry.action).sort();

    expect(await found('added')).toEqual(['asset.file_uploaded', 'course.created']);
    expect(await found('modified')).toEqual([
      'asset.file_uploaded',
      'delivery.teacher_removed',
      'subscription.revoked',
    ]);
    expect(await found('deleted')).toEqual(['course.deleted', 'subscription.revoked']);
  });

  it('filters by the role of the person who made the change, also with other filters', async () => {
    const mark = randomUUID();
    const add = (actorRole: 'admin' | 'teacher', action: string) =>
      prisma.auditLog.create({
        data: {
          actorId: randomUUID(),
          actorName: 'Someone',
          actorSteamxId: 'SOMEONE',
          actorRole,
          action,
          targetType: action.split('.')[0]!,
          targetId: randomUUID(),
          targetName: `${action} ${mark}`,
        },
      });
    await add('admin', 'user.created');
    await add('admin', 'delivery.lesson_released');
    await add('teacher', 'assignment.created');
    await add('teacher', 'delivery.lesson_taught');
    const found = async (query: Record<string, string>) =>
      (await entries({ q: mark, ...query })).map((entry) => entry.action).sort();

    expect(await found({ actorRole: 'admin' })).toEqual([
      'delivery.lesson_released',
      'user.created',
    ]);
    expect(await found({ actorRole: 'teacher' })).toEqual([
      'assignment.created',
      'delivery.lesson_taught',
    ]);
    expect(await found({ actorRole: 'teacher', event: 'added' })).toEqual(['assignment.created']);
  });

  it.each([
    'event=read',
    'actorRole=student',
    'from=2026-01-01',
    'from=2026-01-01T00:00:00',
    // Valid ISO 8601, but new Date() cannot read them.
    'from=2026-01-01T10Z',
    'to=2026-W01-1T10:00Z',
    'action=user.read',
    'limit=1000',
  ])('refuses %s', async (query) => {
    expectError(await send('get', `/audit-logs?${query}`), 400, 'VALIDATION_ERROR');
  });
});
