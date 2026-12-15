/**
 * Proves the managed-student, enrollable-student and template rules against the real schema.
 * One fixture covers: active assignment, removed teacher, another delivery in the same school,
 * another school, a REMOVED enrollment and an inactive student. Everything rolls back.
 */
import { ForbiddenException, INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserStatus, UserType, type Prisma } from '../../src/generated/prisma/client.js';
import type { AuthContext } from '../../src/auth/types/auth-context.js';
import { AppModule } from '../../src/app.module.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import {
  enrollableStudents,
  managedStudents,
  userManageVisibility,
} from '../../src/access/user-visibility.js';
import { templateVisibility } from '../../src/access/template-visibility.js';
import {
  createTestClassSection,
  createTestSchool,
  createTestStudent,
  createTestTeacher,
} from '../support/factories/fixtures.js';
import { withRollback } from '../support/setup/with-rollback.js';

describe('Access scope rules (database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('managed students (rule 1)', () => {
    it('includes only students actively enrolled in the teacher’s assigned active delivery', async () => {
      await withRollback(prisma, async (tx) => {
        const f = await createScopeFixture(tx);

        // Excludes: REMOVED enrollment, other delivery in same school, unenrolled, other school.
        expect(await visibleUsers(tx, f, managedStudents(f.teacher.id))).toEqual([
          f.students.enrolled,
        ]);
      });
    });

    it('gives a removed teacher no managed students', async () => {
      await withRollback(prisma, async (tx) => {
        const f = await createScopeFixture(tx);

        expect(await visibleUsers(tx, f, managedStudents(f.removedTeacher.id))).toEqual([]);
      });
    });

    it('stops managing a student once the enrollment is REMOVED', async () => {
      await withRollback(prisma, async (tx) => {
        const f = await createScopeFixture(tx);
        await tx.deliveryEnrollment.updateMany({
          where: { deliveryId: f.deliveryId, studentId: f.students.enrolled },
          data: { status: 'REMOVED', endedAt: new Date() },
        });

        expect(await visibleUsers(tx, f, managedStudents(f.teacher.id))).toEqual([]);
      });
    });

    it('rejects a student actor for manage actions with 403', () => {
      expect(() => userManageVisibility(actor(UserType.STUDENT, 'student', 'school'))).toThrow(
        ForbiddenException,
      );
    });
  });

  describe('enrollable students (rule 2)', () => {
    it('includes every ACTIVE student in the teacher’s school, enrolled or not', async () => {
      await withRollback(prisma, async (tx) => {
        const f = await createScopeFixture(tx);
        const expected = [
          f.students.enrolled,
          f.students.removedEnrollment,
          f.students.otherDelivery,
          f.students.unenrolled,
        ].sort();

        // Excludes: inactive student, other school, teachers.
        expect(await visibleUsers(tx, f, enrollableStudents(f.teacherActor, f.schoolId))).toEqual(
          expected,
        );
        // School-wide by design: a removed delivery assignment does not narrow the picker.
        expect(
          await visibleUsers(
            tx,
            f,
            enrollableStudents(
              actor(UserType.SCHOOL_STAFF, f.removedTeacher.id, f.schoolId),
              f.schoolId,
            ),
          ),
        ).toEqual(expected);
      });
    });

    it('scopes platform staff to the delivery’s school', async () => {
      await withRollback(prisma, async (tx) => {
        const f = await createScopeFixture(tx);
        const admin = actor(UserType.PLATFORM_STAFF, 'admin', null);

        expect(await visibleUsers(tx, f, enrollableStudents(admin, f.schoolId))).toEqual(
          await visibleUsers(tx, f, enrollableStudents(f.teacherActor, f.schoolId)),
        );
        expect(await visibleUsers(tx, f, enrollableStudents(admin, f.otherSchoolId))).toEqual([
          f.otherSchoolStudent,
        ]);
      });
    });

    it('rejects a teacher asking for another school with 404', () => {
      expect(() =>
        enrollableStudents(actor(UserType.SCHOOL_STAFF, 'teacher', 'school-a'), 'school-b'),
      ).toThrow(NotFoundException);
    });

    it('rejects a student actor with 403', () => {
      expect(() =>
        enrollableStudents(actor(UserType.STUDENT, 'student', 'school'), 'school'),
      ).toThrow(ForbiddenException);
    });
  });

  describe('template visibility (rule 3)', () => {
    it('includes only ACTIVE templates for courses of the teacher’s assigned active deliveries', async () => {
      await withRollback(prisma, async (tx) => {
        const f = await createScopeFixture(tx);

        // Excludes: DRAFT template, other delivery's course, other school's course.
        expect(await visibleTemplates(tx, f, templateVisibility(f.teacherActor))).toEqual([
          f.templates.assignedCourse,
        ]);
      });
    });

    it('gives a removed teacher no templates', async () => {
      await withRollback(prisma, async (tx) => {
        const f = await createScopeFixture(tx);
        const removed = actor(UserType.SCHOOL_STAFF, f.removedTeacher.id, f.schoolId);

        expect(await visibleTemplates(tx, f, templateVisibility(removed))).toEqual([]);
      });
    });

    it('shows platform staff every template', async () => {
      await withRollback(prisma, async (tx) => {
        const f = await createScopeFixture(tx);
        const admin = actor(UserType.PLATFORM_STAFF, 'admin', null);

        expect(await visibleTemplates(tx, f, templateVisibility(admin))).toEqual(
          Object.values(f.templates).sort(),
        );
      });
    });

    it('rejects a student actor with 403', () => {
      expect(() => templateVisibility(actor(UserType.STUDENT, 'student', 'school'))).toThrow(
        ForbiddenException,
      );
    });
  });
});

type ScopeFixture = Awaited<ReturnType<typeof createScopeFixture>>;

/** Returns the fixture's user IDs matching the rule, sorted. */
async function visibleUsers(
  tx: Prisma.TransactionClient,
  f: ScopeFixture,
  rule: Prisma.UserWhereInput,
): Promise<string[]> {
  const rows = await tx.user.findMany({
    where: { AND: [rule, { id: { in: f.allUserIds } }] },
    select: { id: true },
  });
  return rows.map(({ id }) => id).sort();
}

/** Returns the fixture's template IDs matching the rule, sorted. */
async function visibleTemplates(
  tx: Prisma.TransactionClient,
  f: ScopeFixture,
  rule: Prisma.AssignmentTemplateWhereInput,
): Promise<string[]> {
  const rows = await tx.assignmentTemplate.findMany({
    where: { AND: [rule, { id: { in: Object.values(f.templates) } }] },
    select: { id: true },
  });
  return rows.map(({ id }) => id).sort();
}

/**
 * School A: teacher assigned to delivery D1 (course 1), a teacher removed from D1, delivery D2
 * (course 2) without the teacher, and students in every enrollment state.
 * School B: delivery on course 3 with its own teacher and enrolled student.
 */
async function createScopeFixture(tx: Prisma.TransactionClient) {
  const hash = 'unused-hash';
  const schoolA = await createTestSchool(tx, 'Scope school A');
  const schoolB = await createTestSchool(tx, 'Scope school B');
  const sectionA = await createTestClassSection(tx, schoolA.id);
  const sectionB = await createTestClassSection(tx, schoolB.id);

  const teacher = await createTestTeacher(tx, schoolA.id, hash);
  const removedTeacher = await createTestTeacher(tx, schoolA.id, hash);
  const teacherB = await createTestTeacher(tx, schoolB.id, hash);

  const student = () => createTestStudent(tx, schoolA.id, sectionA.id, hash);
  const enrolled = await student();
  const removedEnrollment = await student();
  const otherDelivery = await student();
  const unenrolled = await student();
  const inactive = await student();
  const studentB = await createTestStudent(tx, schoolB.id, sectionB.id, hash);

  const [course1, course2, course3] = await Promise.all(
    [1, 2, 3].map((n) =>
      tx.course.create({
        data: { title: `Scope course ${n} ${schoolA.id}`, status: 'ACTIVE' },
        select: { id: true },
      }),
    ),
  );
  const d1 = await createActiveDelivery(tx, schoolA.id, course1!.id);
  const d2 = await createActiveDelivery(tx, schoolA.id, course2!.id);
  const dB = await createActiveDelivery(tx, schoolB.id, course3!.id);

  await tx.deliveryTeacher.createMany({
    data: [
      { schoolId: schoolA.id, deliveryId: d1, teacherId: teacher.id },
      { schoolId: schoolA.id, deliveryId: d1, teacherId: removedTeacher.id, removedAt: new Date() },
      { schoolId: schoolB.id, deliveryId: dB, teacherId: teacherB.id },
    ],
  });
  await tx.deliveryEnrollment.createMany({
    data: [
      { schoolId: schoolA.id, deliveryId: d1, studentId: enrolled.id },
      { schoolId: schoolA.id, deliveryId: d1, studentId: removedEnrollment.id },
      { schoolId: schoolA.id, deliveryId: d2, studentId: otherDelivery.id },
      { schoolId: schoolB.id, deliveryId: dB, studentId: studentB.id },
    ],
  });
  await tx.deliveryEnrollment.updateMany({
    where: { deliveryId: d1, studentId: removedEnrollment.id },
    data: { status: 'REMOVED', endedAt: new Date() },
  });
  await tx.user.update({ where: { id: inactive.id }, data: { status: UserStatus.INACTIVE } });

  const template = (courseId: string, status: 'ACTIVE' | 'DRAFT') =>
    tx.assignmentTemplate
      .create({
        data: { courseId, title: 'Scope template', blueprint: {}, status },
        select: { id: true },
      })
      .then(({ id }) => id);

  return {
    schoolId: schoolA.id,
    otherSchoolId: schoolB.id,
    otherSchoolStudent: studentB.id,
    deliveryId: d1,
    teacher,
    removedTeacher,
    teacherActor: actor(UserType.SCHOOL_STAFF, teacher.id, schoolA.id),
    students: {
      enrolled: enrolled.id,
      removedEnrollment: removedEnrollment.id,
      otherDelivery: otherDelivery.id,
      unenrolled: unenrolled.id,
    },
    allUserIds: [
      teacher.id,
      removedTeacher.id,
      teacherB.id,
      enrolled.id,
      removedEnrollment.id,
      otherDelivery.id,
      unenrolled.id,
      inactive.id,
      studentB.id,
    ],
    templates: {
      assignedCourse: await template(course1!.id, 'ACTIVE'),
      draftAssignedCourse: await template(course1!.id, 'DRAFT'),
      otherDeliveryCourse: await template(course2!.id, 'ACTIVE'),
      otherSchoolCourse: await template(course3!.id, 'ACTIVE'),
    },
  };
}

/** Creates an ACTIVE delivery under a subscription covering today. */
async function createActiveDelivery(
  tx: Prisma.TransactionClient,
  schoolId: string,
  courseId: string,
): Promise<string> {
  await tx.$executeRaw`
    INSERT INTO subscriptions (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
    VALUES (gen_random_uuid(), ${schoolId}::uuid, ${courseId}::uuid,
            business_today(), business_today(), 5, now())
  `;
  const delivery = await tx.delivery.create({
    data: { schoolId, courseId, label: `Scope ${courseId}`, academicYear: '2026-27' },
    select: { id: true },
  });
  return delivery.id;
}

function actor(userType: UserType, userId: string, schoolId: string | null): AuthContext {
  return {
    userId,
    steamxId: 'TST-SCOPE',
    name: 'Scope actor',
    roleKey: 'test',
    userType,
    schoolId,
    mustChangePassword: false,
  };
}
