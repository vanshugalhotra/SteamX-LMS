/**
 * School lifecycle rules enforced in PostgreSQL: purge_school() and the delete FK backstop,
 * exercised through SchoolsService so the mapped API error is checked against the real database.
 */
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { Prisma } from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  AssignmentStatus,
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  ItemType,
  LessonAudience,
  SchoolStatus,
  SubmissionStatus,
  UserType,
} from '../../src/generated/prisma/client.js';
import type { AuthContext } from '../../src/auth/types/auth-context.js';
import { DB_STATEMENT_TIMEOUT_MILLISECONDS } from '../../src/config/app-constants.js';
import { SchoolsRepository } from '../../src/schools/schools.repository.js';
import { SchoolsService } from '../../src/schools/schools.service.js';
import { createTestApp } from '../support/create-test-app.js';
import { getTestDatabaseUrl } from '../support/setup/setup-env.js';

const PLATFORM_ACTOR: AuthContext = {
  userId: randomUUID(),
  steamxId: 'ADMIN001',
  name: 'Platform Admin',
  roleKey: 'admin',
  userType: UserType.PLATFORM_STAFF,
  schoolId: null,
  mustChangePassword: false,
};

let prisma: PrismaService;
let schools: SchoolsService;
let app: Awaited<ReturnType<typeof createTestApp>>;

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
  schools = app.get(SchoolsService);
});

afterAll(async () => {
  await app?.close();
});

describe('purge_school (database)', () => {
  /** Moves the fixture subscription's end date relative to the business day the DB uses. */
  async function endSubscription(subscriptionId: string, daysFromToday: number): Promise<void> {
    await prisma.$executeRaw`
      UPDATE subscriptions
      SET end_date = business_today() + ${daysFromToday}::int
      WHERE id = ${subscriptionId}::uuid
    `;
  }

  it('deletes all data of the purged school but nothing of other schools or central curriculum', async () => {
    const fixture = await seedPurgeFixture(prisma);
    // Ended yesterday: the latest end date that still allows a purge.
    await endSubscription(fixture.subscriptionA.id, -1);
    const centralBefore = await centralCounts(prisma);

    const counts = await schools.purge(PLATFORM_ACTOR, fixture.schoolA.id, fixture.schoolA.code);

    expect(counts).toMatchObject({
      submission_files: 1,
      submission_answers: 1,
      submissions: 1,
      assignments: 1,
      delivery_lesson_teachings: 1,
      users: 2,
      class_sections: 1,
      schools: 1,
    });
    await expect(
      prisma.school.findUnique({ where: { id: fixture.schoolA.id } }),
    ).resolves.toBeNull();
    for (const remaining of [
      prisma.user.count({ where: { schoolId: fixture.schoolA.id } }),
      prisma.classSection.count({ where: { schoolId: fixture.schoolA.id } }),
      prisma.delivery.count({ where: { schoolId: fixture.schoolA.id } }),
      prisma.submission.count({ where: { schoolId: fixture.schoolA.id } }),
    ]) {
      await expect(remaining).resolves.toBe(0);
    }
    await expect(
      prisma.school.findUnique({ where: { id: fixture.schoolB.id } }),
    ).resolves.not.toBeNull();
    await expect(prisma.user.count({ where: { schoolId: fixture.schoolB.id } })).resolves.toBe(1);
    await expect(centralCounts(prisma)).resolves.toEqual(centralBefore);
  });

  // One prefix entry lets the cleanup worker remove every upload, instead of one row per file.
  it('queues the school submissions prefix for storage cleanup instead of individual file keys', async () => {
    const fixture = await seedPurgeFixture(prisma);
    await endSubscription(fixture.subscriptionA.id, -1);

    await schools.purge(PLATFORM_ACTOR, fixture.schoolA.id, fixture.schoolA.code);

    await expect(
      prisma.storageCleanupQueue.findMany({
        where: { objectKey: `submissions/${fixture.schoolA.id}/`, isPrefix: true },
      }),
    ).resolves.toHaveLength(1);
    await expect(
      prisma.storageCleanupQueue.findMany({ where: { objectKey: fixture.file.storageKey } }),
    ).resolves.toHaveLength(0);
  });

  it.each([
    ['the school is ACTIVE', 'active', 'SCHOOL_NOT_INACTIVE'],
    // A subscription ending today is still current, so the school keeps its data.
    ['a subscription ends today', 'subscriptionEndsToday', 'SCHOOL_HAS_ACTIVE_SUBSCRIPTION'],
  ] as const)('refuses to purge when %s and deletes nothing', async (_case, state, code) => {
    const fixture = await seedPurgeFixture(prisma);
    if (state === 'active') {
      await prisma.school.update({
        where: { id: fixture.schoolA.id },
        data: { status: SchoolStatus.ACTIVE },
      });
    } else {
      await endSubscription(fixture.subscriptionA.id, 0);
    }

    await expect(
      schools.purge(PLATFORM_ACTOR, fixture.schoolA.id, fixture.schoolA.code),
    ).rejects.toMatchObject({ status: 409, response: { code } });

    await expect(
      prisma.school.findUnique({ where: { id: fixture.schoolA.id } }),
    ).resolves.not.toBeNull();
    await expect(
      prisma.submission.count({ where: { schoolId: fixture.schoolA.id } }),
    ).resolves.toBe(1);
  });

  it('rolls back every delete when a later purge step fails', async () => {
    const fixture = await seedPurgeFixture(prisma);
    await endSubscription(fixture.subscriptionA.id, -1);
    await prisma.$executeRaw`
      CREATE OR REPLACE FUNCTION public.force_purge_failure()
      RETURNS trigger LANGUAGE plpgsql AS $function$
      BEGIN
        RAISE EXCEPTION 'forced purge failure';
      END;
      $function$
    `;
    // Assignments are deleted after submissions, so the failure lands mid-purge.
    await prisma.$executeRaw`
      CREATE TRIGGER trg_force_purge_failure
      BEFORE DELETE ON public.assignments
      FOR EACH ROW EXECUTE FUNCTION public.force_purge_failure()
    `;
    try {
      await expect(
        schools.purge(PLATFORM_ACTOR, fixture.schoolA.id, fixture.schoolA.code),
      ).rejects.toThrow();

      await expect(
        prisma.school.findUnique({ where: { id: fixture.schoolA.id } }),
      ).resolves.not.toBeNull();
      await expect(
        prisma.submission.count({ where: { schoolId: fixture.schoolA.id } }),
      ).resolves.toBe(1);
      await expect(
        prisma.submissionFile.count({ where: { schoolId: fixture.schoolA.id } }),
      ).resolves.toBe(1);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS trg_force_purge_failure ON public.assignments`;
      await prisma.$executeRaw`DROP FUNCTION IF EXISTS public.force_purge_failure()`;
    }
  });

  // A double-clicked purge: the second request passes the service lookup, then waits on the row
  // lock held by the first. Once the first commits it must get 404, not a 500.
  it('answers 404 to a purge that waited on a concurrent purge of the same school', async () => {
    const fixture = await seedPurgeFixture(prisma);
    await endSubscription(fixture.subscriptionA.id, -1);
    const first = new Client({ connectionString: getTestDatabaseUrl() });
    await first.connect();
    try {
      await first.query('BEGIN');
      await first.query('SELECT purge_school($1::uuid)', [fixture.schoolA.id]);

      const secondOutcome = schools
        .purge(PLATFORM_ACTOR, fixture.schoolA.id, fixture.schoolA.code)
        .then(
          () => undefined,
          (error: unknown) => error,
        );
      await waitForBlockedLock(first);
      await first.query('COMMIT');

      await expect(secondOutcome).resolves.toMatchObject({
        status: 404,
        response: { code: 'NOT_FOUND' },
      });
    } finally {
      await first.end();
    }
  });

  // A real school's purge runs far longer than the 15 s request-wide statement timeout.
  it('runs the repository purge under its own longer statement timeout', async () => {
    const fixture = await seedPurgeFixture(prisma);
    await endSubscription(fixture.subscriptionA.id, -1);
    await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS public.purge_timeout_probe (school_id uuid, timeout_ms integer)`;
    await prisma.$executeRaw`
      CREATE OR REPLACE FUNCTION public.record_purge_timeout()
      RETURNS trigger LANGUAGE plpgsql AS $function$
      BEGIN
        INSERT INTO public.purge_timeout_probe
        SELECT OLD.id, setting::integer FROM pg_settings WHERE name = 'statement_timeout';
        RETURN OLD;
      END;
      $function$
    `;
    await prisma.$executeRaw`
      CREATE TRIGGER trg_record_purge_timeout
      BEFORE DELETE ON public.schools
      FOR EACH ROW EXECUTE FUNCTION public.record_purge_timeout()
    `;
    try {
      await app.get(SchoolsRepository).purge(fixture.schoolA.id);

      const rows = await prisma.$queryRaw<Array<{ timeout_ms: number }>>(Prisma.sql`
        SELECT timeout_ms FROM public.purge_timeout_probe WHERE school_id = ${fixture.schoolA.id}::uuid
      `);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.timeout_ms).toBeGreaterThan(DB_STATEMENT_TIMEOUT_MILLISECONDS);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS trg_record_purge_timeout ON public.schools`;
      await prisma.$executeRaw`DROP FUNCTION IF EXISTS public.record_purge_timeout()`;
      await prisma.$executeRaw`DROP TABLE IF EXISTS public.purge_timeout_probe`;
    }
  });

  // The bypass flag silences frozen-assignment and file-cleanup triggers; if it outlived the purge,
  // later deletes on the same pooled connection would skip S3 cleanup and leave orphan files.
  it('switches the purge trigger bypass off again when the purge statement ends', async () => {
    const fixture = await seedPurgeFixture(prisma);
    await endSubscription(fixture.subscriptionA.id, -1);
    const client = new Client({ connectionString: getTestDatabaseUrl() });
    await client.connect();
    try {
      await client.query('SELECT purge_school($1::uuid)', [fixture.schoolA.id]);

      const { rows } = await client.query<{ purging: boolean }>('SELECT is_purging() AS purging');
      expect(rows[0]?.purging).toBe(false);
    } finally {
      await client.end();
    }
  });
});

describe('school delete (database)', () => {
  // Stands in for a future table that references schools but is missing from the blocker counts.
  it('maps an uncounted foreign-key reference to 409 RESOURCE_IN_USE and keeps the school and its sections', async () => {
    const school = await createSchool(prisma, 'DL', SchoolStatus.ACTIVE);
    const section = await prisma.classSection.create({
      data: { schoolId: school.id, className: 'Kept section' },
    });
    await prisma.$executeRaw`
      CREATE TABLE public.school_delete_probe (school_id uuid NOT NULL REFERENCES public.schools(id))
    `;
    try {
      await prisma.$executeRaw`INSERT INTO public.school_delete_probe VALUES (${school.id}::uuid)`;

      await expect(schools.delete(PLATFORM_ACTOR, school.id)).rejects.toMatchObject({
        status: 409,
        response: { code: 'RESOURCE_IN_USE', details: { blockers: ['dependent records'] } },
      });

      await expect(prisma.school.findUnique({ where: { id: school.id } })).resolves.not.toBeNull();
      await expect(
        prisma.classSection.findUnique({ where: { id: section.id } }),
      ).resolves.not.toBeNull();
    } finally {
      await prisma.$executeRaw`DROP TABLE IF EXISTS public.school_delete_probe`;
    }
  });
});

/**
 * Returns once another session is waiting on a lock. Polls pg_locks (always current, unlike the
 * cached pg_stat_activity snapshot) instead of sleeping for a guessed duration.
 */
async function waitForBlockedLock(client: Client): Promise<void> {
  for (let attempt = 0; attempt < 5_000; attempt += 1) {
    const { rows } = await client.query<{ waiting: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM pg_locks WHERE NOT granted) AS waiting',
    );
    if (rows[0]?.waiting) {
      return;
    }
  }
  throw new Error('No session started waiting on a lock.');
}

async function centralCounts(prisma: PrismaService) {
  return {
    courses: await prisma.course.count(),
    modules: await prisma.module.count(),
    lessons: await prisma.lesson.count(),
    lessonBlocks: await prisma.lessonBlock.count(),
    assets: await prisma.asset.count(),
    assetFiles: await prisma.assetFile.count(),
    assignmentTemplates: await prisma.assignmentTemplate.count(),
  };
}

function createSchool(prisma: PrismaService, codePrefix: string, status: SchoolStatus) {
  return prisma.school.create({
    data: {
      code: `${codePrefix}${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`,
      name: `School ${codePrefix}`,
      city: 'Test',
      state: 'Test',
      postalCode: '00000',
      country: 'Test',
      status,
    },
  });
}

/**
 * Seeds an INACTIVE school A with one row in every purged table (and a still-current subscription)
 * plus an ACTIVE school B with one student, so tests can check that the purge stays inside school A.
 */
async function seedPurgeFixture(prisma: PrismaService) {
  const schoolA = await createSchool(prisma, 'PA', SchoolStatus.INACTIVE);
  const schoolB = await createSchool(prisma, 'PB', SchoolStatus.ACTIVE);

  const teacherRole = await prisma.role.findUniqueOrThrow({ where: { key: 'teacher' } });
  const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: 'student' } });
  const section = await prisma.classSection.create({
    data: { schoolId: schoolA.id, className: 'Class A' },
  });
  const sectionB = await prisma.classSection.create({
    data: { schoolId: schoolB.id, className: 'Class B' },
  });
  const teacher = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        steamxId: `TCH${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`,
        name: 'Purge Teacher',
        passwordHash: 'test',
        roleId: teacherRole.id,
        userType: UserType.SCHOOL_STAFF,
        schoolId: schoolA.id,
        mustChangePassword: false,
      },
    });
    await tx.teacherProfile.create({ data: { userId: created.id, schoolId: schoolA.id } });
    return created;
  });
  const student = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        steamxId: `STU${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`,
        name: 'Purge Student',
        passwordHash: 'test',
        roleId: studentRole.id,
        userType: UserType.STUDENT,
        schoolId: schoolA.id,
        mustChangePassword: false,
      },
    });
    await tx.studentProfile.create({
      data: { userId: created.id, schoolId: schoolA.id, classSectionId: section.id },
    });
    return created;
  });
  await prisma.$transaction(async (tx) => {
    const studentB = await tx.user.create({
      data: {
        steamxId: `B${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`,
        name: 'School B Student',
        passwordHash: 'test',
        roleId: studentRole.id,
        userType: UserType.STUDENT,
        schoolId: schoolB.id,
        mustChangePassword: false,
      },
    });
    await tx.studentProfile.create({
      data: {
        userId: studentB.id,
        schoolId: schoolB.id,
        classSectionId: sectionB.id,
      },
    });
  });

  const course = await prisma.course.create({
    data: { title: `Purge Course ${randomUUID()}`, status: ContentStatus.ACTIVE },
  });
  const module = await prisma.module.create({
    data: { courseId: course.id, title: 'Purge Module', position: 1, status: ContentStatus.ACTIVE },
  });
  const lesson = await prisma.lesson.create({
    data: {
      courseId: course.id,
      moduleId: module.id,
      title: 'Purge Lesson',
      position: 1,
      status: ContentStatus.ACTIVE,
      audience: LessonAudience.STUDENT,
    },
  });
  const subscriptionA = await prisma.subscription.create({
    data: {
      schoolId: schoolA.id,
      courseId: course.id,
      startDate: new Date('2020-01-01'),
      endDate: new Date('2099-12-31'),
      maxDeliveries: 10,
    },
  });
  const delivery = await prisma.delivery.create({
    data: {
      schoolId: schoolA.id,
      courseId: course.id,
      label: 'Purge Delivery',
      academicYear: '2026-27',
      status: DeliveryStatus.ACTIVE,
    },
  });
  await prisma.deliveryTeacher.create({
    data: { schoolId: schoolA.id, deliveryId: delivery.id, teacherId: teacher.id },
  });
  await prisma.deliveryEnrollment.create({
    data: {
      schoolId: schoolA.id,
      deliveryId: delivery.id,
      studentId: student.id,
      status: EnrollmentStatus.ACTIVE,
    },
  });
  await prisma.deliveryLessonRelease.create({
    data: {
      schoolId: schoolA.id,
      deliveryId: delivery.id,
      courseId: course.id,
      lessonId: lesson.id,
    },
  });
  await prisma.deliveryLessonTeaching.create({
    data: {
      schoolId: schoolA.id,
      deliveryId: delivery.id,
      courseId: course.id,
      lessonId: lesson.id,
      taughtById: teacher.id,
    },
  });
  await prisma.lessonCompletion.create({
    data: {
      schoolId: schoolA.id,
      deliveryId: delivery.id,
      studentId: student.id,
      courseId: course.id,
      lessonId: lesson.id,
    },
  });
  const assignment = await prisma.assignment.create({
    data: {
      schoolId: schoolA.id,
      deliveryId: delivery.id,
      courseId: course.id,
      lessonId: lesson.id,
      title: 'Purge Assignment',
      status: AssignmentStatus.DRAFT,
    },
  });
  const item = await prisma.assignmentItem.create({
    data: {
      assignmentId: assignment.id,
      position: 1,
      type: ItemType.TEXT,
      prompt: 'Purge answer',
    },
  });
  await prisma.assignment.update({
    where: { id: assignment.id },
    data: {
      status: AssignmentStatus.PUBLISHED,
      dueAt: new Date('2026-12-31'),
      publishedAt: new Date(),
    },
  });
  const submission = await prisma.submission.create({
    data: {
      schoolId: schoolA.id,
      assignmentId: assignment.id,
      deliveryId: delivery.id,
      studentId: student.id,
      status: SubmissionStatus.SUBMITTED,
      submittedAt: new Date(),
      dueAtAtSubmission: new Date('2026-12-31'),
    },
  });
  // Graded work is frozen by triggers; the purge must still remove it.
  await prisma.submission.update({
    where: { id: submission.id },
    data: {
      status: SubmissionStatus.GRADED,
      gradePercent: 100,
      gradedById: teacher.id,
      gradedAt: new Date(),
    },
  });
  await prisma.submissionAnswer.create({
    data: {
      schoolId: schoolA.id,
      submissionId: submission.id,
      assignmentId: assignment.id,
      itemId: item.id,
      answerText: 'Answer',
    },
  });
  const file = await prisma.submissionFile.create({
    data: {
      schoolId: schoolA.id,
      submissionId: submission.id,
      assignmentId: assignment.id,
      itemId: item.id,
      storageKey: `submissions/${schoolA.id}/${randomUUID()}`,
      filename: 'answer.txt',
      mimeType: 'text/plain',
      sizeBytes: 10,
    },
  });

  return { schoolA, schoolB, subscriptionA, file };
}
