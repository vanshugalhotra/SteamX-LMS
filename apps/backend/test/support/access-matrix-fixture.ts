/**
 * Fixed fixture for the access matrix: seven actors around delivery 1 in school A, plus one
 * dedicated target per mutating row so rows never depend on each other. Seeded grants only.
 */
import type { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PasswordService } from '../../src/auth/services/password.service.js';
import {
  AssetType,
  BlockType,
  ContentStatus,
  DeliveryStatus,
  LessonAudience,
} from '../../src/generated/prisma/client.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import type { MatrixActor, MatrixIds } from './access-matrix.js';
import { createTestAssetWithReadyFile } from './factories/curriculum.js';
import {
  TENANCY_TEST_PASSWORD,
  createTestClassSection,
  createTestStudent,
  createTestTeacher,
  createTwoSchoolFixture,
} from './factories/fixtures.js';
import { loginAsCookie } from './login.js';

const TEXT_ITEM = { type: 'TEXT', prompt: 'Explain.', config: { maxLength: 2000 } };
const FILE_ITEM = {
  type: 'FILE_UPLOAD',
  prompt: 'Upload.',
  config: { maxFiles: 1, maxSizeMb: 1, allowedTypes: ['PDF'] },
};
// Publishing requires a due date.
const DUE_AT = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
const blueprint = (...items: object[]) => ({ items, rubric: null, allowResubmission: false });

export type AccessMatrixFixture = { ids: MatrixIds; cookies: Record<MatrixActor, string> };

export async function createAccessMatrixFixture(
  app: INestApplication,
  origin: string,
): Promise<AccessMatrixFixture> {
  const prisma = app.get(PrismaService);
  const base = await createTwoSchoolFixture(prisma);
  const passwordHash = await new PasswordService().hash(TENANCY_TEST_PASSWORD);
  const schoolA = base.schoolA.school.id;
  const sectionA = base.schoolA.section.id;

  const users = await prisma.$transaction(async (tx) => {
    const student = (name: string) => createTestStudent(tx, schoolA, sectionA, passwordHash, name);
    return {
      otherDeliveryTeacher: await createTestTeacher(tx, schoolA, passwordHash, 'Matrix Peer'),
      removedTeacher: await createTestTeacher(tx, schoolA, passwordHash, 'Matrix Removed'),
      spareTeacher: await createTestTeacher(tx, schoolA, passwordHash, 'Matrix Spare'),
      removedStudent: await student('Matrix Removed Student'),
      enrollableStudent: await student('Matrix Enrollable'),
      unenrollableStudent: await student('Matrix Unenrollable'),
      managedStudent: await student('Matrix Managed'),
      unmanagedStudent: await student('Matrix Unmanaged'),
      editableUser: await student('Matrix Editable'),
      deletableUser: await student('Matrix Deletable'),
      scratchSection: await createTestClassSection(tx, schoolA),
      deletableSection: await createTestClassSection(tx, schoolA),
    };
  });

  // Curriculum: course 1 for delivery 1, course 2 for the other-delivery teacher.
  const course = await createCourse(prisma);
  const otherCourse = await createCourse(prisma);
  const module = await prisma.module.create({
    data: { courseId: course, title: 'Matrix module', position: 1, status: ContentStatus.ACTIVE },
  });
  const createLesson = (position: number) =>
    prisma.lesson.create({
      data: {
        courseId: course,
        moduleId: module.id,
        title: `Matrix lesson ${position}`,
        position,
        status: ContentStatus.ACTIVE,
        audience: LessonAudience.STUDENT,
      },
    });
  const lesson = await createLesson(1);
  const unreleasableLesson = await createLesson(2);
  const asset = await createTestAssetWithReadyFile(prisma, AssetType.IMAGE, {
    status: ContentStatus.ACTIVE,
  });
  await prisma.lessonBlock.create({
    data: {
      lessonId: lesson.id,
      type: BlockType.IMAGE,
      content: {},
      assetId: asset.assetId,
      position: 1,
    },
  });
  for (const courseId of [course, otherCourse]) {
    await prisma.$executeRaw`
      INSERT INTO subscriptions (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
      VALUES (gen_random_uuid(), ${schoolA}::uuid, ${courseId}::uuid,
              business_today() - 1, business_today() + 30, 20, now())
    `;
  }
  const createDelivery = async (courseId: string, label: string) =>
    (
      await prisma.delivery.create({
        data: {
          schoolId: schoolA,
          courseId,
          label,
          academicYear: '2800-01',
          status: DeliveryStatus.ACTIVE,
        },
        select: { id: true },
      })
    ).id;
  const delivery = await createDelivery(course, 'Matrix delivery 1');
  const otherDelivery = await createDelivery(otherCourse, 'Matrix other delivery');
  const scratchDelivery = await createDelivery(course, 'Matrix scratch');
  const deletableDelivery = await createDelivery(course, 'Matrix deletable');

  const cookies: Record<MatrixActor, string> = {
    admin: await loginAsCookie(app, base.admin),
    teacher: await loginAsCookie(app, base.schoolA.teacher),
    removedTeacher: await loginAsCookie(app, users.removedTeacher),
    otherDeliveryTeacher: await loginAsCookie(app, users.otherDeliveryTeacher),
    otherSchoolTeacher: await loginAsCookie(app, base.schoolB.teacher),
    student: await loginAsCookie(app, base.schoolA.student),
    removedStudent: await loginAsCookie(app, users.removedStudent),
  };
  const call = (method: 'post' | 'put' | 'delete', path: string, cookie: string, body?: object) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send(body);
  const asAdmin = (method: 'post' | 'delete', path: string, body?: object) =>
    call(method, path, cookies.admin, body).expect((response) => {
      if (response.status >= 300) throw new Error(`${path}: ${response.status}`);
    });

  // Delivery assignments: active, removed, other delivery, and a spare one for the remove row.
  await asAdmin('post', `/deliveries/${delivery}/teachers`, { teacherId: base.schoolA.teacher.id });
  await asAdmin('post', `/deliveries/${delivery}/teachers`, { teacherId: users.removedTeacher.id });
  await asAdmin('delete', `/deliveries/${delivery}/teachers/${users.removedTeacher.id}`);
  await asAdmin('post', `/deliveries/${otherDelivery}/teachers`, {
    teacherId: users.otherDeliveryTeacher.id,
  });
  await asAdmin('post', `/deliveries/${scratchDelivery}/teachers`, {
    teacherId: users.spareTeacher.id,
  });

  // Enrollments: the student actor, a REMOVED one, a managed student, and the remove-row target.
  const enrolled = [
    base.schoolA.student.id,
    users.removedStudent.id,
    users.managedStudent.id,
    users.unenrollableStudent.id,
  ];
  await asAdmin('post', `/deliveries/${delivery}/enrollments`, { studentIds: enrolled });
  await asAdmin('delete', `/deliveries/${delivery}/enrollments/${users.removedStudent.id}`);

  for (const lessonId of [lesson.id, unreleasableLesson.id]) {
    await prisma.deliveryLessonRelease.create({
      data: { deliveryId: delivery, lessonId, schoolId: schoolA, courseId: course },
    });
  }
  const template = await prisma.assignmentTemplate.create({
    data: {
      courseId: course,
      title: 'Matrix template',
      blueprint: blueprint(TEXT_ITEM),
      status: ContentStatus.ACTIVE,
    },
    select: { id: true },
  });

  // Assignments, created and published through the API by the assigned teacher.
  const createAssignment = async (items: object[], publish: boolean) => {
    const created = await call('post', `/deliveries/${delivery}/assignments`, cookies.teacher, {
      title: `Matrix ${randomUUID().slice(0, 8)}`,
      dueAt: DUE_AT,
      blueprint: blueprint(...items),
    }).expect(201);
    const id = created.body.id as string;
    if (publish) {
      await call(
        'post',
        `/deliveries/${delivery}/assignments/${id}/publish`,
        cookies.teacher,
      ).expect(200);
    }
    return id;
  };
  const assignment = await createAssignment([TEXT_ITEM, FILE_ITEM], true);
  const submittableAssignment = await createAssignment([TEXT_ITEM], true);
  const uploadAssignment = await createAssignment([FILE_ITEM], true);
  const items = await prisma.assignmentItem.findMany({
    where: { assignmentId: { in: [assignment, submittableAssignment, uploadAssignment] } },
    orderBy: { position: 'asc' },
    select: { id: true, assignmentId: true },
  });
  const itemOf = (assignmentId: string, index = 0) =>
    items.filter((item) => item.assignmentId === assignmentId)[index]!.id;

  // The student actor's graded-ready submission with one file, for review and download rows.
  const submission = await prisma.submission.create({
    data: {
      schoolId: schoolA,
      deliveryId: delivery,
      assignmentId: assignment,
      studentId: base.schoolA.student.id,
    },
    select: { id: true, submittedAt: true },
  });
  await prisma.submissionAnswer.create({
    data: {
      schoolId: schoolA,
      submissionId: submission.id,
      assignmentId: assignment,
      itemId: itemOf(assignment, 0),
      answerText: 'Matrix answer',
    },
  });
  const submissionFile = await prisma.submissionFile.create({
    data: {
      schoolId: schoolA,
      submissionId: submission.id,
      assignmentId: assignment,
      itemId: itemOf(assignment, 1),
      storageKey: `submissions/${schoolA}/matrix/${randomUUID()}`,
      filename: 'matrix.pdf',
      mimeType: 'application/pdf',
      sizeBytes: BigInt(1024),
    },
    select: { id: true },
  });

  return {
    cookies,
    ids: {
      schoolA,
      schoolACode: base.schoolA.school.code,
      sectionA,
      scratchSection: users.scratchSection.id,
      deletableSection: users.deletableSection.id,
      delivery,
      scratchDelivery,
      deletableDelivery,
      course,
      module: module.id,
      lesson: lesson.id,
      unreleasableLesson: unreleasableLesson.id,
      asset: asset.assetId,
      template: template.id,
      assignment,
      submission: submission.id,
      submissionFile: submissionFile.id,
      submittedAt: submission.submittedAt.toISOString(),
      draftAssignment: await createAssignment([TEXT_ITEM], false),
      publishableAssignment: await createAssignment([TEXT_ITEM], false),
      unpublishableAssignment: await createAssignment([TEXT_ITEM], true),
      deletableAssignment: await createAssignment([TEXT_ITEM], false),
      submittableAssignment,
      submittableItem: itemOf(submittableAssignment),
      uploadAssignment,
      uploadItem: itemOf(uploadAssignment),
      teacher: base.schoolA.teacher.id,
      spareTeacher: users.spareTeacher.id,
      student: base.schoolA.student.id,
      enrollableStudent: users.enrollableStudent.id,
      unenrollableStudent: users.unenrollableStudent.id,
      managedStudent: users.managedStudent.id,
      unmanagedStudent: users.unmanagedStudent.id,
      editableUser: users.editableUser.id,
      deletableUser: users.deletableUser.id,
    },
  };
}

async function createCourse(prisma: PrismaService): Promise<string> {
  const course = await prisma.course.create({
    data: { title: `Matrix ${randomUUID()}`, status: ContentStatus.ACTIVE },
    select: { id: true },
  });
  return course.id;
}
