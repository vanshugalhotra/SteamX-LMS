/**
 * Covers delivery assignment creation, lifecycle, content locks, and counts. Role and tenant
 * checks per route live in the access matrix.
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import { PERMISSION } from '../../src/auth/permissions.js';
import type { Env } from '../../src/config/env.schema.js';
import {
  AssignmentStatus,
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  LessonAudience,
  Prisma,
  PrismaClient,
  SubmissionStatus,
} from '../../src/generated/prisma/client.js';
import { LessonsService } from '../../src/curriculum/lessons/lessons.service.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  createTestTeacher,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TwoSchoolFixture,
  type TestUserFixture,
} from '../support/factories/fixtures.js';
import { createTestApp } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import { loginAsCookie } from '../support/login.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';
import { grantPermissions } from '../support/setup/grant-permissions.js';

const textBlueprint = {
  items: [{ type: 'TEXT', prompt: 'Explain your answer.', config: { maxLength: 2000 } }],
  rubric: null,
  allowResubmission: false,
};

const choiceBlueprint = {
  items: [
    {
      type: 'SINGLE_CHOICE',
      prompt: 'Choose the answer.',
      options: [
        { text: 'Correct', isCorrect: true },
        { text: 'Incorrect', isCorrect: false },
      ],
    },
  ],
  rubric: null,
  allowResubmission: false,
};

const rubricBlueprint = {
  items: [{ type: 'TEXT', prompt: 'Explain your answer.', config: { maxLength: 2000 } }],
  rubric: [
    { name: 'Knowledge', description: 'Original knowledge text' },
    { name: 'Thinking', description: null },
    { name: 'Application', description: null },
    { name: 'Communication', description: null },
  ],
  allowResubmission: false,
};

const dueAt = '2099-12-31T23:59:59.000Z';

describe('Delivery assignment endpoints (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let setupClient: PrismaClient;
  let setupPool: Pool;
  let fixture: TwoSchoolFixture;
  let extraTeacher: TestUserFixture;
  let origin: string;
  let teacherCookie: string;
  let extraTeacherCookie: string;
  let deliveryId: string;
  let secondDeliveryId: string;
  let courseId: string;
  let moduleId: string;
  let lessonId: string;
  let teacherOnlyLessonId: string;
  let subscriptionId: string;
  let revokeTeacherPermission: (() => Promise<void>) | undefined;
  const courseIds: string[] = [];
  const deliveryIds: string[] = [];
  const templateIds: string[] = [];
  const assignmentIds: string[] = [];

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('Delivery assignment e2e tests require DATABASE_URL.');
    }
    setupPool = new Pool({ connectionString: databaseUrl });
    setupClient = new PrismaClient({ adapter: new PrismaPg(setupPool) });
    await setupClient.$connect();
    revokeTeacherPermission = (
      await grantPermissions(setupClient, 'teacher', [PERMISSION.ASSIGNMENT_MANAGE])
    ).revoke;

    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    const config = app.get<ConfigService<Env, true>>(ConfigService);
    origin = config.get('CORS_ORIGINS', { infer: true })[0] ?? '';
    if (!origin) {
      throw new Error('Delivery assignment e2e tests require a configured CORS_ORIGINS entry.');
    }
    fixture = await createTwoSchoolFixture(prisma);

    const course = await prisma.course.create({
      data: { title: `Assignment e2e ${randomUUID()}`, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    courseId = course.id;
    courseIds.push(courseId);
    const subscription = await prisma.subscription.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        courseId,
        startDate: new Date('2000-01-01T00:00:00.000Z'),
        endDate: new Date('2099-12-31T00:00:00.000Z'),
        maxDeliveries: 1000,
      },
      select: { id: true },
    });
    subscriptionId = subscription.id;
    deliveryId = await createDelivery();
    secondDeliveryId = await createDelivery();
    const module = await prisma.module.create({
      data: { courseId, title: `Assignment module ${randomUUID()}`, position: 1 },
      select: { id: true },
    });
    moduleId = module.id;
    await prisma.module.update({
      where: { id: moduleId },
      data: { status: ContentStatus.ACTIVE },
    });
    const lesson = await prisma.lesson.create({
      data: {
        courseId,
        moduleId,
        title: `Student lesson ${randomUUID()}`,
        position: 1,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      },
      select: { id: true },
    });
    lessonId = lesson.id;
    const teacherOnlyLesson = await prisma.lesson.create({
      data: {
        courseId,
        moduleId,
        title: `Teacher-only lesson ${randomUUID()}`,
        position: 2,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.TEACHER_ONLY,
      },
      select: { id: true },
    });
    teacherOnlyLessonId = teacherOnlyLesson.id;

    const hash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    extraTeacher = await prisma.$transaction((tx) =>
      createTestTeacher(tx, fixture.schoolA.school.id, hash, 'Assignment peer teacher'),
    );
    await prisma.deliveryTeacher.createMany({
      data: [
        { schoolId: fixture.schoolA.school.id, deliveryId, teacherId: fixture.schoolA.teacher.id },
        { schoolId: fixture.schoolA.school.id, deliveryId, teacherId: extraTeacher.id },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: secondDeliveryId,
          teacherId: fixture.schoolA.teacher.id,
        },
      ],
    });
    await prisma.deliveryEnrollment.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        studentId: fixture.schoolA.student.id,
        enrolledById: fixture.schoolA.teacher.id,
      },
    });
    [teacherCookie, extraTeacherCookie] = await Promise.all([
      loginAsCookie(app, fixture.schoolA.teacher),
      loginAsCookie(app, extraTeacher),
    ]);
  });

  afterAll(async () => {
    if (fixture) {
      await prisma.$transaction(async (tx) => {
        await tx.submissionAnswer.deleteMany({
          where: { submission: { assignmentId: { in: assignmentIds } } },
        });
        await tx.submissionFile.deleteMany({
          where: { submission: { assignmentId: { in: assignmentIds } } },
        });
        await tx.submission.deleteMany({ where: { assignmentId: { in: assignmentIds } } });
        await tx.deliveryEnrollment.deleteMany({
          where: { deliveryId: { in: deliveryIds } },
        });
        await tx.assignment.updateMany({
          where: { id: { in: assignmentIds }, status: AssignmentStatus.PUBLISHED },
          data: { status: AssignmentStatus.UNPUBLISHED },
        });
        await tx.assignmentItemOption.deleteMany({
          where: { item: { is: { assignmentId: { in: assignmentIds } } } },
        });
        await tx.assignmentItem.deleteMany({ where: { assignmentId: { in: assignmentIds } } });
        await tx.assignment.deleteMany({ where: { id: { in: assignmentIds } } });
        await tx.assignmentTemplate.deleteMany({ where: { id: { in: templateIds } } });
        await tx.deliveryTeacher.deleteMany({ where: { deliveryId: { in: deliveryIds } } });
        await tx.delivery.deleteMany({ where: { id: { in: deliveryIds } } });
        await tx.subscription.deleteMany({ where: { id: subscriptionId } });
        await tx.lesson.deleteMany({ where: { courseId: { in: courseIds } } });
        await tx.module.deleteMany({ where: { courseId: { in: courseIds } } });
        await tx.course.deleteMany({ where: { id: { in: courseIds } } });
      });
      await cleanupFixtures(
        prisma,
        [
          fixture.admin.id,
          fixture.schoolA.teacher.id,
          fixture.schoolA.student.id,
          fixture.schoolB.teacher.id,
          fixture.schoolB.student.id,
          extraTeacher?.id,
        ].filter((id): id is string => id !== undefined),
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id],
      );
    }
    await app?.close();
    await revokeTeacherPermission?.();
    await setupClient?.$disconnect();
    await setupPool?.end();
  });

  function createDelivery(): Promise<string> {
    const nextYear = 2500 + deliveryIds.length;
    return prisma.delivery
      .create({
        data: {
          schoolId: fixture.schoolA.school.id,
          courseId,
          label: `Assignment delivery ${randomUUID()}`,
          academicYear: `${nextYear}-01`,
          status: DeliveryStatus.ACTIVE,
        },
        select: { id: true },
      })
      .then(({ id }) => {
        deliveryIds.push(id);
        return id;
      });
  }

  function postAssignment(body: object, targetDeliveryId = deliveryId) {
    return request(app.getHttpServer())
      .post(`/api/v1/deliveries/${targetDeliveryId}/assignments`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .send(body);
  }

  function postTemplateCopy(body: object) {
    return request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments/from-template`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .send(body);
  }

  function patchAssignment(id: string, body: object, cookie = teacherCookie) {
    return request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${deliveryId}/assignments/${id}`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send(body);
  }

  function publishAssignment(id: string) {
    return request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments/${id}/publish`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie);
  }

  function unpublishAssignment(id: string) {
    return request(app.getHttpServer())
      .post(`/api/v1/deliveries/${deliveryId}/assignments/${id}/unpublish`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie);
  }

  async function listedAssignment(id: string) {
    const list = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}/assignments`)
      .query({ limit: 100 })
      .set('Cookie', teacherCookie)
      .expect(200);
    return list.body.items.find((item: { id: string }) => item.id === id);
  }

  async function assignmentDetail(id: string) {
    const detail = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}/assignments/${id}`)
      .set('Cookie', teacherCookie)
      .expect(200);
    return detail.body;
  }

  async function createTemplate(
    blueprint: typeof textBlueprint | typeof choiceBlueprint | typeof rubricBlueprint,
    options: { status?: ContentStatus; forCourseId?: string } = {},
  ): Promise<string> {
    const template = await prisma.assignmentTemplate.create({
      data: {
        courseId: options.forCourseId ?? courseId,
        title: `Template ${randomUUID()}`,
        status: options.status ?? ContentStatus.ACTIVE,
        blueprint: JSON.parse(JSON.stringify(blueprint)) as Prisma.InputJsonValue,
        createdById: fixture.admin.id,
      },
      select: { id: true },
    });
    templateIds.push(template.id);
    return template.id;
  }

  it('protects assignment creates with an optional client id', async () => {
    const id = randomUUID();
    const created = await postAssignment({ id, title: 'Client ID assignment' }).expect(201);
    assignmentIds.push(created.body.id);
    expect(created.body.id).toBe(id);

    expectError(
      await postAssignment({ id, title: 'Repeated client ID assignment' }),
      409,
      'DUPLICATE_REQUEST',
    );

    const parallelId = randomUUID();
    const body = { id: parallelId, title: 'Parallel client ID assignment' };
    const parallel = await Promise.all([postAssignment(body), postAssignment(body)]);
    expect(parallel.map((response) => response.status).sort((a, b) => a - b)).toEqual([201, 409]);
    const success = parallel.find((response) => response.status === 201);
    expect(success).toBeDefined();
    assignmentIds.push(success!.body.id);
    const failure = parallel.find((response) => response.status === 409);
    expect(failure).toBeDefined();
    expect(failure!.body.code).toBe('DUPLICATE_REQUEST');

    expectError(
      await postAssignment({ id: 'not-a-uuid', title: 'Invalid client ID' }),
      400,
      'VALIDATION_ERROR',
    );
    // Regression: a null id used to reach Prisma as `id: null` and return 500.
    expectError(
      await postAssignment({ id: null, title: 'Null client ID' }),
      400,
      'VALIDATION_ERROR',
    );

    const reusableId = randomUUID();
    expectError(await postAssignment({ id: reusableId, title: '' }), 400, 'VALIDATION_ERROR');
    const reusable = await postAssignment({
      id: reusableId,
      title: 'Reusable assignment ID',
    }).expect(201);
    assignmentIds.push(reusable.body.id);
    expect(reusable.body.id).toBe(reusableId);

    const foreignId = randomUUID();
    const inFirstDelivery = await postAssignment(
      { id: foreignId, title: 'First delivery assignment' },
      deliveryId,
    ).expect(201);
    assignmentIds.push(inFirstDelivery.body.id);
    expectError(
      await postAssignment({ id: foreignId, title: 'Other delivery assignment' }, secondDeliveryId),
      409,
      'DUPLICATE_REQUEST',
    );
  });

  it('serializes parallel assignment item replacements', async () => {
    const draft = await postAssignment({ title: 'Parallel save draft' }).expect(201);
    assignmentIds.push(draft.body.id);

    const saves = await Promise.all([
      patchAssignment(draft.body.id, { items: textBlueprint.items }),
      patchAssignment(draft.body.id, { items: choiceBlueprint.items }),
    ]);
    expect(saves.map((response) => response.status).sort((a, b) => a - b)).toEqual([200, 200]);

    const saved = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}/assignments/${draft.body.id}`)
      .set('Cookie', teacherCookie)
      .expect(200);
    const prompts = (saved.body.items as Array<{ prompt: string }>).map((item) => item.prompt);
    expect(prompts).toHaveLength(1);
    expect(['Explain your answer.', 'Choose the answer.']).toContain(prompts[0]);
    expect(new Set(prompts).size).toBe(1);
  });

  it('creates drafts with course-scoped module and lesson anchors', async () => {
    const draft = await postAssignment({ title: '  Incomplete draft  ' }).expect(201);
    assignmentIds.push(draft.body.id);
    expect(draft.body).toMatchObject({
      title: 'Incomplete draft',
      status: AssignmentStatus.DRAFT,
      items: [],
      rubric: null,
      allowResubmission: false,
      contentEditable: true,
    });
    await patchAssignment(draft.body.id, { title: 'Draft metadata edit' }).expect(200);

    const moduleDraft = await postAssignment({ title: 'Module anchor', moduleId }).expect(201);
    assignmentIds.push(moduleDraft.body.id);
    const lessonDraft = await postAssignment({ title: 'Lesson anchor', lessonId }).expect(201);
    assignmentIds.push(lessonDraft.body.id);

    const otherCourse = await prisma.course.create({
      data: { title: `Other course ${randomUUID()}`, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    courseIds.push(otherCourse.id);
    const otherModule = await prisma.module.create({
      data: { courseId: otherCourse.id, title: 'Foreign anchor', position: 1 },
      select: { id: true },
    });
    await prisma.module.update({
      where: { id: otherModule.id },
      data: { status: ContentStatus.ACTIVE },
    });
    const otherLesson = await prisma.lesson.create({
      data: {
        courseId: otherCourse.id,
        moduleId: otherModule.id,
        title: 'Foreign lesson anchor',
        position: 1,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      },
      select: { id: true },
    });
    expectError(
      await postAssignment({ title: 'Foreign module', moduleId: otherModule.id }),
      404,
      'NOT_FOUND',
    );
    expectError(
      await postAssignment({ title: 'Foreign lesson', lessonId: otherLesson.id }),
      404,
      'NOT_FOUND',
    );
    expectError(
      await postAssignment({ title: 'Both anchors', moduleId, lessonId }),
      400,
      'VALIDATION_ERROR',
    );
    const unused = await postAssignment({ title: 'Unused assignment' }).expect(201);
    assignmentIds.push(unused.body.id);
    await request(app.getHttpServer())
      .delete(`/api/v1/deliveries/${deliveryId}/assignments/${unused.body.id}`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .expect(204);
  });

  it('copies templates with text-only rubric overrides and shows teachers their source and answer keys', async () => {
    const templateId = await createTemplate(rubricBlueprint);
    const copy = await postTemplateCopy({
      templateId,
      title: 'Copied assignment',
      dueAt,
      rubric: [
        { name: 'Knowledge updated', description: 'Updated description' },
        { name: 'Thinking', description: null },
        { name: 'Application', description: null },
        { name: 'Communication', description: null },
      ],
    }).expect(201);
    assignmentIds.push(copy.body.id);
    expect(copy.body).toMatchObject({
      title: 'Copied assignment',
      status: AssignmentStatus.DRAFT,
      rubric: [
        { name: 'Knowledge updated', description: 'Updated description' },
        { name: 'Thinking', description: null },
        { name: 'Application', description: null },
        { name: 'Communication', description: null },
      ],
      items: [{ position: 1, options: [] }],
      sourceTemplateId: templateId,
      contentEditable: false,
    });
    expect((await listedAssignment(copy.body.id)).sourceTemplateId).toBe(templateId);
    expectError(
      await postTemplateCopy({ templateId }),
      409,
      'TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY',
    );
    expectError(
      await patchAssignment(copy.body.id, { items: textBlueprint.items }),
      409,
      'ASSIGNMENT_CONTENT_LOCKED',
    );
    await patchAssignment(copy.body.id, {
      rubric: [
        { name: 'One', description: null },
        { name: 'Two', description: null },
        { name: 'Three', description: null },
        { name: 'Four', description: null },
      ],
    }).expect(200);
    const choiceTemplate = await createTemplate(choiceBlueprint);
    const choiceCopy = await postTemplateCopy({ templateId: choiceTemplate }).expect(201);
    assignmentIds.push(choiceCopy.body.id);
    expect(choiceCopy.body.items[0].options).toMatchObject([
      { position: 1, text: 'Correct', isCorrect: true },
      { position: 2, text: 'Incorrect', isCorrect: false },
    ]);
    const noRubricTemplate = await createTemplate(textBlueprint);
    expectError(
      await postTemplateCopy({
        templateId: noRubricTemplate,
        rubric: [
          { name: 'One', description: null },
          { name: 'Two', description: null },
          { name: 'Three', description: null },
          { name: 'Four', description: null },
        ],
      }),
      400,
      'VALIDATION_ERROR',
    );
    const inactiveTemplate = await createTemplate(textBlueprint, { status: ContentStatus.DRAFT });
    expectError(await postTemplateCopy({ templateId: inactiveTemplate }), 404, 'NOT_FOUND');
    const otherCourse = await prisma.course.create({
      data: { title: `Template course ${randomUUID()}`, status: ContentStatus.ACTIVE },
      select: { id: true },
    });
    courseIds.push(otherCourse.id);
    const foreignTemplate = await createTemplate(textBlueprint, { forCourseId: otherCourse.id });
    expectError(await postTemplateCopy({ templateId: foreignTemplate }), 404, 'NOT_FOUND');
  });

  it('rejects a publish whose anchor lesson became TEACHER_ONLY after the app check', async () => {
    const draft = await postAssignment({
      title: 'Anchor changed mid-publish',
      lessonId: teacherOnlyLessonId,
      dueAt,
      blueprint: textBlueprint,
    }).expect(201);
    assignmentIds.push(draft.body.id);
    // Simulates the race: the app check still sees STUDENT, the DB row is TEACHER_ONLY.
    const lessons = app.get(LessonsService);
    const anchorCheck = vi.spyOn(lessons, 'findAssignmentAnchor').mockResolvedValueOnce({
      id: teacherOnlyLessonId,
      courseId,
      audience: LessonAudience.STUDENT,
    });
    try {
      expectError(
        await publishAssignment(draft.body.id),
        409,
        'ASSIGNMENT_LESSON_NOT_STUDENT_FACING',
      );
    } finally {
      anchorCheck.mockRestore();
    }
  });

  /**
   * Runs `edit` in an open DB transaction that holds the assignment row lock, starts a publish that
   * reads the old committed row and then waits on that lock, and commits the edit only once the
   * publish is blocked. This is the save-while-publishing race, on a real second connection.
   */
  async function publishDuringConcurrentEdit(
    assignmentId: string,
    edit: (client: PoolClient) => Promise<void>,
  ) {
    const client = await setupPool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE assignments SET title = title WHERE id = $1', [assignmentId]);
      await edit(client);
      const publish = publishAssignment(assignmentId).then((response) => response);
      await waitForBlockedAssignmentLock();
      await client.query('COMMIT');
      return await publish;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /** Polls on its own connection: pg_stat_activity is frozen inside an open transaction. */
  async function waitForBlockedAssignmentLock(): Promise<void> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const { rows } = await setupPool.query<{ waiting: number }>(
        `SELECT count(*)::int AS waiting
         FROM pg_stat_activity
         WHERE datname = current_database()
           AND wait_event_type = 'Lock'
           AND query ILIKE '%FROM "assignments"%FOR NO KEY UPDATE%'`,
      );
      if ((rows[0]?.waiting ?? 0) > 0) {
        return;
      }
      await new Promise((resolve) => setImmediate(resolve));
    }
    throw new Error('Publish never waited on the assignment row lock.');
  }

  it('re-validates publish against content edited while the publish waited', async () => {
    const clearedDueDate = await postAssignment({
      title: 'Due date cleared mid-publish',
      dueAt,
      blueprint: choiceBlueprint,
    }).expect(201);
    assignmentIds.push(clearedDueDate.body.id);
    const dueDateRace = await publishDuringConcurrentEdit(clearedDueDate.body.id, (client) =>
      client
        .query('UPDATE assignments SET due_at = NULL WHERE id = $1', [clearedDueDate.body.id])
        .then(() => undefined),
    );
    expectError(dueDateRace, 409, 'ASSIGNMENT_DUE_DATE_REQUIRED');

    const lostAnswerKey = await postAssignment({
      title: 'Answer key removed mid-publish',
      dueAt,
      blueprint: choiceBlueprint,
    }).expect(201);
    assignmentIds.push(lostAnswerKey.body.id);
    const blueprintRace = await publishDuringConcurrentEdit(lostAnswerKey.body.id, (client) =>
      client
        .query(
          `UPDATE assignment_item_options SET is_correct = false
           WHERE item_id IN (SELECT id FROM assignment_items WHERE assignment_id = $1)`,
          [lostAnswerKey.body.id],
        )
        .then(() => undefined),
    );
    expectError(blueprintRace, 409, 'ASSIGNMENT_BLUEPRINT_INVALID');
    const stored = await prisma.assignment.findUniqueOrThrow({
      where: { id: lostAnswerKey.body.id },
      select: { status: true },
    });
    expect(stored.status).toBe(AssignmentStatus.DRAFT);
  });

  it('validates publish checklist order, retries lifecycle operations, and locks content', async () => {
    const noDueDate = await postAssignment({
      title: 'No due date',
      blueprint: textBlueprint,
    }).expect(201);
    assignmentIds.push(noDueDate.body.id);
    expectError(await publishAssignment(noDueDate.body.id), 409, 'ASSIGNMENT_DUE_DATE_REQUIRED');
    expectError(
      await unpublishAssignment(noDueDate.body.id),
      409,
      'ASSIGNMENT_UNPUBLISHED_FROM_DRAFT',
    );

    const incomplete = await postAssignment({
      title: 'Incomplete',
      dueAt,
      blueprint: { items: [], rubric: null },
    }).expect(201);
    assignmentIds.push(incomplete.body.id);
    expectError(await publishAssignment(incomplete.body.id), 409, 'ASSIGNMENT_BLUEPRINT_INVALID');

    const teacherOnly = await postAssignment({
      title: 'Teacher lesson',
      lessonId: teacherOnlyLessonId,
      dueAt,
      blueprint: textBlueprint,
    }).expect(201);
    assignmentIds.push(teacherOnly.body.id);
    expectError(
      await publishAssignment(teacherOnly.body.id),
      409,
      'ASSIGNMENT_LESSON_NOT_STUDENT_FACING',
    );

    const own = await postAssignment({
      title: 'Published assignment',
      dueAt,
      blueprint: choiceBlueprint,
    }).expect(201);
    assignmentIds.push(own.body.id);
    expect(own.body.sourceTemplateId).toBeNull();
    expect(own.body.items[0].options[0].isCorrect).toBe(true);
    const published = await publishAssignment(own.body.id).expect(200);
    expect(published.body.status).toBe(AssignmentStatus.PUBLISHED);
    expect(published.body.publishedAt).toBeTruthy();
    expect(published.body.items[0].position).toBe(1);
    const originalPublishedAt = published.body.publishedAt;
    expect((await publishAssignment(own.body.id).expect(200)).body.publishedAt).toBe(
      originalPublishedAt,
    );
    await patchAssignment(own.body.id, { title: 'Metadata is always editable' }).expect(200);
    expectError(
      await patchAssignment(own.body.id, { items: textBlueprint.items }),
      409,
      'ASSIGNMENT_CONTENT_LOCKED',
    );
    const unpublished = await unpublishAssignment(own.body.id).expect(200);
    expect(unpublished.body.status).toBe(AssignmentStatus.UNPUBLISHED);
    expect(unpublished.body.publishedAt).toBe(originalPublishedAt);
    await patchAssignment(own.body.id, { title: 'Unpublished metadata edit' }).expect(200);
    const originalItemId = unpublished.body.items[0].id;
    const edited = await patchAssignment(own.body.id, { items: choiceBlueprint.items }).expect(200);
    expect(edited.body.items[0].id).not.toBe(originalItemId);
    expect((await unpublishAssignment(own.body.id).expect(200)).body.status).toBe(
      AssignmentStatus.UNPUBLISHED,
    );
    const republished = await publishAssignment(own.body.id).expect(200);
    expect(republished.body.publishedAt).toBe(originalPublishedAt);

    const removable = await postAssignment({
      title: 'Published but unused',
      dueAt,
      blueprint: choiceBlueprint,
    }).expect(201);
    assignmentIds.push(removable.body.id);
    await publishAssignment(removable.body.id).expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/deliveries/${deliveryId}/assignments/${removable.body.id}`)
      .set('Origin', origin)
      .set('Cookie', teacherCookie)
      .expect(204);
  });

  /** Publishes a one-question MCQ in the shared delivery and gives the student a graded submission. */
  async function publishedWithGradedSubmission(): Promise<string> {
    const created = await postAssignment({
      title: `Submitted ${randomUUID()}`,
      dueAt,
      blueprint: choiceBlueprint,
    }).expect(201);
    assignmentIds.push(created.body.id);
    await publishAssignment(created.body.id).expect(200);
    await prisma.submission.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId,
        assignmentId: created.body.id,
        studentId: fixture.schoolA.student.id,
      },
    });
    await prisma.submission.updateMany({
      where: { assignmentId: created.body.id },
      data: {
        status: SubmissionStatus.GRADED,
        gradePercent: new Prisma.Decimal(100),
        gradedAt: new Date(),
        gradedById: fixture.schoolA.teacher.id,
      },
    });
    return created.body.id as string;
  }

  it('counts items, submissions, and graded work in the assignment list', async () => {
    const assignmentId = await publishedWithGradedSubmission();
    const counts = { itemCount: 1, submissionCount: 1, submittedCount: 1, gradedCount: 1 };
    expect(await listedAssignment(assignmentId)).toMatchObject(counts);
    expect(await assignmentDetail(assignmentId)).toMatchObject(counts);

    await prisma.submission.updateMany({
      where: { assignmentId },
      data: {
        status: SubmissionStatus.SUBMITTED,
        gradePercent: null,
        gradedAt: null,
        gradedById: null,
      },
    });
    expect(await listedAssignment(assignmentId)).toMatchObject({ ...counts, gradedCount: 0 });
  });

  it('counts a removed student only in submissionCount, which locks content', async () => {
    const assignmentId = await publishedWithGradedSubmission();
    const enrollment = { deliveryId, studentId: fixture.schoolA.student.id };
    await prisma.deliveryEnrollment.updateMany({
      where: enrollment,
      data: { status: EnrollmentStatus.REMOVED, endedAt: new Date() },
    });
    try {
      const counts = { submissionCount: 1, submittedCount: 0, gradedCount: 0 };
      expect(await listedAssignment(assignmentId)).toMatchObject(counts);
      expect(await assignmentDetail(assignmentId)).toMatchObject(counts);
    } finally {
      await prisma.deliveryEnrollment.updateMany({
        where: enrollment,
        data: { status: EnrollmentStatus.ACTIVE, endedAt: null },
      });
    }
  });

  it('reports whether the linked lesson or module is open to students, whatever the status', async () => {
    const create = async (anchor: object): Promise<string> => {
      const created = await postAssignment({ title: `Anchor ${randomUUID()}`, ...anchor }).expect(
        201,
      );
      assignmentIds.push(created.body.id);
      return created.body.id as string;
    };
    const unanchored = await create({});
    const onLesson = await create({ lessonId });
    const onModule = await create({ moduleId });
    const onTeacherLesson = await create({ lessonId: teacherOnlyLessonId });
    const released = async (id: string): Promise<boolean> => {
      const { anchorReleased } = await assignmentDetail(id);
      expect((await listedAssignment(id)).anchorReleased).toBe(anchorReleased);
      return anchorReleased as boolean;
    };

    expect(await released(unanchored)).toBe(true);
    expect(await released(onLesson)).toBe(false);
    expect(await released(onModule)).toBe(false);

    const release = { schoolId: fixture.schoolA.school.id, courseId, lessonId };
    // A release in another delivery must not count here.
    await prisma.deliveryLessonRelease.create({
      data: { ...release, deliveryId: secondDeliveryId, releasedById: fixture.schoolA.teacher.id },
    });
    try {
      expect(await released(onLesson)).toBe(false);
      await prisma.deliveryLessonRelease.create({
        data: { ...release, deliveryId, releasedById: fixture.schoolA.teacher.id },
      });
      expect(await released(onLesson)).toBe(true);
      expect(await released(onModule)).toBe(true);
      expect(await released(onTeacherLesson)).toBe(false);
    } finally {
      await prisma.deliveryLessonRelease.deleteMany({ where: { lessonId } });
    }
  });

  it('locks content and blocks deletion once a submission exists, even after unpublishing', async () => {
    const assignmentId = await publishedWithGradedSubmission();
    await unpublishAssignment(assignmentId).expect(200);

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}/assignments/${assignmentId}`)
      .set('Cookie', teacherCookie)
      .expect(200);
    expect(detail.body.contentEditable).toBe(false);
    await patchAssignment(assignmentId, { title: 'Metadata with submission' }).expect(200);
    expectError(
      await patchAssignment(assignmentId, { items: textBlueprint.items }),
      409,
      'ASSIGNMENT_CONTENT_LOCKED',
    );
    expectError(
      await request(app.getHttpServer())
        .delete(`/api/v1/deliveries/${deliveryId}/assignments/${assignmentId}`)
        .set('Origin', origin)
        .set('Cookie', teacherCookie),
      409,
      'ASSIGNMENT_HAS_SUBMISSIONS',
    );
  });

  it('lets every active teacher of the delivery manage its assignments', async () => {
    const created = await postAssignment({ title: 'Shared delivery draft' }).expect(201);
    assignmentIds.push(created.body.id);
    await patchAssignment(
      created.body.id,
      { title: 'Peer teacher edit' },
      extraTeacherCookie,
    ).expect(200);
  });

  it('returns 404 for an assignment requested through another delivery the teacher teaches', async () => {
    const other = await postAssignment(
      { title: 'Second delivery assignment' },
      secondDeliveryId,
    ).expect(201);
    assignmentIds.push(other.body.id);
    expectError(
      await request(app.getHttpServer())
        .get(`/api/v1/deliveries/${deliveryId}/assignments/${other.body.id}`)
        .set('Cookie', teacherCookie),
      404,
      'NOT_FOUND',
    );
  });

  it('keeps reads but rejects every write with 403, before 404, once the subscription has ended', async () => {
    const draft = await postAssignment({ title: 'Before expiry' }).expect(201);
    assignmentIds.push(draft.body.id);
    await prisma.subscription.update({
      where: { id: subscriptionId },
      data: { endDate: new Date('2000-01-02T00:00:00.000Z') },
    });
    try {
      await request(app.getHttpServer())
        .get(`/api/v1/deliveries/${deliveryId}/assignments/${draft.body.id}`)
        .set('Cookie', teacherCookie)
        .expect(200);
      expectError(await postAssignment({ title: 'Expired create' }), 403, 'SUBSCRIPTION_EXPIRED');
      expectError(
        await patchAssignment(draft.body.id, { title: 'Expired write' }),
        403,
        'SUBSCRIPTION_EXPIRED',
      );
      // Order 401, 403, 404: an expired school gets 403 even for an assignment id that does not exist.
      const missingId = randomUUID();
      expectError(
        await patchAssignment(missingId, { title: 'Expired write' }),
        403,
        'SUBSCRIPTION_EXPIRED',
      );
      expectError(await publishAssignment(missingId), 403, 'SUBSCRIPTION_EXPIRED');
      expectError(await unpublishAssignment(missingId), 403, 'SUBSCRIPTION_EXPIRED');
      expectError(
        await request(app.getHttpServer())
          .delete(`/api/v1/deliveries/${deliveryId}/assignments/${missingId}`)
          .set('Origin', origin)
          .set('Cookie', teacherCookie),
        403,
        'SUBSCRIPTION_EXPIRED',
      );
    } finally {
      await prisma.subscription.update({
        where: { id: subscriptionId },
        data: { endDate: new Date('2099-12-31T00:00:00.000Z') },
      });
    }
  });

  it('rejects creating and publishing in an inactive delivery', async () => {
    const inactiveDeliveryId = await createDelivery();
    await prisma.deliveryTeacher.create({
      data: {
        schoolId: fixture.schoolA.school.id,
        deliveryId: inactiveDeliveryId,
        teacherId: fixture.schoolA.teacher.id,
      },
    });
    const draft = await postAssignment(
      { title: 'Ready to publish', dueAt, blueprint: textBlueprint },
      inactiveDeliveryId,
    ).expect(201);
    assignmentIds.push(draft.body.id);
    await prisma.delivery.update({
      where: { id: inactiveDeliveryId },
      data: { status: DeliveryStatus.INACTIVE },
    });

    expectError(
      await postAssignment({ title: 'Inactive delivery' }, inactiveDeliveryId),
      409,
      'DELIVERY_NOT_ACTIVE',
    );
    expectError(
      await request(app.getHttpServer())
        .post(`/api/v1/deliveries/${inactiveDeliveryId}/assignments/${draft.body.id}/publish`)
        .set('Origin', origin)
        .set('Cookie', teacherCookie),
      409,
      'DELIVERY_NOT_ACTIVE',
    );
  });
});
