/**
 * Learning test data written straight to the database: lessons, releases, enrollments, completions,
 * assignments and submissions inside one delivery. DB triggers still run, so every row stays valid.
 */
import { randomUUID } from 'node:crypto';
import {
  AssignmentStatus,
  ContentStatus,
  EnrollmentStatus,
  LessonAudience,
  SubmissionStatus,
} from '../../../src/generated/prisma/client.js';
import type { PrismaService } from '../../../src/prisma/prisma.service.js';
import { createDeliveryRow } from './deliveries.js';

/** The ids every delivery-scoped row needs. */
export type DeliveryRef = { schoolId: string; courseId: string; deliveryId: string };

/** The ids only, so callers can pass a wider object without leaking extra fields into a row. */
function scope({ schoolId, courseId, deliveryId }: DeliveryRef): DeliveryRef {
  return { schoolId, courseId, deliveryId };
}

export async function createDeliveryRef(
  prisma: PrismaService,
  schoolId: string,
  courseId: string,
  label?: string,
): Promise<DeliveryRef> {
  const deliveryId = await createDeliveryRow(prisma, { schoolId, courseId, label });
  return { schoolId, courseId, deliveryId };
}

export async function createModuleRow(
  prisma: PrismaService,
  courseId: string,
  position: number,
  title = `Module ${position}`,
): Promise<string> {
  const created = await prisma.module.create({
    data: { courseId, title, position, status: ContentStatus.ACTIVE },
    select: { id: true },
  });
  return created.id;
}

export async function createLessonRow(
  prisma: PrismaService,
  options: {
    courseId: string;
    moduleId: string;
    position: number;
    title?: string;
    status?: ContentStatus;
    audience?: LessonAudience;
  },
): Promise<string> {
  const created = await prisma.lesson.create({
    data: {
      courseId: options.courseId,
      moduleId: options.moduleId,
      position: options.position,
      title: options.title ?? `Lesson ${options.position}`,
      status: options.status ?? ContentStatus.ACTIVE,
      audience: options.audience ?? LessonAudience.STUDENT,
    },
    select: { id: true },
  });
  return created.id;
}

export async function releaseLesson(
  prisma: PrismaService,
  delivery: DeliveryRef,
  lessonId: string,
): Promise<void> {
  await prisma.deliveryLessonRelease.create({ data: { ...scope(delivery), lessonId } });
}

export async function unreleaseLesson(
  prisma: PrismaService,
  delivery: DeliveryRef,
  lessonId: string,
): Promise<void> {
  await prisma.deliveryLessonRelease.delete({
    where: { deliveryId_lessonId: { deliveryId: delivery.deliveryId, lessonId } },
  });
}

export async function enrollStudent(
  prisma: PrismaService,
  delivery: DeliveryRef,
  studentId: string,
  enrolledAt?: Date,
): Promise<void> {
  await prisma.deliveryEnrollment.create({
    data: { schoolId: delivery.schoolId, deliveryId: delivery.deliveryId, studentId, enrolledAt },
  });
}

/** Removes the student from the delivery; `endedById` is any user of the platform. */
export async function endEnrollment(
  prisma: PrismaService,
  delivery: DeliveryRef,
  studentId: string,
  endedById: string,
): Promise<void> {
  await prisma.deliveryEnrollment.update({
    where: { deliveryId_studentId: { deliveryId: delivery.deliveryId, studentId } },
    data: { status: EnrollmentStatus.REMOVED, endedAt: new Date(), endedById },
  });
}

export async function completeLesson(
  prisma: PrismaService,
  delivery: DeliveryRef,
  studentId: string,
  lessonId: string,
  completedAt?: Date,
): Promise<void> {
  await prisma.lessonCompletion.create({
    data: { ...scope(delivery), studentId, lessonId, completedAt },
  });
}

/** A PUBLISHED assignment unless `status` says otherwise; DRAFT rows get no publish time. */
export async function createAssignmentRow(
  prisma: PrismaService,
  delivery: DeliveryRef,
  options: {
    dueAt: Date;
    status?: AssignmentStatus;
    title?: string;
    lessonId?: string;
    moduleId?: string;
    allowResubmission?: boolean;
    createdAt?: Date;
  },
): Promise<string> {
  const status = options.status ?? AssignmentStatus.PUBLISHED;
  const created = await prisma.assignment.create({
    data: {
      ...scope(delivery),
      title: options.title ?? `Assignment ${randomUUID().slice(0, 8)}`,
      status,
      dueAt: options.dueAt,
      publishedAt: status === AssignmentStatus.DRAFT ? null : new Date(),
      lessonId: options.lessonId,
      moduleId: options.moduleId,
      allowResubmission: options.allowResubmission,
      createdAt: options.createdAt,
    },
    select: { id: true },
  });
  return created.id;
}

/**
 * Submits now (the DB trigger stamps submitted_at and the due-date snapshot). With `grade`, the row is
 * GRADED; a null `gradedById` marks an auto-graded submission.
 */
export async function createSubmissionRow(
  prisma: PrismaService,
  delivery: DeliveryRef,
  assignmentId: string,
  studentId: string,
  grade?: { percent: number; gradedById: string | null; gradedAt?: Date; feedback?: string },
): Promise<string> {
  const created = await prisma.submission.create({
    data: {
      schoolId: delivery.schoolId,
      deliveryId: delivery.deliveryId,
      assignmentId,
      studentId,
      ...(grade && {
        status: SubmissionStatus.GRADED,
        gradePercent: grade.percent,
        gradedAt: grade.gradedAt ?? new Date(),
        gradedById: grade.gradedById,
        overallFeedback: grade.feedback,
      }),
    },
    select: { id: true },
  });
  return created.id;
}
