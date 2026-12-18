import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSION } from '../../src/auth/permissions.js';
import { PasswordService } from '../../src/auth/services/password.service.js';
import {
  AssignmentStatus,
  ContentStatus,
  DeliveryStatus,
  EnrollmentStatus,
  LessonAudience,
  SubmissionStatus,
} from '../../src/generated/prisma/client.js';
import {
  createTestStudent,
  createTestTeacher,
  createTwoSchoolFixture,
  TENANCY_TEST_PASSWORD,
  type TestUserFixture,
  type TwoSchoolFixture,
} from '../support/factories/fixtures.js';
import {
  assertEveryResponseSafe,
  assertStatus,
  startInvariantApi,
  type InvariantApi,
} from '../support/invariant-api.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';

const FUTURE_DUE_DATE = '2099-12-31T23:59:59.000Z';
const PAST_DUE_DATE = '2000-01-01T00:00:00.000Z';

type AssignmentItem = {
  id: string;
  type: string;
  options: Array<{ id: string; text: string; isCorrect?: boolean }>;
};

type AssignmentResponse = {
  id: string;
  status: AssignmentStatus;
  items: AssignmentItem[];
};

type TestBlueprint = {
  allowResubmission: boolean;
  items: Array<Record<string, unknown>>;
  rubric: Array<{ name: string; description: string | null }> | null;
};

describe('Assignment invariants', () => {
  let api: InvariantApi;
  let fixture: TwoSchoolFixture;
  let peerStudent: TestUserFixture;
  let unassignedTeacher: TestUserFixture;
  let adminCookie: string;
  let teacherACookie: string;
  let teacherBCookie: string;
  let unassignedTeacherCookie: string;
  let studentACookie: string;
  let peerStudentCookie: string;
  let studentBCookie: string;
  let courseId: string;
  let deliveryAId: string;
  let deliveryBId: string;
  let subscriptionAId: string;
  const assignmentIds: string[] = [];
  const templateIds: string[] = [];
  const createdStudentIds: string[] = [];
  const createdTeacherIds: string[] = [];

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
    const passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
    peerStudent = await api.prisma.$transaction((tx) =>
      createTestStudent(
        tx,
        fixture.schoolA.school.id,
        fixture.schoolA.section.id,
        passwordHash,
        'Assignment invariant peer',
      ),
    );
    unassignedTeacher = await api.prisma.$transaction((tx) =>
      createTestTeacher(
        tx,
        fixture.schoolA.school.id,
        passwordHash,
        'Assignment invariant unassigned teacher',
      ),
    );
    createdStudentIds.push(peerStudent.id);
    createdTeacherIds.push(unassignedTeacher.id);

    const course = await api.prisma.course.create({
      data: {
        title: `Assignment invariant ${randomUUID()}`,
        status: ContentStatus.ACTIVE,
      },
      select: { id: true },
    });
    courseId = course.id;
    const subscriptionA = await createSubscription(fixture.schoolA.school.id);
    subscriptionAId = subscriptionA.id;
    await createSubscription(fixture.schoolB.school.id);
    deliveryAId = await createDelivery(fixture.schoolA.school.id, '2500-01');
    deliveryBId = await createDelivery(fixture.schoolB.school.id, '2501-01');
    await api.prisma.deliveryTeacher.createMany({
      data: [
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveryAId,
          teacherId: fixture.schoolA.teacher.id,
        },
        {
          schoolId: fixture.schoolB.school.id,
          deliveryId: deliveryBId,
          teacherId: fixture.schoolB.teacher.id,
        },
      ],
    });
    await api.prisma.deliveryEnrollment.createMany({
      data: [
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveryAId,
          studentId: fixture.schoolA.student.id,
        },
        {
          schoolId: fixture.schoolA.school.id,
          deliveryId: deliveryAId,
          studentId: peerStudent.id,
        },
        {
          schoolId: fixture.schoolB.school.id,
          deliveryId: deliveryBId,
          studentId: fixture.schoolB.student.id,
        },
      ],
    });

    const module = await api.prisma.module.create({
      data: {
        courseId,
        title: `Assignment module ${randomUUID()}`,
        position: 1,
        status: ContentStatus.ACTIVE,
      },
      select: { id: true },
    });
    const lesson = await api.prisma.lesson.create({
      data: {
        courseId,
        moduleId: module.id,
        title: `Assignment lesson ${randomUUID()}`,
        position: 1,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      },
      select: { id: true },
    });
    await api.prisma.deliveryLessonRelease.createMany({
      data: [deliveryAId, deliveryBId].map((deliveryId) => ({
        schoolId:
          deliveryId === deliveryAId ? fixture.schoolA.school.id : fixture.schoolB.school.id,
        deliveryId,
        courseId,
        lessonId: lesson.id,
      })),
    });

    const sessions = await Promise.all([
      api.login(),
      api.login({
        steamxId: fixture.schoolA.teacher.steamxId,
        password: fixture.schoolA.teacher.password,
      }),
      api.login({
        steamxId: fixture.schoolB.teacher.steamxId,
        password: fixture.schoolB.teacher.password,
      }),
      api.login({
        steamxId: unassignedTeacher.steamxId,
        password: unassignedTeacher.password,
      }),
      api.login({
        steamxId: fixture.schoolA.student.steamxId,
        password: fixture.schoolA.student.password,
      }),
      api.login({ steamxId: peerStudent.steamxId, password: peerStudent.password }),
      api.login({
        steamxId: fixture.schoolB.student.steamxId,
        password: fixture.schoolB.student.password,
      }),
    ]);
    [
      adminCookie,
      teacherACookie,
      teacherBCookie,
      unassignedTeacherCookie,
      studentACookie,
      peerStudentCookie,
      studentBCookie,
    ] = [
      sessions[0]!.cookie,
      sessions[1]!.cookie,
      sessions[2]!.cookie,
      sessions[3]!.cookie,
      sessions[4]!.cookie,
      sessions[5]!.cookie,
      sessions[6]!.cookie,
    ];
  });

  afterEach(() => assertEveryResponseSafe(api));

  afterAll(async () => {
    if (api && fixture) {
      await api.prisma.$transaction(async (tx) => {
        await tx.submissionAnswer.deleteMany({
          where: { submission: { assignmentId: { in: assignmentIds } } },
        });
        await tx.submissionFile.deleteMany({
          where: { submission: { assignmentId: { in: assignmentIds } } },
        });
        await tx.submission.deleteMany({ where: { assignmentId: { in: assignmentIds } } });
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
        await tx.storageCleanupQueue.deleteMany({
          where: { OR: assignmentIds.map((id) => ({ objectKey: { contains: id } })) },
        });
        await tx.deliveryLessonRelease.deleteMany({
          where: { deliveryId: { in: [deliveryAId, deliveryBId] } },
        });
        await tx.deliveryEnrollment.deleteMany({
          where: { deliveryId: { in: [deliveryAId, deliveryBId] } },
        });
        await tx.deliveryTeacher.deleteMany({
          where: { deliveryId: { in: [deliveryAId, deliveryBId] } },
        });
        await tx.delivery.deleteMany({ where: { id: { in: [deliveryAId, deliveryBId] } } });
        await tx.subscription.deleteMany({
          where: { schoolId: { in: [fixture.schoolA.school.id, fixture.schoolB.school.id] } },
        });
        await tx.lesson.deleteMany({ where: { courseId } });
        await tx.module.deleteMany({ where: { courseId } });
        await tx.course.deleteMany({ where: { id: courseId } });
      });
      await cleanupFixtures(
        api.prisma,
        [
          fixture.admin.id,
          fixture.schoolA.teacher.id,
          fixture.schoolA.student.id,
          fixture.schoolB.teacher.id,
          fixture.schoolB.student.id,
          ...createdStudentIds,
          ...createdTeacherIds,
        ],
        [fixture.schoolA.school.id, fixture.schoolB.school.id],
        [fixture.schoolA.section.id, fixture.schoolB.section.id],
      );
    }
    await api?.close();
  });

  it('keeps template keys and student submissions private while auto-grading MCQ', async () => {
    const templateResponse = await api.send('POST', '/api/v1/assignment-templates', {
      cookie: adminCookie,
      body: {
        courseId,
        title: 'Private answer key',
        blueprint: {
          allowResubmission: true,
          rubric: null,
          items: Array.from({ length: 3 }, (_, index) => ({
            type: 'SINGLE_CHOICE',
            prompt: `Question ${index + 1}`,
            options: [
              { text: 'Correct choice', isCorrect: true },
              { text: 'Incorrect choice', isCorrect: false },
            ],
          })),
        },
      },
    });
    assertStatus(templateResponse, 201);
    const templateId = (templateResponse.body as { id: string }).id;
    templateIds.push(templateId);
    assertStatus(
      await api.send('PATCH', `/api/v1/assignment-templates/${templateId}/status`, {
        cookie: adminCookie,
        body: { status: ContentStatus.ACTIVE },
      }),
      200,
    );

    const copyResponse = await api.send(
      'POST',
      `/api/v1/deliveries/${deliveryAId}/assignments/from-template`,
      {
        cookie: teacherACookie,
        body: { templateId, title: 'Student quiz', dueAt: FUTURE_DUE_DATE },
      },
    );
    assertStatus(copyResponse, 201);
    const assignment = copyResponse.body as AssignmentResponse;
    assignmentIds.push(assignment.id);
    expect(assignment.status).toBe(AssignmentStatus.DRAFT);
    expect(allKeys(assignment)).not.toContain('isCorrect');
    assertStatus(
      await api.send(
        'POST',
        `/api/v1/deliveries/${deliveryAId}/assignments/${assignment.id}/publish`,
        { cookie: teacherACookie },
      ),
      200,
    );

    // Deliberate (ACC-5, client decision): teachers read the full template blueprint of their
    // courses, answer keys included. Students never reach templates (403 at the guard).
    assertStatus(
      await api.send('GET', `/api/v1/assignment-templates/${templateId}`, {
        cookie: teacherACookie,
      }),
      200,
    );
    const teacherDetail = await api.send(
      'GET',
      `/api/v1/deliveries/${deliveryAId}/assignments/${assignment.id}`,
      { cookie: teacherACookie },
    );
    assertStatus(teacherDetail, 200);
    expect(allKeys(teacherDetail.body)).not.toContain('isCorrect');

    const studentList = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments`,
      { cookie: studentACookie },
    );
    assertStatus(studentList, 200);
    expect(studentList.body.items.map((item: { id: string }) => item.id)).toContain(assignment.id);
    assertNoTemplateKeys(studentList.body);

    const studentDetail = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignment.id}`,
      { cookie: studentACookie },
    );
    assertStatus(studentDetail, 200);
    assertNoTemplateKeys(studentDetail.body);
    assertOptionsHideCorrectness(studentDetail.body);

    const answerPayload = assignment.items.map((item, index) => ({
      itemId: item.id,
      selectedOptionId: item.options[index < 2 ? 0 : 1]!.id,
    }));
    const submission = await api.send(
      'PUT',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignment.id}/submission`,
      { cookie: studentACookie, body: { answers: answerPayload } },
    );
    assertStatus(submission, 200);
    assertNoTemplateKeys(submission.body);
    // Resubmission is open before the deadline: the score would reveal answers, so it is not shown.
    expect(submission.body).toMatchObject({ state: SubmissionStatus.GRADED, grade: null });

    const ownStoredSubmission = await api.prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { status: true, gradePercent: true, gradedById: true },
    });
    expect(ownStoredSubmission.status).toBe(SubmissionStatus.GRADED);
    expect(Number(ownStoredSubmission.gradePercent)).toBe(66.67);
    expect(ownStoredSubmission.gradedById).toBeNull();
    expect(
      await api.prisma.submission.count({
        where: { assignmentId: assignment.id, studentId: fixture.schoolA.student.id },
      }),
    ).toBe(1);

    const ownAfterSubmission = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignment.id}`,
      { cookie: studentACookie },
    );
    assertStatus(ownAfterSubmission, 200);
    assertNoTemplateKeys(ownAfterSubmission.body);
    assertOptionsHideCorrectness(ownAfterSubmission.body);
    const peerRead = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignment.id}`,
      { cookie: peerStudentCookie },
    );
    assertStatus(peerRead, 200);
    expect(peerRead.body.submission).toBeNull();
    expect(JSON.stringify(peerRead.body)).not.toContain(fixture.schoolA.student.steamxId);
    const peerGrades = await api.send('GET', `/api/v1/learning/deliveries/${deliveryAId}/grades`, {
      cookie: peerStudentCookie,
    });
    assertStatus(peerGrades, 200);
    expect(peerGrades.body.items).toEqual([]);
    assertNoTemplateKeys(peerGrades.body);
    const ownGrades = await api.send('GET', `/api/v1/learning/deliveries/${deliveryAId}/grades`, {
      cookie: studentACookie,
    });
    assertStatus(ownGrades, 200);
    assertNoTemplateKeys(ownGrades.body);
    expect(ownGrades.body.items).toEqual([]);

    await api.prisma.assignment.update({
      where: { id: assignment.id },
      data: { dueAt: new Date('2000-01-01T00:00:00.000Z') },
    });
    const ownAfterDeadline = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignment.id}`,
      { cookie: studentACookie },
    );
    assertStatus(ownAfterDeadline, 200);
    const revealedGrade = ownAfterDeadline.body.submission.grade;
    expect(revealedGrade).toMatchObject({ percent: 66.67, level: '2' });
    const defaults = await api.send('GET', '/api/v1/assignments/defaults', {
      cookie: teacherACookie,
    });
    assertStatus(defaults, 200);
    const gradeLevel = defaults.body.gradeLevels.find(
      (level: { code: string }) => level.code === revealedGrade.level,
    );
    expect(revealedGrade.letter).toBe(gradeLevel.letter);

    const studentProgress = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/progress`,
      { cookie: studentACookie },
    );
    assertStatus(studentProgress, 200);
    assertNoTemplateKeys(studentProgress.body);
  });

  it('averages rubric levels and scopes submissions, grading, files, and progress', async () => {
    const blueprint: TestBlueprint = {
      allowResubmission: true,
      items: [
        { type: 'TEXT', prompt: 'Explain your work.' },
        {
          type: 'FILE_UPLOAD',
          prompt: 'Attach a PDF.',
          config: { maxFiles: 2, maxSizeMb: 1, allowedTypes: ['PDF'] },
        },
      ],
      rubric: [
        { name: 'Knowledge', description: null },
        { name: 'Thinking', description: null },
        { name: 'Application', description: null },
        { name: 'Communication', description: null },
      ],
    };
    const assignment = await createPublishedAssignment(
      'Rubric and file work',
      blueprint,
      FUTURE_DUE_DATE,
    );
    const textItem = assignment.items.find(({ type }) => type === 'TEXT')!;
    const fileItem = assignment.items.find(({ type }) => type === 'FILE_UPLOAD')!;
    const firstUpload = await initializeUpload(assignment.id, fileItem.id, 'first.pdf');
    api.storage.simulateUpload(firstUpload.pendingKey, {
      bytes: Buffer.from('%PDF-1.4 assignment invariant'),
      sizeBytes: 32,
      contentType: 'application/pdf',
    });
    const firstSubmission = await submitWithFile(
      assignment.id,
      textItem.id,
      fileItem.id,
      firstUpload.pendingKey,
      'Private answer from student A',
    );
    assertStatus(firstSubmission, 200);
    assertNoTemplateKeys(firstSubmission.body);
    const storedBeforeGrade = await api.prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true, submittedAt: true, files: { select: { id: true, storageKey: true } } },
    });
    const fileBeforeResubmit = storedBeforeGrade.files[0]!;
    const detailPath = `/api/v1/deliveries/${deliveryAId}/assignments/${assignment.id}/submissions/${storedBeforeGrade.id}`;
    const reviewDetail = await api.send('GET', detailPath, { cookie: teacherACookie });
    assertStatus(reviewDetail, 200);
    const submittedAt = reviewDetail.body.submission.submittedAt as string;
    const gradeBody = {
      submittedAt,
      rubricLevels: ['4', '3', '2', '1'],
    };
    const firstGrade = await api.send('PUT', `${detailPath}/grade`, {
      cookie: teacherACookie,
      body: gradeBody,
    });
    assertStatus(firstGrade, 200);
    expect(firstGrade.body.submission.grade).toMatchObject({
      percent: 70.88,
      level: '3-',
      rubricLevels: gradeBody.rubricLevels,
    });
    const gradeAgain = await api.send('PUT', `${detailPath}/grade`, {
      cookie: teacherACookie,
      body: gradeBody,
    });
    assertStatus(gradeAgain, 200);
    expect(gradeAgain.body.submission.grade).toMatchObject({
      percent: firstGrade.body.submission.grade.percent,
      level: firstGrade.body.submission.grade.level,
      letter: firstGrade.body.submission.grade.letter,
      rubricLevels: firstGrade.body.submission.grade.rubricLevels,
    });
    expect(firstGrade.body.submission.grade.percent).toBeGreaterThanOrEqual(0);
    expect(firstGrade.body.submission.grade.percent).toBeLessThanOrEqual(100);
    const defaults = await api.send('GET', '/api/v1/assignments/defaults', {
      cookie: teacherACookie,
    });
    const rubricLevel = defaults.body.gradeLevels.find(
      (level: { code: string }) => level.code === firstGrade.body.submission.grade.level,
    );
    expect(firstGrade.body.submission.grade.letter).toBe(rubricLevel.letter);
    const storedGrade = await api.prisma.submission.findUniqueOrThrow({
      where: { id: storedBeforeGrade.id },
      select: { gradePercent: true, rubricLevels: true, status: true, gradedById: true },
    });
    expect(Number(storedGrade.gradePercent)).toBe(70.88);
    expect(storedGrade.rubricLevels).toEqual(gradeBody.rubricLevels);
    expect(storedGrade.status).toBe(SubmissionStatus.GRADED);
    expect(storedGrade.gradedById).toBe(fixture.schoolA.teacher.id);

    const privateStudentDetail = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignment.id}`,
      { cookie: peerStudentCookie },
    );
    assertStatus(privateStudentDetail, 200);
    expect(privateStudentDetail.body.submission).toBeNull();
    expect(JSON.stringify(privateStudentDetail.body)).not.toContain(
      'Private answer from student A',
    );
    expect(JSON.stringify(privateStudentDetail.body)).not.toContain('first.pdf');
    const peerFileRead = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignment.id}/submission/files/${fileBeforeResubmit.id}/download`,
      { cookie: peerStudentCookie },
    );
    assertStatus(peerFileRead, 404, 'NOT_FOUND');
    const ownFileRead = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignment.id}/submission/files/${fileBeforeResubmit.id}/download`,
      { cookie: studentACookie },
    );
    assertStatus(ownFileRead, 200);
    assertNoTemplateKeys(ownFileRead.body);
    const teacherFileRead = await api.send(
      'GET',
      `/api/v1/deliveries/${deliveryAId}/assignments/${assignment.id}/submissions/${storedBeforeGrade.id}/files/${fileBeforeResubmit.id}/download`,
      { cookie: teacherACookie },
    );
    assertStatus(teacherFileRead, 200);

    const crossSchoolAssignment = await api.send(
      'GET',
      `/api/v1/deliveries/${deliveryAId}/assignments/${assignment.id}`,
      { cookie: teacherBCookie },
    );
    assertStatus(crossSchoolAssignment, 404, 'NOT_FOUND');
    const crossSchoolReviewList = await api.send(
      'GET',
      `/api/v1/deliveries/${deliveryAId}/assignments/${assignment.id}/submissions`,
      { cookie: teacherBCookie },
    );
    assertStatus(crossSchoolReviewList, 404, 'NOT_FOUND');
    const crossSchoolGrade = await api.send('PUT', `${detailPath}/grade`, {
      cookie: teacherBCookie,
      body: gradeBody,
    });
    assertStatus(crossSchoolGrade, 404, 'NOT_FOUND');
    const crossSchoolTeacherFile = await api.send(
      'GET',
      `/api/v1/deliveries/${deliveryAId}/assignments/${assignment.id}/submissions/${storedBeforeGrade.id}/files/${fileBeforeResubmit.id}/download`,
      { cookie: teacherBCookie },
    );
    assertStatus(crossSchoolTeacherFile, 404, 'NOT_FOUND');
    const crossSchoolStudentDetail = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignment.id}`,
      { cookie: studentBCookie },
    );
    assertStatus(crossSchoolStudentDetail, 404, 'NOT_FOUND');
    const crossSchoolStudentGrades = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/grades`,
      { cookie: studentBCookie },
    );
    assertStatus(crossSchoolStudentGrades, 404, 'NOT_FOUND');
    const crossSchoolStudentProgress = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/progress`,
      { cookie: studentBCookie },
    );
    assertStatus(crossSchoolStudentProgress, 404, 'NOT_FOUND');
    const crossSchoolStudentFile = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignment.id}/submission/files/${fileBeforeResubmit.id}/download`,
      { cookie: studentBCookie },
    );
    assertStatus(crossSchoolStudentFile, 404, 'NOT_FOUND');
    const crossSchoolProgress = await api.send(
      'GET',
      `/api/v1/deliveries/${deliveryAId}/progress/students`,
      { cookie: teacherBCookie },
    );
    assertStatus(crossSchoolProgress, 404, 'NOT_FOUND');
    const unassignedProgress = await api.send(
      'GET',
      `/api/v1/deliveries/${deliveryAId}/progress/students`,
      { cookie: unassignedTeacherCookie },
    );
    assertStatus(unassignedProgress, 404, 'NOT_FOUND');
    assertStatus(
      await api.send('GET', `/api/v1/deliveries/${deliveryAId}/assignments/${assignment.id}`, {
        cookie: unassignedTeacherCookie,
      }),
      404,
      'NOT_FOUND',
    );
    const ownProgress = await api.send(
      'GET',
      `/api/v1/deliveries/${deliveryAId}/progress/students`,
      { cookie: teacherACookie },
    );
    assertStatus(ownProgress, 200);
    const studentProgressRow = ownProgress.body.items.find(
      (item: { id: string }) => item.id === fixture.schoolA.student.id,
    );
    const persistedAssignments = await api.prisma.assignment.findMany({
      where: { deliveryId: deliveryAId, status: AssignmentStatus.PUBLISHED },
      select: {
        submissions: {
          where: { studentId: fixture.schoolA.student.id },
          select: { status: true },
        },
      },
    });
    expect(persistedAssignments).toHaveLength(2);
    const persistedCounts = persistedAssignments.reduce(
      (counts, assignment) => {
        const status = assignment.submissions[0]?.status;
        if (status === undefined) {
          counts.notSubmitted += 1;
        } else if (status === SubmissionStatus.SUBMITTED) {
          counts.submitted += 1;
        } else {
          counts.graded += 1;
        }
        return counts;
      },
      { notSubmitted: 0, submitted: 0, graded: 0 },
    );
    expect(persistedCounts).toEqual({ notSubmitted: 0, submitted: 0, graded: 2 });
    expect(studentProgressRow).toMatchObject({ assignments: persistedCounts });
    expect(JSON.stringify(ownProgress.body)).not.toContain(fixture.schoolB.student.steamxId);
    const ownStudentProgress = await api.send(
      'GET',
      `/api/v1/deliveries/${deliveryAId}/progress/students/${fixture.schoolA.student.id}`,
      { cookie: teacherACookie },
    );
    assertStatus(ownStudentProgress, 200);
    for (const key of ['answers', 'answerText', 'feedback', 'storageKey']) {
      expect(allKeys(ownStudentProgress.body)).not.toContain(key);
    }
    assertStatus(
      await api.send(
        'GET',
        `/api/v1/deliveries/${deliveryAId}/assignments/${assignment.id}/submissions`,
        { cookie: unassignedTeacherCookie },
      ),
      404,
      'NOT_FOUND',
    );

    const secondUpload = await initializeUpload(assignment.id, fileItem.id, 'replacement.pdf');
    api.storage.simulateUpload(secondUpload.pendingKey, {
      bytes: Buffer.from('%PDF-1.4 replacement'),
      sizeBytes: 32,
      contentType: 'application/pdf',
    });
    const resubmission = await submitWithFile(
      assignment.id,
      textItem.id,
      fileItem.id,
      secondUpload.pendingKey,
      'Updated private answer',
    );
    assertStatus(resubmission, 200);
    assertNoTemplateKeys(resubmission.body);
    expect(resubmission.body.state).toBe(SubmissionStatus.SUBMITTED);
    expect(resubmission.body.grade).toBeNull();
    const storedAfterResubmit = await api.prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: assignment.id,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: {
        id: true,
        status: true,
        gradePercent: true,
        rubricLevels: true,
        gradedById: true,
        overallFeedback: true,
        files: { select: { id: true, storageKey: true } },
      },
    });
    expect(storedAfterResubmit.id).toBe(storedBeforeGrade.id);
    expect(storedAfterResubmit.status).toBe(SubmissionStatus.SUBMITTED);
    expect(storedAfterResubmit.gradePercent).toBeNull();
    expect(storedAfterResubmit.rubricLevels).toBeNull();
    expect(storedAfterResubmit.gradedById).toBeNull();
    expect(storedAfterResubmit.overallFeedback).toBeNull();
    expect(storedAfterResubmit.files).toHaveLength(1);
    expect(
      await api.prisma.submission.count({
        where: { assignmentId: assignment.id, studentId: fixture.schoolA.student.id },
      }),
    ).toBe(1);
    expect(
      await api.prisma.storageCleanupQueue.findFirst({
        where: { objectKey: fileBeforeResubmit.storageKey, isPrefix: false, doneAt: null },
      }),
    ).not.toBeNull();
  });

  it('hides draft work, snapshots lateness, and rejects removed or expired access', async () => {
    const hiddenBlueprint: TestBlueprint = {
      allowResubmission: false,
      items: [{ type: 'TEXT', prompt: 'Explain.' }],
      rubric: null,
    };
    const draft = await createDraftAssignment('Hidden draft', hiddenBlueprint, FUTURE_DUE_DATE);
    const unpublished = await createPublishedAssignment(
      'Hidden after unpublish',
      hiddenBlueprint,
      FUTURE_DUE_DATE,
    );
    assertStatus(
      await api.send(
        'POST',
        `/api/v1/deliveries/${deliveryAId}/assignments/${unpublished.id}/unpublish`,
        { cookie: teacherACookie },
      ),
      200,
    );
    const hiddenList = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments`,
      { cookie: studentACookie },
    );
    assertStatus(hiddenList, 200);
    const visibleIds = hiddenList.body.items.map((item: { id: string }) => item.id);
    expect(visibleIds).not.toContain(draft.id);
    expect(visibleIds).not.toContain(unpublished.id);
    for (const hidden of [draft, unpublished]) {
      assertStatus(
        await api.send(
          'GET',
          `/api/v1/learning/deliveries/${deliveryAId}/assignments/${hidden.id}`,
          { cookie: studentACookie },
        ),
        404,
        'NOT_FOUND',
      );
      assertStatus(
        await submitText(hidden.id, hidden.items[0]!.id, 'Not visible'),
        404,
        'NOT_FOUND',
      );
    }

    const lateAssignment = await createPublishedAssignment(
      'Late submission snapshot',
      hiddenBlueprint,
      PAST_DUE_DATE,
    );
    const firstLate = await submitText(
      lateAssignment.id,
      lateAssignment.items[0]!.id,
      'Submitted after the deadline',
    );
    assertStatus(firstLate, 200);
    expect(firstLate.body.isLate).toBe(true);
    const lateRow = await api.prisma.submission.findUniqueOrThrow({
      where: {
        assignmentId_studentId: {
          assignmentId: lateAssignment.id,
          studentId: fixture.schoolA.student.id,
        },
      },
      select: { id: true, submittedAt: true, dueAtAtSubmission: true },
    });
    expect(lateRow.dueAtAtSubmission?.toISOString()).toBe(PAST_DUE_DATE);
    expect(lateRow.submittedAt.getTime()).toBeGreaterThan(lateRow.dueAtAtSubmission!.getTime());
    const identicalRetry = await submitText(
      lateAssignment.id,
      lateAssignment.items[0]!.id,
      'Submitted after the deadline',
    );
    assertStatus(identicalRetry, 200);
    expect(identicalRetry.body).toEqual(firstLate.body);
    assertStatus(
      await submitText(lateAssignment.id, lateAssignment.items[0]!.id, 'Changed answer'),
      409,
      'SUBMISSION_ALREADY_EXISTS',
    );
    assertStatus(
      await api.send(
        'PATCH',
        `/api/v1/deliveries/${deliveryAId}/assignments/${lateAssignment.id}`,
        {
          cookie: teacherACookie,
          body: { dueAt: FUTURE_DUE_DATE },
        },
      ),
      200,
    );
    const lateAfterDueDateEdit = await api.send(
      'GET',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${lateAssignment.id}`,
      { cookie: studentACookie },
    );
    assertStatus(lateAfterDueDateEdit, 200);
    expect(lateAfterDueDateEdit.body.submission.isLate).toBe(true);
    expect(
      await api.prisma.submission.count({
        where: { assignmentId: lateAssignment.id, studentId: fixture.schoolA.student.id },
      }),
    ).toBe(1);

    const removalAssignment = await createPublishedAssignment(
      'Removed enrollment submit',
      hiddenBlueprint,
      FUTURE_DUE_DATE,
    );
    assertStatus(
      await api.send('DELETE', `/api/v1/deliveries/${deliveryAId}/enrollments/${peerStudent.id}`, {
        cookie: teacherACookie,
      }),
      204,
    );
    assertStatus(
      await api.send(
        'PUT',
        `/api/v1/learning/deliveries/${deliveryAId}/assignments/${removalAssignment.id}/submission`,
        {
          cookie: peerStudentCookie,
          body: { answers: [{ itemId: removalAssignment.items[0]!.id, answerText: 'Removed' }] },
        },
      ),
      404,
      'NOT_FOUND',
    );
    const removedEnrollment = await api.prisma.deliveryEnrollment.findFirstOrThrow({
      where: { deliveryId: deliveryAId, studentId: peerStudent.id },
      select: { status: true },
    });
    expect(removedEnrollment.status).toBe(EnrollmentStatus.REMOVED);

    const expiredAssignment = await createPublishedAssignment(
      'Expired subscription submit',
      hiddenBlueprint,
      FUTURE_DUE_DATE,
    );
    await api.prisma.subscription.update({
      where: { id: subscriptionAId },
      data: { endDate: new Date(PAST_DUE_DATE) },
    });
    assertStatus(
      await submitText(
        expiredAssignment.id,
        expiredAssignment.items[0]!.id,
        'Subscription expired',
      ),
      403,
      'SUBSCRIPTION_EXPIRED',
    );
    const progressAfterExpiry = await api.send(
      'GET',
      `/api/v1/deliveries/${deliveryAId}/progress/students`,
      { cookie: teacherACookie },
    );
    assertStatus(progressAfterExpiry, 200);
  });

  async function createSubscription(schoolId: string) {
    return api.prisma.subscription.create({
      data: {
        schoolId,
        courseId,
        startDate: new Date('2000-01-01T00:00:00.000Z'),
        endDate: new Date('2099-12-31T00:00:00.000Z'),
        maxDeliveries: 100,
      },
      select: { id: true },
    });
  }

  async function createDelivery(schoolId: string, academicYear: string): Promise<string> {
    const delivery = await api.prisma.delivery.create({
      data: {
        schoolId,
        courseId,
        label: `Assignment delivery ${randomUUID()}`,
        academicYear,
        status: DeliveryStatus.ACTIVE,
      },
      select: { id: true },
    });
    return delivery.id;
  }

  async function createDraftAssignment(
    title: string,
    blueprint: TestBlueprint,
    dueAt: string,
  ): Promise<AssignmentResponse> {
    const created = await api.send('POST', `/api/v1/deliveries/${deliveryAId}/assignments`, {
      cookie: teacherACookie,
      body: { title, dueAt, blueprint },
    });
    assertStatus(created, 201);
    const assignment = created.body as AssignmentResponse;
    assignmentIds.push(assignment.id);
    return assignment;
  }

  async function createPublishedAssignment(
    title: string,
    blueprint: TestBlueprint,
    dueAt: string,
  ): Promise<AssignmentResponse> {
    const assignment = await createDraftAssignment(title, blueprint, dueAt);
    assertStatus(
      await api.send(
        'POST',
        `/api/v1/deliveries/${deliveryAId}/assignments/${assignment.id}/publish`,
        { cookie: teacherACookie },
      ),
      200,
    );
    return assignment;
  }

  async function initializeUpload(assignmentId: string, itemId: string, filename: string) {
    const response = await api.send(
      'POST',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignmentId}/items/${itemId}/submission-files`,
      {
        cookie: studentACookie,
        body: { filename, mimeType: 'application/pdf', sizeBytes: 32 },
      },
    );
    assertStatus(response, 201);
    assertNoTemplateKeys(response.body);
    return response.body as { pendingKey: string };
  }

  async function submitWithFile(
    assignmentId: string,
    textItemId: string,
    fileItemId: string,
    pendingKey: string,
    answerText: string,
  ) {
    return api.send(
      'PUT',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignmentId}/submission`,
      {
        cookie: studentACookie,
        body: {
          answers: [{ itemId: textItemId, answerText }],
          files: [{ itemId: fileItemId, files: [{ pendingKey, filename: 'work.pdf' }] }],
        },
      },
    );
  }

  async function submitText(assignmentId: string, itemId: string, answerText: string) {
    return api.send(
      'PUT',
      `/api/v1/learning/deliveries/${deliveryAId}/assignments/${assignmentId}/submission`,
      { cookie: studentACookie, body: { answers: [{ itemId, answerText }] } },
    );
  }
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

function assertNoTemplateKeys(value: unknown): void {
  expect(allKeys(value)).not.toContain('blueprint');
  assertOptionsHideCorrectness(value);
}

function assertOptionsHideCorrectness(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(assertOptionsHideCorrectness);
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  const options = value.options;
  if (Array.isArray(options)) {
    for (const option of options) {
      expect(isRecord(option) && Object.hasOwn(option, 'isCorrect')).toBe(false);
    }
  }
  Object.values(value).forEach(assertOptionsHideCorrectness);
}
