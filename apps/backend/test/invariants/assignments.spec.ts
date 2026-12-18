/**
 * Assignment rules that must never break, each checked end to end through HTTP: answer keys stay
 * private, students see only their own work, a grade never survives changed work, and lateness
 * uses the due date saved at submission. Every response is also checked for leaked internals.
 * Cross-school and role status codes per route live in the access matrix.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSION } from '../../src/auth/permissions.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import { ContentStatus, SubmissionStatus } from '../../src/generated/prisma/client.js';
import {
  assignTeacherRow,
  createDeliveryRow,
  createSubscribedCourse,
} from '../support/factories/deliveries.js';
import {
  createTestStudent,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import {
  assertEveryResponseSafe,
  assertStatus,
  startInvariantApi,
  type InvariantApi,
} from '../support/invariant-api.js';

const FUTURE_DUE = '2099-12-31T23:59:59.000Z';
const PAST_DUE = '2000-01-01T00:00:00.000Z';
const RUBRIC = ['Knowledge', 'Thinking', 'Application', 'Communication'].map((name) => ({
  name,
  description: null,
}));

type Blueprint = {
  allowResubmission: boolean;
  items: Array<Record<string, unknown>>;
  rubric: typeof RUBRIC | null;
};
type AssignmentResponse = {
  id: string;
  items: Array<{ id: string; type: string; options: Array<{ id: string }> }>;
};

describe('Assignment invariants', () => {
  let api: InvariantApi;
  let fixture: TwoSchoolFixture;
  let courseId: string;
  let deliveryId: string;
  let adminCookie: string;
  let teacherCookie: string;
  let studentCookie: string;
  let peerCookie: string;

  // The test database is reset per file, so nothing needs teardown beyond the app.
  beforeAll(async () => {
    api = await startInvariantApi({
      teacherPermissions: [
        PERMISSION.ASSIGNMENT_MANAGE,
        PERMISSION.DELIVERY_READ,
        PERMISSION.LEARNING_READ,
        PERMISSION.SUBMISSION_GRADE,
      ],
    });
    fixture = await createTwoSchoolFixture(api.prisma);
    const schoolId = fixture.schoolA.school.id;
    const passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    const peer = await api.prisma.$transaction((tx) =>
      createTestStudent(tx, schoolId, fixture.schoolA.section.id, passwordHash, 'Invariant peer'),
    );

    ({ courseId } = await createSubscribedCourse(api.prisma, schoolId));
    deliveryId = await createDeliveryRow(api.prisma, { schoolId, courseId });
    await assignTeacherRow(api.prisma, {
      schoolId,
      deliveryId,
      teacherId: fixture.schoolA.teacher.id,
    });
    await api.prisma.deliveryEnrollment.createMany({
      data: [fixture.schoolA.student.id, peer.id].map((studentId) => ({
        schoolId,
        deliveryId,
        studentId,
      })),
    });

    const credentials = ({ steamxId, password }: { steamxId: string; password: string }) => ({
      steamxId,
      password,
    });
    const sessions = await Promise.all([
      api.login(),
      api.login(credentials(fixture.schoolA.teacher)),
      api.login(credentials(fixture.schoolA.student)),
      api.login(credentials(peer)),
    ]);
    const [admin, teacher, student, peerSession] = sessions;
    adminCookie = admin!.cookie;
    teacherCookie = teacher!.cookie;
    studentCookie = student!.cookie;
    peerCookie = peerSession!.cookie;
  });

  afterEach(() => assertEveryResponseSafe(api));

  afterAll(async () => {
    await api?.close();
  });

  // -------------------- Helpers --------------------

  async function publishAssignment(blueprint: Blueprint, dueAt = FUTURE_DUE) {
    const created = await api.send('POST', `/api/v1/deliveries/${deliveryId}/assignments`, {
      cookie: teacherCookie,
      body: { title: `Invariant ${randomUUID()}`, dueAt, blueprint },
    });
    assertStatus(created, 201);
    const assignment = created.body as AssignmentResponse;
    assertStatus(
      await api.send(
        'POST',
        `/api/v1/deliveries/${deliveryId}/assignments/${assignment.id}/publish`,
        { cookie: teacherCookie },
      ),
      200,
    );
    return assignment;
  }

  function studentPath(assignmentId: string, suffix = '') {
    return `/api/v1/learning/deliveries/${deliveryId}/assignments/${assignmentId}${suffix}`;
  }

  function submitText(assignment: AssignmentResponse, answerText: string, cookie = studentCookie) {
    return api.send('PUT', studentPath(assignment.id, '/submission'), {
      cookie,
      body: { answers: [{ itemId: assignment.items[0]!.id, answerText }] },
    });
  }

  function ownSubmission(assignmentId: string) {
    return api.prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: { assignmentId, studentId: fixture.schoolA.student.id },
      },
      select: { id: true, status: true, gradePercent: true, gradedById: true },
    });
  }

  function reviewPath(assignmentId: string, submissionId: string) {
    return `/api/v1/deliveries/${deliveryId}/assignments/${assignmentId}/submissions/${submissionId}`;
  }

  /** Grades the student's current submission as an assigned teacher would, from the detail screen. */
  async function gradeAsTeacher(assignmentId: string, body: Record<string, unknown>) {
    const { id } = await ownSubmission(assignmentId);
    const detail = await api.send('GET', reviewPath(assignmentId, id), { cookie: teacherCookie });
    assertStatus(detail, 200);
    const gradeBody = { submittedAt: detail.body.submission.submittedAt as string, ...body };
    const graded = await api.send('PUT', `${reviewPath(assignmentId, id)}/grade`, {
      cookie: teacherCookie,
      body: gradeBody,
    });
    assertStatus(graded, 200);
    return { submissionId: id, gradeBody };
  }

  // -------------------- Invariants --------------------

  it('never sends answer keys or template blueprints to a student, on any student route', async () => {
    const template = await api.send('POST', '/api/v1/assignment-templates', {
      cookie: adminCookie,
      body: {
        courseId,
        title: 'Private answer key',
        blueprint: {
          allowResubmission: false,
          rubric: null,
          items: [1, 2].map((question) => ({
            type: 'SINGLE_CHOICE',
            prompt: `Question ${question}`,
            options: [
              { text: 'Correct choice', isCorrect: true },
              { text: 'Incorrect choice', isCorrect: false },
            ],
          })),
        },
      },
    });
    assertStatus(template, 201);
    assertStatus(
      await api.send('PATCH', `/api/v1/assignment-templates/${template.body.id}/status`, {
        cookie: adminCookie,
        body: { status: ContentStatus.ACTIVE },
      }),
      200,
    );
    const copy = await api.send(
      'POST',
      `/api/v1/deliveries/${deliveryId}/assignments/from-template`,
      { cookie: teacherCookie, body: { templateId: template.body.id, dueAt: FUTURE_DUE } },
    );
    assertStatus(copy, 201);
    const assignment = copy.body as AssignmentResponse;
    assertStatus(
      await api.send(
        'POST',
        `/api/v1/deliveries/${deliveryId}/assignments/${assignment.id}/publish`,
        { cookie: teacherCookie },
      ),
      200,
    );

    const submitted = await api.send('PUT', studentPath(assignment.id, '/submission'), {
      cookie: studentCookie,
      body: {
        answers: assignment.items.map((item) => ({
          itemId: item.id,
          selectedOptionId: item.options[0]!.id,
        })),
      },
    });
    assertStatus(submitted, 200);
    const studentReads = await Promise.all(
      [
        studentPath(assignment.id),
        `/api/v1/learning/deliveries/${deliveryId}/assignments`,
        `/api/v1/learning/deliveries/${deliveryId}/grades`,
        `/api/v1/learning/deliveries/${deliveryId}/progress`,
        '/api/v1/dashboard/student/assignments',
        '/api/v1/dashboard/student/recent-grades',
      ].map((path) => api.send('GET', path, { cookie: studentCookie })),
    );

    for (const response of [submitted, ...studentReads]) {
      assertStatus(response, 200);
      expect(allKeys(response.body)).not.toContain('blueprint');
      assertOptionsHideCorrectness(response.body);
    }
    // The student read actually carried the options, so the check above had something to inspect.
    expect(studentReads[0]!.body.items[0].options).toHaveLength(2);
  });

  it('never shows a student another student’s answers, files, or grades', async () => {
    const assignment = await publishAssignment({
      allowResubmission: false,
      items: [
        { type: 'TEXT', prompt: 'Explain your work.' },
        {
          type: 'FILE_UPLOAD',
          prompt: 'Attach a PDF.',
          config: { maxFiles: 1, maxSizeMb: 1, allowedTypes: ['PDF'] },
        },
      ],
      rubric: null,
    });
    const [textItem, fileItem] = assignment.items;
    const upload = await api.send(
      'POST',
      studentPath(assignment.id, `/items/${fileItem!.id}/submission-files`),
      {
        cookie: studentCookie,
        body: { filename: 'private.pdf', mimeType: 'application/pdf', sizeBytes: 32 },
      },
    );
    assertStatus(upload, 201);
    api.storage.simulateUpload(upload.body.pendingKey, {
      bytes: Buffer.from('%PDF-1.4 private work'),
      sizeBytes: 32,
      contentType: 'application/pdf',
    });
    const submitted = await api.send('PUT', studentPath(assignment.id, '/submission'), {
      cookie: studentCookie,
      body: {
        answers: [{ itemId: textItem!.id, answerText: 'Private answer from student A' }],
        files: [
          {
            itemId: fileItem!.id,
            files: [{ pendingKey: upload.body.pendingKey, filename: 'private.pdf' }],
          },
        ],
      },
    });
    assertStatus(submitted, 200);
    await gradeAsTeacher(assignment.id, { level: '3', feedback: 'Private feedback' });
    const fileId = submitted.body.files[0].id as string;

    const peerDetail = await api.send('GET', studentPath(assignment.id), { cookie: peerCookie });
    const peerFile = await api.send(
      'GET',
      studentPath(assignment.id, `/submission/files/${fileId}/download`),
      { cookie: peerCookie },
    );
    const peerGrades = await api.send('GET', `/api/v1/learning/deliveries/${deliveryId}/grades`, {
      cookie: peerCookie,
    });

    assertStatus(peerDetail, 200);
    expect(peerDetail.body.submission).toBeNull();
    for (const secret of ['Private answer from student A', 'private.pdf', 'Private feedback']) {
      expect(JSON.stringify(peerDetail.body)).not.toContain(secret);
      expect(JSON.stringify(peerGrades.body)).not.toContain(secret);
    }
    assertStatus(peerFile, 404, 'NOT_FOUND');
    assertStatus(peerGrades, 200);
    expect(peerGrades.body.items).toEqual([]);
  });

  it('shows a teacher grade to the student, and clears it when the student resubmits', async () => {
    const assignment = await publishAssignment({
      allowResubmission: true,
      items: [{ type: 'TEXT', prompt: 'Explain your work.' }],
      rubric: RUBRIC,
    });
    assertStatus(await submitText(assignment, 'First answer.'), 200);
    const { gradeBody } = await gradeAsTeacher(assignment.id, {
      rubricLevels: ['4', '3', '2', '1'],
    });
    const graded = await api.send('GET', studentPath(assignment.id), { cookie: studentCookie });
    assertStatus(graded, 200);
    expect(graded.body.submission).toMatchObject({
      state: SubmissionStatus.GRADED,
      grade: { percent: 70.88, level: '3-', rubricLevels: ['4', '3', '2', '1'] },
    });

    const resubmitted = await submitText(assignment, 'Changed answer.');

    assertStatus(resubmitted, 200);
    expect(resubmitted.body).toMatchObject({ state: SubmissionStatus.SUBMITTED, grade: null });
    expect(await ownSubmission(assignment.id)).toMatchObject({
      status: SubmissionStatus.SUBMITTED,
      gradePercent: null,
      gradedById: null,
    });
    expect(await api.prisma.submission.count({ where: { assignmentId: assignment.id } })).toBe(1);
    // The grade the teacher prepared for the old answer cannot land on the new one.
    const { id } = await ownSubmission(assignment.id);
    assertStatus(
      await api.send('PUT', `${reviewPath(assignment.id, id)}/grade`, {
        cookie: teacherCookie,
        body: gradeBody,
      }),
      409,
      'SUBMISSION_CHANGED',
    );
  });

  it('judges lateness against the due date saved at submission, even after the teacher moves it', async () => {
    const assignment = await publishAssignment(
      { allowResubmission: false, items: [{ type: 'TEXT', prompt: 'Explain.' }], rubric: null },
      PAST_DUE,
    );

    const submitted = await submitText(assignment, 'Submitted after the deadline');
    assertStatus(submitted, 200);
    expect(submitted.body.isLate).toBe(true);
    const stored = await api.prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { submittedAt: true, dueAtAtSubmission: true },
    });
    expect(stored.dueAtAtSubmission?.toISOString()).toBe(PAST_DUE);
    assertStatus(
      await api.send('PATCH', `/api/v1/deliveries/${deliveryId}/assignments/${assignment.id}`, {
        cookie: teacherCookie,
        body: { dueAt: FUTURE_DUE },
      }),
      200,
    );

    const afterMove = await api.send('GET', studentPath(assignment.id), { cookie: studentCookie });
    assertStatus(afterMove, 200);
    expect(afterMove.body.submission.isLate).toBe(true);
  });
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function allKeys(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(allKeys);
  }
  if (!isRecord(value)) {
    return [];
  }
  return Object.entries(value).flatMap(([key, child]) => [key, ...allKeys(child)]);
}

/** Option objects anywhere in the body must never carry isCorrect. */
function assertOptionsHideCorrectness(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(assertOptionsHideCorrectness);
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  if (Array.isArray(value.options)) {
    for (const option of value.options) {
      expect(isRecord(option) && Object.hasOwn(option, 'isCorrect')).toBe(false);
    }
  }
  Object.values(value).forEach(assertOptionsHideCorrectness);
}
