import { randomUUID } from 'node:crypto';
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
  UserStatus,
  UserType,
} from '../../src/generated/prisma/client.js';
import { DB_STATEMENT_TIMEOUT_MILLISECONDS } from '../../src/config/app-constants.js';
import { SchoolsRepository } from '../../src/schools/schools.repository.js';
import { createTestApp } from '../support/create-test-app.js';

describe('purge_school (database)', () => {
  let prisma: PrismaService;
  let app: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('purges only the inactive school and enqueues one prefix instead of file keys', async () => {
    const fixture = await seedPurgeFixture(prisma);
    await prisma.subscription.update({
      where: { id: fixture.subscriptionA.id },
      data: { endDate: new Date('2020-12-31') },
    });
    const centralBefore = await centralCounts(prisma);
    const platformBefore = await prisma.user.count({
      where: { userType: UserType.PLATFORM_STAFF },
    });

    const startedAt = Date.now();
    const rows = await prisma.$queryRaw<Array<{ counts: Record<string, number> }>>(Prisma.sql`
      SELECT purge_school(${fixture.schoolA.id}::uuid) AS counts
    `);
    const durationMs = Date.now() - startedAt;
    const counts = rows[0]?.counts;
    expect(counts).toBeDefined();
    if (!counts) {
      throw new Error('purge_school returned no counts');
    }

    expect(counts.submission_files).toBe(1);
    expect(counts.submission_answers).toBe(1);
    expect(counts.submissions).toBe(1);
    expect(counts.assignments).toBe(1);
    expect(counts.schools).toBe(1);
    expect(durationMs).toBeGreaterThanOrEqual(0);

    await expect(
      prisma.school.findUnique({ where: { id: fixture.schoolA.id } }),
    ).resolves.toBeNull();
    await expect(prisma.user.count({ where: { schoolId: fixture.schoolA.id } })).resolves.toBe(0);
    await expect(
      prisma.classSection.count({ where: { schoolId: fixture.schoolA.id } }),
    ).resolves.toBe(0);
    await expect(prisma.delivery.count({ where: { schoolId: fixture.schoolA.id } })).resolves.toBe(
      0,
    );
    await expect(
      prisma.submission.count({ where: { schoolId: fixture.schoolA.id } }),
    ).resolves.toBe(0);

    await expect(
      prisma.school.findUnique({ where: { id: fixture.schoolB.id } }),
    ).resolves.not.toBeNull();
    await expect(prisma.user.count({ where: { userType: UserType.PLATFORM_STAFF } })).resolves.toBe(
      platformBefore,
    );
    await expect(centralCounts(prisma)).resolves.toEqual(centralBefore);

    await expect(
      prisma.storageCleanupQueue.findMany({
        where: { objectKey: `submissions/${fixture.schoolA.id}/` },
      }),
    ).resolves.toHaveLength(1);
    await expect(
      prisma.storageCleanupQueue.findMany({
        where: { objectKey: fixture.file.storageKey, isPrefix: false },
      }),
    ).resolves.toHaveLength(0);
  });

  it('refuses active and subscription-backed purges and rolls back a forced failure', async () => {
    const active = await seedPurgeFixture(prisma);
    await prisma.school.update({
      where: { id: active.schoolA.id },
      data: { status: SchoolStatus.ACTIVE },
    });
    await expect(
      prisma.$queryRaw(Prisma.sql`SELECT purge_school(${active.schoolA.id}::uuid)`),
    ).rejects.toMatchObject({ meta: expect.objectContaining({}) });

    await prisma.school.update({
      where: { id: active.schoolA.id },
      data: { status: SchoolStatus.INACTIVE },
    });
    await prisma.subscription.update({
      where: { id: active.subscriptionA.id },
      data: { endDate: new Date('2099-01-01') },
    });
    await expect(
      prisma.$queryRaw(Prisma.sql`SELECT purge_school(${active.schoolA.id}::uuid)`),
    ).rejects.toBeTruthy();

    await prisma.subscription.update({
      where: { id: active.subscriptionA.id },
      data: {
        startDate: new Date('1999-01-01'),
        endDate: new Date('2000-01-01'),
      },
    });

    await prisma.$executeRaw`
      CREATE OR REPLACE FUNCTION public.force_purge_failure()
      RETURNS trigger LANGUAGE plpgsql AS $function$
      BEGIN
        RAISE EXCEPTION 'forced purge failure';
      END;
      $function$
    `;
    await prisma.$executeRaw`
      CREATE TRIGGER trg_force_purge_failure
      BEFORE DELETE ON public.assignments
      FOR EACH ROW EXECUTE FUNCTION public.force_purge_failure()
    `;
    try {
      await expect(
        prisma.$queryRaw(Prisma.sql`SELECT purge_school(${active.schoolA.id}::uuid)`),
      ).rejects.toBeTruthy();
      await expect(
        prisma.school.findUnique({ where: { id: active.schoolA.id } }),
      ).resolves.not.toBeNull();
      await expect(
        prisma.submission.count({ where: { schoolId: active.schoolA.id } }),
      ).resolves.toBe(1);
    } finally {
      await prisma.$executeRaw`DROP TRIGGER IF EXISTS trg_force_purge_failure ON public.assignments`;
      await prisma.$executeRaw`DROP FUNCTION IF EXISTS public.force_purge_failure()`;
    }
  });

  // A real school's purge runs far longer than the 15 s request-wide statement timeout.
  it('runs the repository purge under its own longer statement timeout', async () => {
    const fixture = await seedPurgeFixture(prisma);
    await prisma.subscription.update({
      where: { id: fixture.subscriptionA.id },
      data: { endDate: new Date('2020-12-31') },
    });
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

  it('leaves normal submission-file deletion enqueue behavior intact', async () => {
    const fixture = await seedPurgeFixture(prisma);
    await prisma.submissionFile.delete({ where: { id: fixture.file.id } });
    await expect(
      prisma.storageCleanupQueue.findMany({ where: { objectKey: fixture.file.storageKey } }),
    ).resolves.toHaveLength(1);
  });

  it('does not allow plain deletion of a graded submission', async () => {
    const fixture = await seedPurgeFixture(prisma);
    await expect(
      prisma.submission.delete({ where: { id: fixture.submission.id } }),
    ).rejects.toBeTruthy();
  });
});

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

async function seedPurgeFixture(prisma: PrismaService) {
  const schoolA = await prisma.school.create({
    data: {
      code: `PA${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`,
      name: 'Purge School A',
      city: 'Test',
      state: 'Test',
      postalCode: '00000',
      country: 'Test',
      status: SchoolStatus.INACTIVE,
    },
  });
  const schoolB = await prisma.school.create({
    data: {
      code: `PB${randomUUID().replaceAll('-', '').slice(0, 10).toUpperCase()}`,
      name: 'Purge School B',
      city: 'Test',
      state: 'Test',
      postalCode: '00000',
      country: 'Test',
    },
  });

  const adminRole = await prisma.role.findUniqueOrThrow({ where: { key: 'admin' } });
  const teacherRole = await prisma.role.findUniqueOrThrow({ where: { key: 'teacher' } });
  const studentRole = await prisma.role.findUniqueOrThrow({ where: { key: 'student' } });
  const platform = await prisma.user.create({
    data: {
      steamxId: `ADM${randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`,
      name: 'Purge Admin',
      passwordHash: 'test',
      roleId: adminRole.id,
      userType: UserType.PLATFORM_STAFF,
      mustChangePassword: false,
    },
  });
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
  const enrollment = await prisma.deliveryEnrollment.create({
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

  return {
    schoolA,
    schoolB,
    platform,
    enrollment,
    subscriptionA,
    submission,
    file,
  };
}
