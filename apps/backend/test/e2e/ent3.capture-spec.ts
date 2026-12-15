// TEMPORARY (ENT-3): records every dashboard, learning, progress and grading read on one persisted fixture.
// CAPTURE_PHASE=seed resets the DB and seeds; any other phase reuses the seeded rows. Output: CAPTURE_DIR/<phase>.json.
import type { INestApplication } from '@nestjs/common';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { PasswordService } from '../../src/auth/services/password.service.js';
import {
  AssetFileStatus,
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  LessonAudience,
  Prisma,
  SchoolStatus,
  SubmissionStatus,
  UserStatus,
  UserType,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { createTestApp } from '../support/create-test-app.js';
import { createTestAsset, createTestAssetFile } from '../support/factories/assets.js';
import {
  createTestClassSection,
  createTestSchool,
  createTestStudent,
  createTestTeacher,
  createTestUser,
  TENANCY_TEST_PASSWORD,
} from '../support/factories/fixtures.js';
import { loginAsCookie } from '../support/login.js';

const PHASE = process.env.CAPTURE_PHASE ?? 'seed';
const DIR = process.env.CAPTURE_DIR ?? '.';
const DAY = 24 * 60 * 60 * 1000;
const textBlueprint = {
  items: [{ type: 'TEXT', prompt: 'Explain.', config: { maxLength: 2000 } }],
  rubric: null,
  allowResubmission: false,
};

type Ids = Record<string, string>;

describe('ENT-3 capture', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let origin: string;

  beforeAll(async () => {
    if (PHASE === 'seed') {
      // Importing the module resets the database as a side effect.
      await import('../support/setup/reset-test-database.js');
    }
    app = await createTestApp();
    prisma = app.get(PrismaService);
    origin = process.env.CORS_ORIGINS?.split(',')[0] ?? '';
  });

  afterAll(async () => {
    await app.close();
  });

  it('captures', async () => {
    mkdirSync(DIR, { recursive: true });
    const idsFile = join(DIR, 'ids.json');
    if (PHASE === 'seed') {
      writeFileSync(idsFile, JSON.stringify(await seed(), null, 2));
    }
    const ids = JSON.parse(readFileSync(idsFile, 'utf8')) as Ids;
    const cookies: Record<string, string> = {};
    for (const who of ['admin', 't1', 'tb1', 's1', 's5', 'sb1']) {
      cookies[who] = await loginAsCookie(app, {
        steamxId: ids[`${who}.steamxId`]!,
        password: TENANCY_TEST_PASSWORD,
      });
    }

    const reads: [string, string, string][] = [
      ['admin', '/dashboard/admin/summary', 'admin summary'],
      ['admin', '/dashboard/admin/attention', 'admin attention'],
      ['admin', '/subscriptions?limit=50', 'admin subscriptions'],
    ];
    for (const teacher of ['t1', 'tb1']) {
      for (const path of ['deliveries', 'to-grade', 'assignments', 'students-attention']) {
        reads.push([teacher, `/dashboard/teacher/${path}`, `${teacher} teacher ${path}`]);
      }
    }
    for (const student of ['s1', 's5', 'sb1']) {
      for (const path of ['courses', 'assignments', 'recent-grades']) {
        reads.push([student, `/dashboard/student/${path}`, `${student} student ${path}`]);
      }
    }
    for (const delivery of ['d1', 'd2', 'd3', 'db1']) {
      const id = ids[delivery]!;
      for (const student of ['s1', 's5', 'sb1']) {
        reads.push([student, '/learning/courses', `${student} learning courses`]);
        for (const path of ['outline', 'progress', 'assignments', 'grades']) {
          reads.push([
            student,
            `/learning/deliveries/${id}/${path}`,
            `${student} ${delivery} learning ${path}`,
          ]);
        }
        for (const lesson of ['l1', 'l2', 'l3', 'l4', 'l5', 'l6']) {
          reads.push([
            student,
            `/learning/deliveries/${id}/lessons/${ids[lesson]}/content`,
            `${student} ${delivery} lesson ${lesson} content`,
          ]);
        }
        for (const assignment of ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8']) {
          reads.push([
            student,
            `/learning/deliveries/${id}/assignments/${ids[assignment]}`,
            `${student} ${delivery} assignment ${assignment}`,
          ]);
        }
      }
      for (const teacher of ['t1', 'tb1']) {
        reads.push([teacher, `/learning/deliveries/${id}/outline`, `${teacher} ${delivery} outline`]);
        for (const status of ['', '?status=ACTIVE', '?status=COMPLETED', '?status=REMOVED']) {
          reads.push([
            teacher,
            `/deliveries/${id}/progress/students${status}`,
            `${teacher} ${delivery} progress ${status}`,
          ]);
        }
        for (const student of ['s1', 's2', 's3', 's4', 's5', 'sb1']) {
          reads.push([
            teacher,
            `/deliveries/${id}/progress/students/${ids[student]}`,
            `${teacher} ${delivery} progress ${student}`,
          ]);
        }
        for (const assignment of ['a1', 'a2', 'a3', 'a4', 'a5', 'a8']) {
          for (const state of ['', '?state=NOT_SUBMITTED', '?state=SUBMITTED', '?state=GRADED']) {
            reads.push([
              teacher,
              `/deliveries/${id}/assignments/${ids[assignment]}/submissions${state}`,
              `${teacher} ${delivery} grading ${assignment} ${state}`,
            ]);
          }
        }
      }
    }

    const results: Record<string, { status: number; body: unknown }> = {};
    for (const [who, path, label] of reads) {
      const response = await request(app.getHttpServer())
        .get(`/api/v1${path}`)
        .set('Cookie', cookies[who]!);
      // requestId is generated per request; everything else must match exactly.
      const { requestId: _requestId, ...body } = response.body as Record<string, unknown>;
      results[label] = { status: response.status, body: Array.isArray(response.body) ? response.body : body };
    }
    writeFileSync(join(DIR, `${PHASE}.json`), JSON.stringify(results, null, 2));
  });

  async function post(cookie: string, path: string, body?: object, method = 'post') {
    const call = method === 'put' ? request(app.getHttpServer()).put(`/api/v1${path}`) : request(app.getHttpServer()).post(`/api/v1${path}`);
    const response = await call.set('Origin', origin).set('Cookie', cookie).send(body ?? {});
    if (response.status >= 300) {
      throw new Error(`${method} ${path} -> ${response.status} ${JSON.stringify(response.body)}`);
    }
    return response.body as { id: string };
  }

  async function seed(): Promise<Ids> {
    const now = Date.now();
    const hash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    const ids: Ids = {};
    const admin = await prisma.$transaction((tx) =>
      createTestUser(tx, { userType: UserType.PLATFORM_STAFF, name: 'Capture admin', passwordHash: hash }),
    );
    ids['admin.steamxId'] = admin.steamxId;

    const schools = await prisma.$transaction(async (tx) => ({
      a: await createTestSchool(tx, 'Capture School A'),
      b: await createTestSchool(tx, 'Capture School B'),
      c: await createTestSchool(tx, 'Capture School C'),
    }));
    const people = await prisma.$transaction(async (tx) => {
      const sectionA = await createTestClassSection(tx, schools.a.id, 'Capture A');
      const sectionB = await createTestClassSection(tx, schools.b.id, 'Capture B');
      const sectionC = await createTestClassSection(tx, schools.c.id, 'Capture C');
      const result: Record<string, { id: string; steamxId: string }> = {};
      result.t1 = await createTestTeacher(tx, schools.a.id, hash, 'Capture T1');
      result.t2 = await createTestTeacher(tx, schools.a.id, hash, 'Capture T2 removed');
      result.tb1 = await createTestTeacher(tx, schools.b.id, hash, 'Capture TB1');
      result.tb3 = await createTestTeacher(tx, schools.b.id, hash, 'Capture TB3 inactive');
      result.tc = await createTestTeacher(tx, schools.c.id, hash, 'Capture TC');
      for (const name of ['s1', 's2', 's3', 's4', 's5']) {
        result[name] = await createTestStudent(tx, schools.a.id, sectionA.id, hash, `Capture ${name}`);
      }
      result.sb1 = await createTestStudent(tx, schools.b.id, sectionB.id, hash, 'Capture SB1');
      result.sc = await createTestStudent(tx, schools.c.id, sectionC.id, hash, 'Capture SC');
      return result;
    });
    for (const [name, person] of Object.entries(people)) {
      ids[name] = person.id;
      ids[`${name}.steamxId`] = person.steamxId;
    }

    const course = (title: string, status: ContentStatus = ContentStatus.ACTIVE) =>
      prisma.course.create({ data: { title, status }, select: { id: true } });
    const c1 = await course('Capture Course One');
    const c2 = await course('Capture Course Two');
    const c3 = await course('Capture Course Three');
    await course('Capture Course Draft', ContentStatus.DRAFT);
    const module = (courseId: string, position: number) =>
      prisma.module.create({
        data: { courseId, title: `Capture module ${position}`, position, status: ContentStatus.ACTIVE },
        select: { id: true },
      });
    const m1 = await module(c1.id, 1);
    const m2 = await module(c1.id, 2);
    const m3 = await module(c2.id, 1);
    const lesson = (
      moduleId: string,
      courseId: string,
      position: number,
      audience: LessonAudience,
      status: ContentStatus = ContentStatus.ACTIVE,
    ) =>
      prisma.lesson.create({
        data: { moduleId, courseId, title: `Capture lesson ${moduleId.slice(0, 4)} ${position}`, position, audience, status },
        select: { id: true },
      });
    const lessons = {
      l1: await lesson(m1.id, c1.id, 1, LessonAudience.STUDENT),
      l2: await lesson(m1.id, c1.id, 2, LessonAudience.STUDENT),
      l3: await lesson(m1.id, c1.id, 3, LessonAudience.STUDENT),
      l4: await lesson(m1.id, c1.id, 4, LessonAudience.STUDENT, ContentStatus.DRAFT),
      l5: await lesson(m2.id, c1.id, 1, LessonAudience.STUDENT),
      l6: await lesson(m3.id, c2.id, 1, LessonAudience.STUDENT),
    };
    for (const [name, value] of Object.entries(lessons)) {
      ids[name] = value.id;
    }

    const subscribe = (schoolId: string, courseId: string, start: number, end: number, max = 2) =>
      prisma.$executeRaw`
        INSERT INTO subscriptions (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
        VALUES (gen_random_uuid(), ${schoolId}::uuid, ${courseId}::uuid,
                business_today() + ${start}::int, business_today() + ${end}::int, ${max}, now())
      `;
    await subscribe(schools.a.id, c1.id, -100, 10);
    await subscribe(schools.a.id, c2.id, -100, 200);
    await subscribe(schools.a.id, c3.id, -100, 200);
    await subscribe(schools.b.id, c1.id, -100, 200);
    await subscribe(schools.b.id, c2.id, -100, 200);
    await subscribe(schools.b.id, c3.id, -100, 200);
    await subscribe(schools.c.id, c1.id, -100, 200);

    const delivery = (schoolId: string, courseId: string, label: string) =>
      prisma.delivery.create({
        data: { schoolId, courseId, label, academicYear: '2026-27' },
        select: { id: true },
      });
    const d = {
      d1: await delivery(schools.a.id, c1.id, 'Alpha'),
      d2: await delivery(schools.a.id, c1.id, 'Beta'),
      d3: await delivery(schools.a.id, c2.id, 'Gamma'),
      d4: await delivery(schools.a.id, c3.id, 'Delta'),
      db1: await delivery(schools.b.id, c1.id, 'B expired'),
      db3: await delivery(schools.b.id, c3.id, 'B no teacher'),
      dc1: await delivery(schools.c.id, c1.id, 'C inactive school'),
    };
    for (const [name, value] of Object.entries(d)) {
      ids[name] = value.id;
    }
    const teach = (schoolId: string, deliveryId: string, teacherId: string) =>
      prisma.deliveryTeacher.create({ data: { schoolId, deliveryId, teacherId } });
    for (const deliveryId of [d.d1.id, d.d2.id, d.d3.id, d.d4.id]) {
      await teach(schools.a.id, deliveryId, people.t1!.id);
    }
    await teach(schools.a.id, d.d1.id, people.t2!.id);
    await teach(schools.b.id, d.db1.id, people.tb1!.id);
    await teach(schools.b.id, d.db3.id, people.tb3!.id);
    await teach(schools.c.id, d.dc1.id, people.tc!.id);
    const enroll = (schoolId: string, deliveryId: string, studentId: string) =>
      prisma.deliveryEnrollment.create({ data: { schoolId, deliveryId, studentId } });
    for (const name of ['s1', 's2', 's3', 's4', 's5']) {
      await enroll(schools.a.id, d.d1.id, people[name]!.id);
    }
    await enroll(schools.a.id, d.d2.id, people.s1!.id);
    await enroll(schools.a.id, d.d3.id, people.s1!.id);
    await enroll(schools.b.id, d.db1.id, people.sb1!.id);
    await enroll(schools.b.id, d.db3.id, people.sb1!.id);
    await enroll(schools.c.id, d.dc1.id, people.sc!.id);

    const t1 = await loginAsCookie(app, { steamxId: people.t1!.steamxId, password: TENANCY_TEST_PASSWORD });
    const tb1 = await loginAsCookie(app, { steamxId: people.tb1!.steamxId, password: TENANCY_TEST_PASSWORD });
    for (const name of ['l1', 'l2', 'l3', 'l5'] as const) {
      await post(t1, `/deliveries/${d.d1.id}/releases/lessons/${lessons[name].id}`, {}, 'put');
    }
    await post(t1, `/deliveries/${d.d2.id}/releases/lessons/${lessons.l1.id}`, {}, 'put');
    await post(t1, `/deliveries/${d.d3.id}/releases/lessons/${lessons.l6.id}`, {}, 'put');
    await post(tb1, `/deliveries/${d.db1.id}/releases/lessons/${lessons.l1.id}`, {}, 'put');

    const assignment = async (
      cookie: string,
      deliveryId: string,
      title: string,
      extra: object,
      publish = true,
    ) => {
      const created = await post(cookie, `/deliveries/${deliveryId}/assignments`, {
        title,
        blueprint: textBlueprint,
        ...extra,
      });
      if (publish) {
        await post(cookie, `/deliveries/${deliveryId}/assignments/${created.id}/publish`);
      }
      return created.id;
    };
    const iso = (offsetDays: number) => new Date(now + offsetDays * DAY).toISOString();
    ids.a1 = await assignment(t1, d.d1.id, 'A1 due soon', { dueAt: iso(2) });
    ids.a2 = await assignment(t1, d.d1.id, 'A2 graded', { dueAt: iso(30), lessonId: lessons.l1.id });
    ids.a3 = await assignment(t1, d.d1.id, 'A3 overdue', { dueAt: iso(30) });
    ids.a4 = await assignment(t1, d.d1.id, 'A4 archived lesson', { dueAt: iso(4), lessonId: lessons.l2.id });
    ids.a5 = await assignment(t1, d.d1.id, 'A5 teacher-only lesson', { dueAt: iso(3), lessonId: lessons.l3.id });
    ids.a6 = await assignment(t1, d.d1.id, 'A6 draft', {}, false);
    ids.a7 = await assignment(t1, d.d1.id, 'A7 unpublished', { dueAt: iso(5) });
    ids.a8 = await assignment(t1, d.d3.id, 'A8 gamma', { dueAt: iso(1) });
    await assignment(tb1, d.db1.id, 'AB1 expired school B', { dueAt: iso(1) });

    const submit = async (student: string, deliveryId: string, assignmentId: string) => {
      const cookie = await loginAsCookie(app, { steamxId: people[student]!.steamxId, password: TENANCY_TEST_PASSWORD });
      const item = await prisma.assignmentItem.findFirstOrThrow({ where: { assignmentId }, select: { id: true } });
      await post(cookie, `/learning/deliveries/${deliveryId}/assignments/${assignmentId}/submission`, {
        answers: [{ itemId: item.id, answerText: `${student} answer` }],
      }, 'put');
      return cookie;
    };
    const s1 = await submit('s1', d.d1.id, ids.a1);
    await submit('s1', d.d1.id, ids.a2);
    await submit('s1', d.d1.id, ids.a4);
    await submit('s1', d.d3.id, ids.a8);
    await submit('s2', d.d1.id, ids.a2);
    await submit('s3', d.d1.id, ids.a2);
    await submit('s4', d.d1.id, ids.a1);
    await prisma.submission.updateMany({
      where: { assignmentId: { in: [ids.a2, ids.a4] }, studentId: { in: [people.s1!.id, people.s2!.id] } },
      data: {
        status: SubmissionStatus.GRADED,
        gradePercent: new Prisma.Decimal(85),
        gradedAt: new Date(now - DAY),
        gradedById: people.t1!.id,
      },
    });
    for (const name of ['l1', 'l2'] as const) {
      await post(s1, `/learning/deliveries/${d.d1.id}/lessons/${lessons[name].id}/completion`, {}, 'put');
    }
    const s2 = await loginAsCookie(app, { steamxId: people.s2!.steamxId, password: TENANCY_TEST_PASSWORD });
    await post(s2, `/learning/deliveries/${d.d1.id}/lessons/${lessons.l1.id}/completion`, {}, 'put');
    await post(t1, `/deliveries/${d.d1.id}/assignments/${ids.a7}/unpublish`);

    // Flip states only after the ACTIVE-only writes above.
    await prisma.assignment.update({ where: { id: ids.a3 }, data: { dueAt: new Date(now - 3 * DAY) } });
    await prisma.lesson.update({ where: { id: lessons.l2.id }, data: { status: ContentStatus.ARCHIVED } });
    await prisma.module.update({ where: { id: m2.id }, data: { status: ContentStatus.ARCHIVED } });
    await prisma.lesson.update({ where: { id: lessons.l3.id }, data: { audience: LessonAudience.TEACHER_ONLY } });
    await prisma.course.update({ where: { id: c2.id }, data: { status: ContentStatus.ARCHIVED } });
    for (const [name, status] of [
      ['s2', EnrollmentStatus.COMPLETED],
      ['s3', EnrollmentStatus.REMOVED],
    ] as const) {
      await prisma.deliveryEnrollment.updateMany({
        where: { deliveryId: d.d1.id, studentId: people[name]!.id },
        data: { status, endedAt: new Date() },
      });
    }
    await prisma.deliveryEnrollment.updateMany({
      where: { deliveryId: d.d1.id, studentId: people.s5!.id },
      data: { enrolledAt: new Date(now - 30 * DAY) },
    });
    await prisma.deliveryTeacher.updateMany({
      where: { deliveryId: d.d1.id, teacherId: people.t2!.id },
      data: { removedAt: new Date(now - DAY) },
    });
    await prisma.user.updateMany({
      where: { id: { in: [people.s4!.id, people.tb3!.id] } },
      data: { status: UserStatus.INACTIVE },
    });
    await prisma.delivery.update({ where: { id: d.d2.id }, data: { status: DeliveryStatus.INACTIVE } });
    await prisma.$executeRaw`
      UPDATE subscriptions SET max_deliveries = 1
      WHERE school_id = ${schools.a.id}::uuid AND course_id = ${c1.id}::uuid
    `;
    await prisma.$executeRaw`
      UPDATE subscriptions SET start_date = business_today() - 200, end_date = business_today() - 5
      WHERE school_id = ${schools.b.id}::uuid AND course_id = ${c1.id}::uuid
    `;
    await prisma.school.update({ where: { id: schools.c.id }, data: { status: SchoolStatus.INACTIVE } });

    const failed = await createTestAsset(prisma, { title: 'Capture failed asset' });
    await createTestAssetFile(prisma, failed, AssetFileStatus.FAILED, 'image/png', { lastError: 'x' });
    const stuck = await createTestAsset(prisma, { title: 'Capture stuck asset' });
    const stuckFile = await createTestAssetFile(prisma, stuck, AssetFileStatus.PROCESSING);
    await prisma.$executeRaw`
      UPDATE asset_files SET updated_at = now() - interval '2 days' WHERE id = ${stuckFile.id}::uuid
    `;
    const ready = await createTestAsset(prisma, { title: 'Capture ready asset' });
    await createTestAssetFile(prisma, ready, AssetFileStatus.READY);
    return ids;
  }
});
