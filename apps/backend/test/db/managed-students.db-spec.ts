/**
 * Proves the two teacher visibility levels through the real services: a teacher can choose any
 * school student to enroll (rule 2) but can manage only students they teach (rule 1).
 * Teachers do not yet hold user.* permissions, so this runs at service level, not over HTTP.
 */
import { ForbiddenException, INestApplication, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserType } from '../../src/generated/prisma/client.js';
import type { AuthContext } from '../../src/auth/types/auth-context.js';
import { AppModule } from '../../src/app.module.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { UsersService } from '../../src/users/users.service.js';
import { DeliveryEnrollmentsService } from '../../src/deliveries/enrollments/delivery-enrollments.service.js';
import { enrollableStudents, enrollableStudentSelect } from '../../src/access/user-visibility.js';
import { createTwoSchoolFixture, type TwoSchoolFixture } from '../support/factories/fixtures.js';
import { cleanupFixtures } from '../support/setup/cleanup.js';

const NEW_PASSWORD = 'Managed student reset 2026!';

describe('Managed vs enrollable students (database)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let users: UsersService;
  let enrollments: DeliveryEnrollmentsService;
  let fixture: TwoSchoolFixture;
  let courseId: string;
  let deliveryId: string;
  let teacher: AuthContext;
  let admin: AuthContext;
  let studentId: string;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    users = app.get(UsersService);
    enrollments = app.get(DeliveryEnrollmentsService);

    fixture = await createTwoSchoolFixture(prisma);
    const schoolId = fixture.schoolA.school.id;
    studentId = fixture.schoolA.student.id;
    teacher = actor(UserType.SCHOOL_STAFF, fixture.schoolA.teacher.id, schoolId);
    admin = actor(UserType.PLATFORM_STAFF, fixture.admin.id, null);

    const course = await prisma.course.create({
      data: { title: `Managed students ${schoolId}`, status: 'ACTIVE' },
      select: { id: true },
    });
    courseId = course.id;
    await prisma.$executeRaw`
      INSERT INTO subscriptions (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
      VALUES (gen_random_uuid(), ${schoolId}::uuid, ${courseId}::uuid,
              business_today(), business_today(), 1, now())
    `;
    const delivery = await prisma.delivery.create({
      data: { schoolId, courseId, label: 'Managed group', academicYear: '2026-27' },
      select: { id: true },
    });
    deliveryId = delivery.id;
    await prisma.deliveryTeacher.create({
      data: { schoolId, deliveryId, teacherId: teacher.userId },
    });
  });

  afterAll(async () => {
    await prisma.$transaction(async (tx) => {
      await tx.deliveryEnrollment.deleteMany({ where: { deliveryId } });
      await tx.deliveryTeacher.deleteMany({ where: { deliveryId } });
      await tx.delivery.deleteMany({ where: { id: deliveryId } });
      await tx.subscription.deleteMany({ where: { courseId } });
      await tx.course.deleteMany({ where: { id: courseId } });
    });
    await cleanupFixtures(
      prisma,
      [
        fixture.admin.id,
        fixture.schoolA.teacher.id,
        fixture.schoolA.student.id,
        fixture.schoolB.teacher.id,
        fixture.schoolB.student.id,
      ],
      [fixture.schoolA.school.id, fixture.schoolB.school.id],
      [fixture.schoolA.section.id, fixture.schoolB.section.id],
    );
    await app.close();
  });

  it('lets a teacher find an unenrolled student to enroll, with minimal fields only', async () => {
    const found = await prisma.user.findMany({
      where: { AND: [{ id: studentId }, enrollableStudents(teacher, fixture.schoolA.school.id)] },
      select: enrollableStudentSelect,
    });

    expect(found).toEqual([
      {
        id: studentId,
        name: expect.any(String),
        steamxId: fixture.schoolA.student.steamxId,
        studentProfile: {
          classSection: {
            id: fixture.schoolA.section.id,
            className: fixture.schoolA.section.className,
            sectionName: fixture.schoolA.section.sectionName,
          },
        },
      },
    ]);
  });

  it('hides that unenrolled student from teacher detail and password reset with 404', async () => {
    await expect(users.findById(teacher, studentId)).rejects.toBeInstanceOf(NotFoundException);
    await expect(users.resetPassword(teacher, studentId, NEW_PASSWORD)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('keeps an unenrolled student out of teacher list and search, which show only the teacher', async () => {
    const listed = async (q?: string) =>
      (
        await users.findMany(teacher, { page: 1, limit: 50, ...(q === undefined ? {} : { q }) })
      ).items.map(({ id }) => id);

    expect(await listed()).toEqual([teacher.userId]);
    // Search must narrow visibility, never replace it.
    expect(await listed(fixture.schoolA.student.steamxId)).toEqual([]);
  });

  it('makes the student managed on enrollment and unmanaged again on removal', async () => {
    await enrollments.enroll(teacher, deliveryId, [studentId]);
    await expect(users.findById(teacher, studentId)).resolves.toMatchObject({ id: studentId });

    await enrollments.remove(teacher, deliveryId, studentId);
    await expect(users.findById(teacher, studentId)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('never shows a teacher another teacher, an admin or another school’s student', async () => {
    for (const id of [fixture.schoolB.student.id, fixture.schoolB.teacher.id, fixture.admin.id]) {
      await expect(users.findById(teacher, id)).rejects.toBeInstanceOf(NotFoundException);
    }
  });

  it('rejects a student attempting a manage action with 403', async () => {
    const student = actor(UserType.STUDENT, studentId, fixture.schoolA.school.id);

    await expect(
      users.resetPassword(student, fixture.schoolA.teacher.id, NEW_PASSWORD),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('keeps admin visibility unchanged', async () => {
    await expect(users.findById(admin, studentId)).resolves.toMatchObject({ id: studentId });
    await expect(users.findById(admin, teacher.userId)).resolves.toMatchObject({
      id: teacher.userId,
    });
  });
});

function actor(userType: UserType, userId: string, schoolId: string | null): AuthContext {
  return {
    userId,
    steamxId: 'TST-MANAGED',
    name: 'Managed actor',
    roleKey: 'test',
    userType,
    schoolId,
    mustChangePassword: false,
  };
}
