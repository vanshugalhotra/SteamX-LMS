/**
 * Delivery test data written straight to the database: a course the school can use, deliveries,
 * and school users. Each call makes fresh rows, so tests never share a subscription term.
 */
import { randomUUID } from 'node:crypto';
import { ContentStatus, DeliveryStatus, UserStatus } from '../../../src/generated/prisma/client.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { createTestStudent, createTestTeacher, type TestUserFixture } from './fixtures.js';

// These users never log in, so any hash will do.
const UNUSED_HASH = 'unused-hash';

/**
 * Creates an ACTIVE course and one subscription term for the school, `from`/`to` days around
 * business_today(). The default term is current, so the school has access today.
 */
export async function createSubscribedCourse(
  prisma: PrismaService,
  schoolId: string,
  options: { from?: number; to?: number; maxDeliveries?: number; title?: string } = {},
): Promise<{ courseId: string; subscriptionId: string }> {
  const course = await prisma.course.create({
    data: {
      title: options.title ?? `Delivery course ${randomUUID()}`,
      status: ContentStatus.ACTIVE,
    },
    select: { id: true },
  });
  const subscriptionId = await addSubscription(prisma, schoolId, course.id, options);
  return { courseId: course.id, subscriptionId };
}

/** Adds a subscription term for an existing course, `from`/`to` days around business_today(). */
export async function addSubscription(
  prisma: PrismaService,
  schoolId: string,
  courseId: string,
  options: { from?: number; to?: number; maxDeliveries?: number } = {},
): Promise<string> {
  const id = randomUUID();
  await prisma.$executeRaw`
    INSERT INTO subscriptions
      (id, school_id, course_id, start_date, end_date, max_deliveries, updated_at)
    VALUES
      (${id}::uuid, ${schoolId}::uuid, ${courseId}::uuid,
       business_today() + ${options.from ?? -30}::int, business_today() + ${options.to ?? 365}::int,
       ${options.maxDeliveries ?? 50}, now())
  `;
  return id;
}

/** Ends a started term yesterday, so the school loses course access today. */
export async function endSubscription(
  prisma: PrismaService,
  subscriptionId: string,
): Promise<void> {
  await prisma.$executeRaw`
    UPDATE subscriptions SET end_date = business_today() - 1 WHERE id = ${subscriptionId}::uuid
  `;
}

/** Inserts a delivery; the course needs a current term with room (the DB trigger checks it). */
export async function createDeliveryRow(
  prisma: PrismaService,
  options: {
    schoolId: string;
    courseId: string;
    status?: DeliveryStatus;
    label?: string;
    academicYear?: string;
  },
): Promise<string> {
  const delivery = await prisma.delivery.create({
    data: {
      schoolId: options.schoolId,
      courseId: options.courseId,
      label: options.label ?? `Group ${randomUUID().slice(0, 8)}`,
      academicYear: options.academicYear ?? '2026-27',
      status: options.status ?? DeliveryStatus.ACTIVE,
    },
    select: { id: true },
  });
  return delivery.id;
}

/** Gives the teacher an active stint on the delivery, or a removed one when `removed` is set. */
export async function assignTeacherRow(
  prisma: PrismaService,
  options: { schoolId: string; deliveryId: string; teacherId: string; removed?: boolean },
): Promise<void> {
  await prisma.deliveryTeacher.create({
    data: {
      schoolId: options.schoolId,
      deliveryId: options.deliveryId,
      teacherId: options.teacherId,
      removedAt: options.removed ? new Date() : null,
    },
  });
}

/** Creates a student in the school's class section, optionally with a non-ACTIVE account. */
export async function createStudentIn(
  prisma: PrismaService,
  schoolId: string,
  classSectionId: string,
  status: UserStatus = UserStatus.ACTIVE,
): Promise<TestUserFixture> {
  const student = await prisma.$transaction((tx) =>
    createTestStudent(tx, schoolId, classSectionId, UNUSED_HASH, `Student ${randomUUID()}`),
  );
  if (status !== UserStatus.ACTIVE) {
    await prisma.user.update({ where: { id: student.id }, data: { status } });
  }
  return student;
}

/** Creates a teacher in the school, optionally with a non-ACTIVE account. */
export async function createTeacherIn(
  prisma: PrismaService,
  schoolId: string,
  status: UserStatus = UserStatus.ACTIVE,
): Promise<TestUserFixture> {
  const teacher = await prisma.$transaction((tx) =>
    createTestTeacher(tx, schoolId, UNUSED_HASH, `Teacher ${randomUUID()}`),
  );
  if (status !== UserStatus.ACTIVE) {
    await prisma.user.update({ where: { id: teacher.id }, data: { status } });
  }
  return teacher;
}
