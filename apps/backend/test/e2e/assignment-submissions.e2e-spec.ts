/**
 * Student submit and resubmit, submission files, and teacher grading writes on a real database with
 * in-memory storage. Each test publishes its own assignment, so tests never share submission state.
 * Role and tenant status codes per route live in the access matrix (access-matrix.ts).
 */
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import type { Env } from '../../src/config/env.schema.js';
import {
  AssignmentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  Prisma,
  SubmissionStatus,
} from '../../src/generated/prisma/client.js';
import { StudentSubmissionsRepository } from '../../src/learning/assignments/submissions/student-submissions.repository.js';
import { StorageCleanupQueueService } from '../../src/storage/storage-cleanup-queue.service.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  assignTeacherRow,
  createDeliveryRow,
  createStudentIn,
  createSubscribedCourse,
  endSubscription,
} from '../support/factories/deliveries.js';
import {
  createTestTeacher,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import { createTestApp, getTestStorageService } from '../support/create-test-app.js';
import { expectError } from '../support/expect-error.js';
import type { InMemoryStorageService } from '../support/in-memory-storage.service.js';
import { loginAsCookie } from '../support/login.js';

const FUTURE_DUE = '2099-12-31T23:59:59.000Z';
const PDF_BYTES = Buffer.from('%PDF-1.4 submission');
const PDF_UPLOAD = { filename: 'report.pdf', mimeType: 'application/pdf', sizeBytes: 32 };
const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const RUBRIC = [
  { name: 'Knowledge', description: null },
  { name: 'Thinking', description: null },
  { name: 'Application', description: null },
  { name: 'Communication', description: null },
];

type Blueprint = {
  allowResubmission?: boolean;
  items: Array<Record<string, unknown>>;
  rubric: typeof RUBRIC | null;
};
type PublishedAssignment = { id: string; items: Array<{ id: string; options: { id: string }[] }> };
type FileGroup = { itemId: string; files: Array<{ pendingKey: string; filename: string }> };

const textBlueprint = (allowResubmission = false): Blueprint => ({
  allowResubmission,
  items: [{ type: 'TEXT', prompt: 'Explain.' }],
  rubric: null,
});

const choiceBlueprint = (questions: number, allowResubmission = false): Blueprint => ({
  allowResubmission,
  items: Array.from({ length: questions }, (_, index) => ({
    type: 'SINGLE_CHOICE',
    prompt: `Question ${index + 1}`,
    options: [
      { text: 'Correct', isCorrect: true },
      { text: 'Incorrect', isCorrect: false },
    ],
  })),
  rubric: null,
});

const fileBlueprint = (
  maxFiles: number,
  allowResubmission = false,
  allowedTypes = ['PDF'],
): Blueprint => ({
  allowResubmission,
  items: [
    {
      type: 'FILE_UPLOAD',
      prompt: 'Upload a file.',
      config: { maxFiles, maxSizeMb: 1, allowedTypes },
    },
  ],
  rubric: null,
});

describe('Assignment submissions and grading (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let storage: InMemoryStorageService;
  let fixture: TwoSchoolFixture;
  let origin: string;
  let schoolId: string;
  let studentId: string;
  let otherStudentId: string;
  let courseId: string;
  let subscriptionId: string;
  let deliveryId: string;
  let otherDeliveryId: string;
  let foreignDeliveryId: string;
  let enrollmentId: string;
  let studentCookie: string;
  let teacherCookie: string;
  let foreignStudentCookie: string;

  // The test database is reset per file, so nothing needs teardown.
  beforeAll(async () => {
    app = await createTestApp(AppModule);
    prisma = app.get(PrismaService);
    storage = getTestStorageService(app);
    origin =
      app.get<ConfigService<Env, true>>(ConfigService).get('CORS_ORIGINS', { infer: true })[0] ??
      '';
    fixture = await createTwoSchoolFixture(prisma);
    schoolId = fixture.schoolA.school.id;
    studentId = fixture.schoolA.student.id;

    ({ courseId, subscriptionId } = await createSubscribedCourse(prisma, schoolId));
    deliveryId = await createDeliveryRow(prisma, { schoolId, courseId });
    otherDeliveryId = await createDeliveryRow(prisma, { schoolId, courseId });
    for (const target of [deliveryId, otherDeliveryId]) {
      await assignTeacherRow(prisma, {
        schoolId,
        deliveryId: target,
        teacherId: fixture.schoolA.teacher.id,
      });
    }
    otherStudentId = (await createStudentIn(prisma, schoolId, fixture.schoolA.section.id)).id;
    enrollmentId = (
      await prisma.deliveryEnrollment.create({
        data: { schoolId, deliveryId, studentId },
        select: { id: true },
      })
    ).id;
    await prisma.deliveryEnrollment.create({
      data: { schoolId, deliveryId, studentId: otherStudentId },
    });

    const foreignSchoolId = fixture.schoolB.school.id;
    const foreign = await createSubscribedCourse(prisma, foreignSchoolId);
    foreignDeliveryId = await createDeliveryRow(prisma, {
      schoolId: foreignSchoolId,
      courseId: foreign.courseId,
    });
    await prisma.deliveryEnrollment.create({
      data: {
        schoolId: foreignSchoolId,
        deliveryId: foreignDeliveryId,
        studentId: fixture.schoolB.student.id,
      },
    });

    [studentCookie, teacherCookie, foreignStudentCookie] = await Promise.all([
      loginAsCookie(app, fixture.schoolA.student),
      loginAsCookie(app, fixture.schoolA.teacher),
      loginAsCookie(app, fixture.schoolB.student),
    ]);
  });

  afterAll(async () => {
    await app?.close();
  });

  // -------------------- Helpers --------------------

  function send(method: 'get' | 'post' | 'put', path: string, cookie: string, body?: object) {
    const call = request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie);
    return body === undefined ? call : call.send(body);
  }

  async function publishAssignment(
    blueprint: Blueprint,
    dueAt: string = FUTURE_DUE,
    target: string = deliveryId,
  ): Promise<PublishedAssignment> {
    const created = await send('post', `/deliveries/${target}/assignments`, teacherCookie, {
      title: `Assignment ${randomUUID()}`,
      dueAt,
      blueprint,
    }).expect(201);
    await send(
      'post',
      `/deliveries/${target}/assignments/${created.body.id}/publish`,
      teacherCookie,
    ).expect(200);
    const items = await prisma.assignmentItem.findMany({
      where: { assignmentId: created.body.id },
      orderBy: { position: 'asc' },
      select: { id: true, options: { orderBy: { position: 'asc' }, select: { id: true } } },
    });
    return { id: created.body.id as string, items };
  }

  function submit(
    assignmentId: string,
    answers: Array<{ itemId: string; selectedOptionId?: string; answerText?: string }>,
    files?: FileGroup[],
    target: string = deliveryId,
  ) {
    return send(
      'put',
      `/learning/deliveries/${target}/assignments/${assignmentId}/submission`,
      studentCookie,
      { answers, ...(files === undefined ? {} : { files }) },
    );
  }

  function submitFiles(assignmentId: string, itemId: string, pendingKeys: string[]) {
    return submit(
      assignmentId,
      [],
      [
        {
          itemId,
          files: pendingKeys.map((pendingKey, index) => ({
            pendingKey,
            filename: `report-${index}.pdf`,
          })),
        },
      ],
    );
  }

  function initUpload(assignmentId: string, itemId: string, body: object = PDF_UPLOAD) {
    return send(
      'post',
      `/learning/deliveries/${deliveryId}/assignments/${assignmentId}/items/${itemId}/submission-files`,
      studentCookie,
      body,
    );
  }

  /** Starts an upload and stores the object the browser would have PUT to the signed URL. */
  async function uploadPdf(assignmentId: string, itemId: string): Promise<string> {
    const pendingKey = (await initUpload(assignmentId, itemId).expect(201)).body
      .pendingKey as string;
    storage.simulateUpload(pendingKey, {
      bytes: PDF_BYTES,
      sizeBytes: PDF_UPLOAD.sizeBytes,
      contentType: PDF_UPLOAD.mimeType,
    });
    return pendingKey;
  }

  function ownPendingKey(assignmentId: string): string {
    return `submissions/${schoolId}/pending/${assignmentId}/${studentId}/${randomUUID()}.pdf`;
  }

  function storedSubmission(assignmentId: string, owner: string = studentId) {
    return prisma.submission.findUniqueOrThrow({
      where: { assignmentId_studentId: { assignmentId, studentId: owner } },
      select: {
        id: true,
        status: true,
        submittedAt: true,
        gradePercent: true,
        gradedById: true,
        overallFeedback: true,
        answers: { select: { itemId: true, answerText: true } },
        files: { select: { id: true, storageKey: true } },
      },
    });
  }

  function reviewPath(assignmentId: string, submissionId: string, target: string = deliveryId) {
    return `/deliveries/${target}/assignments/${assignmentId}/submissions/${submissionId}`;
  }

  /** Submits a text answer and returns the ids and the exact submittedAt a teacher echoes back. */
  async function submittedForGrading(assignment: PublishedAssignment) {
    await submit(assignment.id, [
      { itemId: assignment.items[0]!.id, answerText: 'My work.' },
    ]).expect(200);
    const { id } = await storedSubmission(assignment.id);
    const detail = await send('get', reviewPath(assignment.id, id), teacherCookie).expect(200);
    return { submissionId: id, submittedAt: detail.body.submission.submittedAt as string };
  }

  function grade(assignmentId: string, submissionId: string, body: object, cookie = teacherCookie) {
    return send('put', `${reviewPath(assignmentId, submissionId)}/grade`, cookie, body);
  }

  async function restoreSubscription(): Promise<void> {
    await prisma.$executeRaw`
      UPDATE subscriptions SET end_date = business_today() + 365 WHERE id = ${subscriptionId}::uuid
    `;
  }

  // -------------------- Submit --------------------

  it('stores one trimmed TEXT submission and returns it to the student', async () => {
    const assignment = await publishAssignment(textBlueprint());
    const itemId = assignment.items[0]!.id;

    const response = await submit(assignment.id, [
      { itemId, answerText: '  My response.  ' },
    ]).expect(200);

    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.body).toMatchObject({
      state: 'SUBMITTED',
      isLate: false,
      answers: [{ itemId, answerText: 'My response.', selectedOptionId: null }],
      files: [],
      grade: null,
    });
    expect(await prisma.submission.count({ where: { assignmentId: assignment.id } })).toBe(1);
  });

  it('keeps code and tags in questions and answers unchanged for the student and the teacher', async () => {
    const code = '#include <Servo.h>\n<script>alert(1)</script>';
    const assignment = await publishAssignment({
      items: [{ type: 'TEXT', prompt: code }],
      rubric: null,
    });
    const itemId = assignment.items[0]!.id;

    await submit(assignment.id, [{ itemId, answerText: code }]).expect(200);

    const { id } = await storedSubmission(assignment.id);
    const [student, teacher] = await Promise.all([
      send('get', `/learning/deliveries/${deliveryId}/assignments/${assignment.id}`, studentCookie),
      send('get', reviewPath(assignment.id, id), teacherCookie),
    ]);
    expect(student.body.items[0].prompt).toBe(code);
    expect(student.body.submission.answers[0].answerText).toBe(code);
    expect(teacher.body.submission.answers[0].answerText).toBe(code);
  });

  it('auto-grades an all-MCQ submission as system-graded', async () => {
    const assignment = await publishAssignment(choiceBlueprint(3));

    const response = await submit(
      assignment.id,
      assignment.items.map((item) => ({ itemId: item.id, selectedOptionId: item.options[0]!.id })),
    ).expect(200);

    // The due date is ahead, so the student does not see the score yet.
    expect(response.body).toMatchObject({ state: 'GRADED', grade: null });
    expect(await storedSubmission(assignment.id)).toMatchObject({
      status: SubmissionStatus.GRADED,
      gradePercent: new Prisma.Decimal(100),
      gradedById: null,
    });
  });

  it('treats an identical retry as a no-op and rejects changed answers when resubmission is off', async () => {
    const assignment = await publishAssignment(choiceBlueprint(1));
    const [item] = assignment.items;
    const correct = { itemId: item!.id, selectedOptionId: item!.options[0]!.id };
    const first = await submit(assignment.id, [correct]).expect(200);
    const before = await storedSubmission(assignment.id);

    expect((await submit(assignment.id, [correct]).expect(200)).body).toEqual(first.body);
    expectError(
      await submit(assignment.id, [{ itemId: item!.id, selectedOptionId: item!.options[1]!.id }]),
      409,
      'SUBMISSION_ALREADY_EXISTS',
    );
    expect(await storedSubmission(assignment.id)).toEqual(before);
  });

  it('re-grades an MCQ resubmission and keeps the new score hidden before the due date', async () => {
    const assignment = await publishAssignment(choiceBlueprint(1, true));
    const [item] = assignment.items;
    await submit(assignment.id, [
      { itemId: item!.id, selectedOptionId: item!.options[0]!.id },
    ]).expect(200);

    const regraded = await submit(assignment.id, [
      { itemId: item!.id, selectedOptionId: item!.options[1]!.id },
    ]).expect(200);

    expect(regraded.body).toMatchObject({ state: 'GRADED', grade: null });
    expect(await storedSubmission(assignment.id)).toMatchObject({
      status: SubmissionStatus.GRADED,
      gradePercent: new Prisma.Decimal(0),
      gradedById: null,
    });
  });

  it.each([
    ['on', true],
    ['off', false],
  ])(
    'hides MCQ score and correctness until the due date with resubmission %s',
    async (_label, allowResubmission) => {
      const assignment = await publishAssignment(choiceBlueprint(1, allowResubmission));
      const [item] = assignment.items;
      const detailPath = `/learning/deliveries/${deliveryId}/assignments/${assignment.id}`;
      const listed = async () =>
        (
          await send('get', `/learning/deliveries/${deliveryId}/assignments`, studentCookie)
            .query({ limit: 100 })
            .expect(200)
        ).body.items.find((row: { id: string }) => row.id === assignment.id);
      const graded = async () =>
        (
          await send('get', `/learning/deliveries/${deliveryId}/grades`, studentCookie).expect(200)
        ).body.items.find((row: { assignmentId: string }) => row.assignmentId === assignment.id);
      const recent = async () =>
        (
          await send('get', '/dashboard/student/recent-grades', studentCookie).expect(200)
        ).body.items.find((row: { assignmentId: string }) => row.assignmentId === assignment.id);
      await submit(assignment.id, [
        { itemId: item!.id, selectedOptionId: item!.options[1]!.id },
      ]).expect(200);

      const before = await send('get', detailPath, studentCookie).expect(200);
      expect(before.body.submission).toMatchObject({
        state: 'GRADED',
        grade: null,
        answers: [expect.objectContaining({ itemId: item!.id, isCorrect: null })],
      });
      expect(await listed()).toMatchObject({ submissionState: 'GRADED', grade: null });
      expect(await graded()).toBeUndefined();
      expect(await recent()).toBeUndefined();

      await prisma.assignment.update({
        where: { id: assignment.id },
        data: { dueAt: new Date('2000-01-01T00:00:00.000Z') },
      });
      const after = await send('get', detailPath, studentCookie).expect(200);
      expect(after.body.submission).toMatchObject({
        grade: { percent: 0 },
        answers: [expect.objectContaining({ itemId: item!.id, isCorrect: false })],
      });
      expect(await listed()).toMatchObject({ grade: { percent: 0 } });
      expect(await graded()).toMatchObject({ grade: { percent: 0 } });
      expect(await recent()).toMatchObject({ gradePercent: 0 });
    },
  );

  it('accepts a first MCQ submission after the due date, marks it late and shows the result', async () => {
    const assignment = await publishAssignment(choiceBlueprint(1, true));
    const [item] = assignment.items;
    await prisma.assignment.update({
      where: { id: assignment.id },
      data: { dueAt: new Date('2000-01-01T00:00:00.000Z') },
    });

    const response = await submit(assignment.id, [
      { itemId: item!.id, selectedOptionId: item!.options[0]!.id },
    ]).expect(200);

    expect(response.body).toMatchObject({ state: 'GRADED', isLate: true, grade: { percent: 100 } });
  });

  it('rejects answers for items of other assignments, options of other items, and missing files', async () => {
    const choice = await publishAssignment(choiceBlueprint(2));
    const otherText = await publishAssignment(textBlueprint());
    const file = await publishAssignment(fileBlueprint(1));
    const [first, second] = choice.items;

    const foreignItem = await submit(choice.id, [
      { itemId: otherText.items[0]!.id, answerText: 'x' },
    ]).expect(422);
    const foreignOption = await submit(choice.id, [
      { itemId: first!.id, selectedOptionId: second!.options[0]!.id },
      { itemId: second!.id, selectedOptionId: second!.options[0]!.id },
    ]).expect(422);
    const missingFile = await submit(file.id, [], []).expect(422);

    expectError(foreignItem, 422, 'SUBMISSION_INVALID');
    expect(foreignItem.body.details).toContainEqual({
      itemId: otherText.items[0]!.id,
      rule: 'unknownItem',
    });
    expect(foreignOption.body.details).toContainEqual({
      itemId: first!.id,
      rule: 'selectedOptionInvalid',
    });
    expect(missingFile.body.details).toContainEqual({
      itemId: file.items[0]!.id,
      rule: 'fileRequired',
    });
    expect(
      await prisma.submission.count({ where: { assignmentId: { in: [choice.id, file.id] } } }),
    ).toBe(0);
  });

  it('never changes another student’s submission when a student submits', async () => {
    const assignment = await publishAssignment(textBlueprint());
    const itemId = assignment.items[0]!.id;
    await prisma.submission.create({
      data: { schoolId, deliveryId, assignmentId: assignment.id, studentId: otherStudentId },
    });
    const peerBefore = await storedSubmission(assignment.id, otherStudentId);

    await submit(assignment.id, [{ itemId, answerText: 'My own answer.' }]).expect(200);

    expect(await storedSubmission(assignment.id, otherStudentId)).toEqual(peerBefore);
    expect(await prisma.submission.count({ where: { assignmentId: assignment.id } })).toBe(2);
  });

  it('rejects a submission while the delivery is inactive', async () => {
    const inactiveDeliveryId = await createDeliveryRow(prisma, { schoolId, courseId });
    await assignTeacherRow(prisma, {
      schoolId,
      deliveryId: inactiveDeliveryId,
      teacherId: fixture.schoolA.teacher.id,
    });
    await prisma.deliveryEnrollment.create({
      data: { schoolId, deliveryId: inactiveDeliveryId, studentId },
    });
    const assignment = await publishAssignment(textBlueprint(), FUTURE_DUE, inactiveDeliveryId);
    await prisma.delivery.update({
      where: { id: inactiveDeliveryId },
      data: { status: DeliveryStatus.INACTIVE },
    });

    expectError(
      await submit(
        assignment.id,
        [{ itemId: assignment.items[0]!.id, answerText: 'Too late.' }],
        undefined,
        inactiveDeliveryId,
      ),
      404,
      'NOT_FOUND',
    );
  });

  // -------------------- Concurrency and database guards --------------------

  it('creates exactly one submission for five concurrent identical first submits', async () => {
    const assignment = await publishAssignment(textBlueprint());
    const answers = [{ itemId: assignment.items[0]!.id, answerText: 'Same.' }];

    const responses = await Promise.all(
      Array.from({ length: 5 }, () => submit(assignment.id, answers)),
    );

    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
    expect(responses.map(({ body }) => body)).toEqual(responses.map(() => responses[0]!.body));
    expect(await prisma.submission.count({ where: { assignmentId: assignment.id } })).toBe(1);
  });

  it('keeps one complete answer set when five different resubmissions race', async () => {
    const assignment = await publishAssignment(textBlueprint(true));
    const itemId = assignment.items[0]!.id;
    const values = ['First.', 'Second.', 'Third.', 'Fourth.', 'Fifth.'];

    const responses = await Promise.all(
      values.map((answerText) => submit(assignment.id, [{ itemId, answerText }])),
    );

    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200]);
    const final = await storedSubmission(assignment.id);
    expect(final.answers).toHaveLength(1);
    expect(values).toContain(final.answers[0]!.answerText);
    expect(await prisma.submission.count({ where: { assignmentId: assignment.id } })).toBe(1);
  });

  it.each([
    ['first submit', 'assignment is unpublished', false, 404, 'NOT_FOUND'],
    ['first submit', 'enrollment is removed', false, 404, 'NOT_FOUND'],
    ['first submit', 'subscription ends', false, 403, 'SUBSCRIPTION_EXPIRED'],
    ['resubmit', 'assignment is unpublished', true, 404, 'NOT_FOUND'],
    ['resubmit', 'enrollment is removed', true, 404, 'NOT_FOUND'],
    ['resubmit', 'subscription ends', true, 403, 'SUBSCRIPTION_EXPIRED'],
  ] as const)(
    'maps the database rejection on %s when the %s after the app checks',
    async (_path, change, resubmit, status, code) => {
      const assignment = await publishAssignment(textBlueprint(true));
      const itemId = assignment.items[0]!.id;
      if (resubmit) {
        await submit(assignment.id, [{ itemId, answerText: 'First.' }]).expect(200);
      }
      const repository = app.get(StudentSubmissionsRepository);
      const realSubmit = repository.submit.bind(repository);
      // The change commits after the app's checks, so only the DB trigger sees it.
      const race = vi.spyOn(repository, 'submit').mockImplementationOnce(async (input) => {
        if (change === 'assignment is unpublished') {
          await prisma.assignment.update({
            where: { id: assignment.id },
            data: { status: AssignmentStatus.UNPUBLISHED },
          });
        } else if (change === 'enrollment is removed') {
          await prisma.deliveryEnrollment.update({
            where: { id: enrollmentId },
            data: { status: EnrollmentStatus.REMOVED, endedAt: new Date() },
          });
        } else {
          await endSubscription(prisma, subscriptionId);
        }
        return realSubmit(input);
      });

      try {
        expectError(
          await submit(assignment.id, [{ itemId, answerText: 'Changed.' }]),
          status,
          code,
        );
      } finally {
        race.mockRestore();
        await prisma.deliveryEnrollment.update({
          where: { id: enrollmentId },
          data: { status: EnrollmentStatus.ACTIVE, endedAt: null },
        });
        await restoreSubscription();
      }
    },
  );

  // -------------------- Submission files --------------------

  it('issues an upload URL under the student’s own pending prefix only for an allowed type and size', async () => {
    const assignment = await publishAssignment(fileBlueprint(1));
    const itemId = assignment.items[0]!.id;
    const ownPrefix = `submissions/${schoolId}/pending/${assignment.id}/${studentId}/`;

    const upload = await initUpload(assignment.id, itemId).expect(201);

    expect(upload.body.pendingKey.startsWith(ownPrefix)).toBe(true);
    expect(upload.body.pendingKey).not.toContain(PDF_UPLOAD.filename);
    expect(upload.body.headers['x-amz-tagging']).toBe('submission-state=pending');
    expect(await prisma.submissionFile.count({ where: { assignmentId: assignment.id } })).toBe(0);
    for (const body of [
      { ...PDF_UPLOAD, sizeBytes: 1024 * 1024 + 1 },
      { ...PDF_UPLOAD, mimeType: 'image/png' },
      { ...PDF_UPLOAD, filename: 'slides.pptx', mimeType: PPTX_MIME },
    ]) {
      expectError(await initUpload(assignment.id, itemId, body), 422, 'SUBMISSION_INVALID');
    }
  });

  it('rejects a new upload after submitting when resubmission is disabled', async () => {
    const assignment = await publishAssignment(fileBlueprint(1));
    const itemId = assignment.items[0]!.id;
    await submitFiles(assignment.id, itemId, [await uploadPdf(assignment.id, itemId)]).expect(200);

    expectError(await initUpload(assignment.id, itemId), 409, 'SUBMISSION_ALREADY_EXISTS');
  });

  it.each([
    [
      'another school',
      (assignmentId: string) => `${randomUUID()}/pending/${assignmentId}/${studentId}`,
    ],
    [
      'another student',
      (assignmentId: string) => `${schoolId}/pending/${assignmentId}/${randomUUID()}`,
    ],
    ['another assignment', () => `${schoolId}/pending/${randomUUID()}/${studentId}`],
  ])('rejects a pending key from %s', async (_owner, prefix) => {
    const assignment = await publishAssignment(fileBlueprint(1));
    const itemId = assignment.items[0]!.id;
    const key = `submissions/${prefix(assignment.id)}/${randomUUID()}.pdf`;

    const response = await submitFiles(assignment.id, itemId, [key]).expect(422);

    expect(response.body.details).toContainEqual({ itemId, rule: 'pendingKeyInvalid' });
  });

  it('rejects more files than the item allows', async () => {
    const assignment = await publishAssignment(fileBlueprint(2));
    const itemId = assignment.items[0]!.id;
    const keys = [1, 2, 3].map(() => ownPendingKey(assignment.id));

    const response = await submitFiles(assignment.id, itemId, keys).expect(422);

    expect(response.body.details).toContainEqual({ itemId, rule: 'tooManyFiles' });
  });

  it('answers 409 when the pending upload was never completed', async () => {
    const assignment = await publishAssignment(fileBlueprint(1));
    const itemId = assignment.items[0]!.id;

    expectError(
      await submitFiles(assignment.id, itemId, [ownPendingKey(assignment.id)]),
      409,
      'SUBMISSION_UPLOAD_NOT_COMPLETE',
    );
  });

  it.each([
    [
      'is larger than the item allows',
      { bytes: PDF_BYTES, sizeBytes: 1024 * 1024 + 1, contentType: 'application/pdf' },
    ],
    ['was stored with another content type', { bytes: PDF_BYTES, contentType: 'image/png' }],
    [
      'does not start with PDF magic bytes',
      { bytes: Buffer.from('<html><script>x</script></html>'), contentType: 'application/pdf' },
    ],
  ])('rejects an uploaded object that %s', async (_case, upload) => {
    const assignment = await publishAssignment(fileBlueprint(1));
    const itemId = assignment.items[0]!.id;
    const key = ownPendingKey(assignment.id);
    storage.simulateUpload(key, upload);

    const response = await submitFiles(assignment.id, itemId, [key]).expect(422);

    expect(response.body.details).toContainEqual({ itemId, rule: 'uploadedFileTypeOrSizeInvalid' });
    expect(await prisma.submission.count({ where: { assignmentId: assignment.id } })).toBe(0);
  });

  it('copies an accepted upload to final storage and signs downloads only for its owner and assigned teacher', async () => {
    const assignment = await publishAssignment(fileBlueprint(1));
    const itemId = assignment.items[0]!.id;
    const pendingKey = await uploadPdf(assignment.id, itemId);

    const submitted = await submit(
      assignment.id,
      [],
      [{ itemId, files: [{ pendingKey, filename: 'first report.pdf' }] }],
    ).expect(200);

    expect(submitted.body.files).toMatchObject([
      { itemId, filename: 'first report.pdf', mimeType: 'application/pdf', sizeBytes: 32 },
    ]);
    const { id: submissionId, files } = await storedSubmission(assignment.id);
    const file = files[0]!;
    expect(file.storageKey.startsWith(`submissions/${schoolId}/${submissionId}/${itemId}/`)).toBe(
      true,
    );
    expect(storage.has(file.storageKey)).toBe(true);

    const studentDownload = `/assignments/${assignment.id}/submission/files/${file.id}/download`;
    const own = await send(
      'get',
      `/learning/deliveries/${deliveryId}${studentDownload}`,
      studentCookie,
    ).expect(200);
    expect(own.headers['cache-control']).toBe('private, no-store');
    expect(storage.downloadRequests.at(-1)).toMatchObject({
      key: file.storageKey,
      disposition: 'attachment',
      filename: 'first report.pdf',
    });
    expectError(
      await send(
        'get',
        `/learning/deliveries/${foreignDeliveryId}${studentDownload}`,
        foreignStudentCookie,
      ),
      404,
      'NOT_FOUND',
    );
    const teacherDownload = (target: string) =>
      send(
        'get',
        `${reviewPath(assignment.id, submissionId, target)}/files/${file.id}/download`,
        teacherCookie,
      );
    await teacherDownload(deliveryId).expect(200);
    expect(storage.downloadRequests.at(-1)).toMatchObject({
      key: file.storageKey,
      contentType: 'application/pdf',
      disposition: 'inline',
    });
    expectError(await teacherDownload(otherDeliveryId), 404, 'NOT_FOUND');
  });

  it('accepts a PPTX where the item allows it and gives it to the teacher as a download', async () => {
    const assignment = await publishAssignment(fileBlueprint(1, false, ['PPTX']));
    const itemId = assignment.items[0]!.id;
    const uploadAndSubmit = async (bytes: Buffer, filename: string) => {
      const upload = await initUpload(assignment.id, itemId, {
        filename,
        mimeType: PPTX_MIME,
        sizeBytes: 32,
      }).expect(201);
      const pendingKey = upload.body.pendingKey as string;
      storage.simulateUpload(pendingKey, { bytes, contentType: PPTX_MIME });
      return submit(assignment.id, [], [{ itemId, files: [{ pendingKey, filename }] }]);
    };
    const zipBytes = Buffer.from('PK\x03\x04 presentation');

    // Any other Office file or archive has the same magic bytes, so the name is checked too.
    for (const [bytes, filename] of [
      [PDF_BYTES, 'slides.pptx'],
      [zipBytes, 'slides.docm'],
    ] as const) {
      const response = await uploadAndSubmit(bytes, filename);
      expectError(response, 422, 'SUBMISSION_INVALID');
      expect(response.body.details).toContainEqual({
        itemId,
        rule: 'uploadedFileTypeOrSizeInvalid',
      });
    }
    expect((await uploadAndSubmit(zipBytes, 'slides.pptx')).status).toBe(200);

    const { id, files } = await storedSubmission(assignment.id);
    await send(
      'get',
      `${reviewPath(assignment.id, id)}/files/${files[0]!.id}/download`,
      teacherCookie,
    ).expect(200);
    expect(storage.downloadRequests.at(-1)).toMatchObject({
      contentType: PPTX_MIME,
      disposition: 'attachment',
      filename: 'slides.pptx',
    });
  });

  it('queues the replaced file for cleanup when a student resubmits', async () => {
    const assignment = await publishAssignment(fileBlueprint(1, true));
    const itemId = assignment.items[0]!.id;
    await submitFiles(assignment.id, itemId, [await uploadPdf(assignment.id, itemId)]).expect(200);
    const oldFile = (await storedSubmission(assignment.id)).files[0]!;
    const replacementKey = await uploadPdf(assignment.id, itemId);

    await submit(
      assignment.id,
      [],
      [{ itemId, files: [{ pendingKey: replacementKey, filename: 'replacement.pdf' }] }],
    ).expect(200);

    expect((await storedSubmission(assignment.id)).files).toHaveLength(1);
    expect(
      await prisma.storageCleanupQueue.count({
        where: { objectKey: oldFile.storageKey, isPrefix: false, doneAt: null },
      }),
    ).toBe(1);
  });

  it('queues already-copied objects when the database write fails', async () => {
    const assignment = await publishAssignment(fileBlueprint(1));
    const itemId = assignment.items[0]!.id;
    const pendingKey = await uploadPdf(assignment.id, itemId);
    const repository = app.get(StudentSubmissionsRepository);
    const failure = vi
      .spyOn(repository, 'submit')
      .mockRejectedValueOnce(new Error('transaction failed'));

    try {
      await submitFiles(assignment.id, itemId, [pendingKey]).expect(500);
    } finally {
      failure.mockRestore();
    }

    // Final keys are submissions/<school>/<submission>/<item>/...; pending keys never hold the item id.
    const orphan = storage
      .keys(`submissions/${schoolId}/`)
      .find((key) => key.includes(`/${itemId}/`));
    expect(orphan).toBeDefined();
    expect(
      await prisma.storageCleanupQueue.count({ where: { objectKey: orphan, doneAt: null } }),
    ).toBe(1);
    expect(await prisma.submission.count({ where: { assignmentId: assignment.id } })).toBe(0);
  });

  // The connection can drop after the commit, so the app sees an error for work that was saved.
  it('keeps the files of a submission that was saved although the write reported an error', async () => {
    const assignment = await publishAssignment(fileBlueprint(1));
    const itemId = assignment.items[0]!.id;
    const pendingKey = await uploadPdf(assignment.id, itemId);
    const repository = app.get(StudentSubmissionsRepository);
    const realSubmit = repository.submit.bind(repository);
    const lostReply = vi.spyOn(repository, 'submit').mockImplementationOnce(async (input) => {
      await realSubmit(input);
      throw new Error('connection lost at commit');
    });
    try {
      await submitFiles(assignment.id, itemId, [pendingKey]).expect(500);
    } finally {
      lostReply.mockRestore();
    }
    const { storageKey } = (await storedSubmission(assignment.id)).files[0]!;
    const queued = await prisma.storageCleanupQueue.updateMany({
      where: { objectKey: storageKey, doneAt: null },
      data: { queuedAt: new Date(Date.now() - 2 * 60 * 60 * 1_000) },
    });
    expect(queued.count).toBe(1);

    await app.get(StorageCleanupQueueService).drain();

    expect(storage.has(storageKey)).toBe(true);
    expect(
      await prisma.storageCleanupQueue.count({ where: { objectKey: storageKey, doneAt: null } }),
    ).toBe(0);
  });

  it.each(['readFirstBytes', 'copyObject'] as const)(
    'answers 409, not 500, when the pending upload disappears before %s',
    async (method) => {
      const assignment = await publishAssignment(fileBlueprint(1));
      const itemId = assignment.items[0]!.id;
      const pendingKey = await uploadPdf(assignment.id, itemId);
      // HEAD already saw the object; it expires before the next storage call.
      const real = (storage[method] as (...args: unknown[]) => Promise<unknown>).bind(storage);
      const vanish = vi.spyOn(storage, method).mockImplementationOnce((async (
        ...args: unknown[]
      ) => {
        await storage.deleteObject(pendingKey);
        return real(...args);
      }) as never);

      try {
        expectError(
          await submitFiles(assignment.id, itemId, [pendingKey]),
          409,
          'SUBMISSION_UPLOAD_NOT_COMPLETE',
        );
      } finally {
        vanish.mockRestore();
      }
      expect(await prisma.submission.count({ where: { assignmentId: assignment.id } })).toBe(0);
    },
  );

  it('queues already-copied objects when a later storage copy fails', async () => {
    const assignment = await publishAssignment(fileBlueprint(2));
    const itemId = assignment.items[0]!.id;
    const pendingKeys = [
      await uploadPdf(assignment.id, itemId),
      await uploadPdf(assignment.id, itemId),
    ];
    const realCopy = storage.copyObject.bind(storage);
    const copies: string[] = [];
    const failure = vi.spyOn(storage, 'copyObject').mockImplementation(async (source, target) => {
      if (copies.length === 1) {
        throw new Error('copy failed');
      }
      copies.push(target);
      return realCopy(source, target);
    });

    try {
      await submitFiles(assignment.id, itemId, pendingKeys).expect(500);
    } finally {
      failure.mockRestore();
    }

    expect(copies).toHaveLength(1);
    expect(storage.has(copies[0]!)).toBe(true);
    expect(
      await prisma.storageCleanupQueue.count({ where: { objectKey: copies[0], doneAt: null } }),
    ).toBe(1);
    expect(await prisma.submission.count({ where: { assignmentId: assignment.id } })).toBe(0);
  });

  // -------------------- Grading --------------------

  it('rejects a grade whose echoed submittedAt is stale and leaves the submission ungraded', async () => {
    const assignment = await publishAssignment(textBlueprint());
    const { submissionId, submittedAt } = await submittedForGrading(assignment);
    const stale = new Date(new Date(submittedAt).getTime() - 1000).toISOString();

    expectError(
      await grade(assignment.id, submissionId, { submittedAt: stale, level: '3' }),
      409,
      'SUBMISSION_CHANGED',
    );
    expect(await storedSubmission(assignment.id)).toMatchObject({
      status: SubmissionStatus.SUBMITTED,
      gradePercent: null,
      gradedById: null,
    });
  });

  it('reports every grade payload problem together', async () => {
    const assignment = await publishAssignment(textBlueprint());
    const { submissionId } = await submittedForGrading(assignment);

    const response = await grade(assignment.id, submissionId, {
      submittedAt: 'not-a-timestamp',
      rubricLevels: ['bad'],
    }).expect(422);

    expect(response.body.code).toBe('SUBMISSION_GRADE_INVALID');
    expect(response.body.details).toEqual(
      expect.arrayContaining([
        { field: 'level', rule: 'required' },
        { field: 'rubricLevels', rule: 'not_allowed_without_rubric' },
        { field: 'submittedAt', rule: 'must_match_iso_timestamp_with_milliseconds' },
      ]),
    );
  });

  it('stores an overall grade with trimmed feedback and the grading teacher', async () => {
    const assignment = await publishAssignment(textBlueprint());
    const { submissionId, submittedAt } = await submittedForGrading(assignment);

    const graded = await grade(assignment.id, submissionId, {
      submittedAt,
      level: '3',
      feedback: '  Clear explanation.  ',
    }).expect(200);

    expect(graded.headers['cache-control']).toBe('private, no-store');
    expect(graded.body.submission.grade).toMatchObject({
      percent: 74.5,
      level: '3',
      letter: 'B',
      rubricLevels: null,
      feedback: 'Clear explanation.',
      gradedBy: { id: fixture.schoolA.teacher.id },
    });
    expect(await storedSubmission(assignment.id)).toMatchObject({
      status: SubmissionStatus.GRADED,
      overallFeedback: 'Clear explanation.',
      gradedById: fixture.schoolA.teacher.id,
    });
  });

  it('lets another assigned teacher regrade a rubric submission, replacing the earlier grade', async () => {
    const assignment = await publishAssignment({ ...textBlueprint(), rubric: RUBRIC });
    const { submissionId, submittedAt } = await submittedForGrading(assignment);
    const hash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    const secondTeacher = await prisma.$transaction((tx) =>
      createTestTeacher(tx, schoolId, hash, 'Second grading teacher'),
    );
    await assignTeacherRow(prisma, { schoolId, deliveryId, teacherId: secondTeacher.id });
    await grade(assignment.id, submissionId, {
      submittedAt,
      rubricLevels: ['2', '2', '2', '2'],
    }).expect(200);

    const regraded = await grade(
      assignment.id,
      submissionId,
      { submittedAt, rubricLevels: ['4', '4', '3', '3'], feedback: 'Revised.' },
      await loginAsCookie(app, secondTeacher),
    ).expect(200);

    expect(regraded.body.submission.grade).toMatchObject({
      percent: 82.25,
      level: '4-',
      rubricLevels: ['4', '4', '3', '3'],
      feedback: 'Revised.',
      gradedBy: { id: secondTeacher.id },
    });
    const studentView = await send(
      'get',
      `/learning/deliveries/${deliveryId}/assignments/${assignment.id}`,
      studentCookie,
    ).expect(200);
    expect(studentView.body.submission.grade).toMatchObject({
      percent: 82.25,
      feedback: 'Revised.',
    });
  });

  it('rejects manual grading of an auto-graded MCQ assignment', async () => {
    const assignment = await publishAssignment(choiceBlueprint(1));
    const [item] = assignment.items;
    await submit(assignment.id, [
      { itemId: item!.id, selectedOptionId: item!.options[0]!.id },
    ]).expect(200);
    const { id: submissionId } = await storedSubmission(assignment.id);
    const detail = await send('get', reviewPath(assignment.id, submissionId), teacherCookie).expect(
      200,
    );

    expectError(
      await grade(assignment.id, submissionId, {
        submittedAt: detail.body.submission.submittedAt,
        level: '3',
      }),
      409,
      'ASSIGNMENT_AUTO_GRADED',
    );
  });

  it('never applies a grade to answers resubmitted after the teacher loaded them', async () => {
    const assignment = await publishAssignment(textBlueprint(true));
    const itemId = assignment.items[0]!.id;
    const { submissionId, submittedAt } = await submittedForGrading(assignment);

    const [gradeResponse] = await Promise.all([
      grade(assignment.id, submissionId, { submittedAt, level: '4' }),
      submit(assignment.id, [{ itemId, answerText: 'Resubmitted answer.' }]),
    ]);

    expect([200, 409]).toContain(gradeResponse.status);
    expectError(
      await grade(assignment.id, submissionId, { submittedAt, level: '4' }),
      409,
      'SUBMISSION_CHANGED',
    );
    expect(await storedSubmission(assignment.id)).toMatchObject({
      status: SubmissionStatus.SUBMITTED,
      answers: [{ itemId, answerText: 'Resubmitted answer.' }],
      gradePercent: null,
      gradedById: null,
    });
  });
});
