import { Injectable } from '@nestjs/common';
import {
  AssignmentStatus,
  EnrollmentStatus,
  Prisma,
  type SubmissionStatus,
} from '../../generated/prisma/client.js';
import { studentVisibleAssignmentSql } from '../../entitlement/learning-visibility.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export type GradesStudentRecord = {
  id: string;
  name: string;
  steamxId: string;
  className: string;
  sectionName: string;
};

export type GradesAssignmentRecord = {
  id: string;
  title: string;
  dueAt: Date | null;
  /** Students of the delivery can see it now. */
  visible: boolean;
};

export type GradesSubmissionRecord = {
  studentId: string;
  assignmentId: string;
  status: SubmissionStatus;
  submittedAt: Date;
  dueAtAtSubmission: Date | null;
  gradePercent: number | null;
};

/** Reads everything one delivery's grade table is built from. */
@Injectable()
export class DeliveryGradesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Lists every active student, by name. */
  async findStudents(
    deliveryId: string,
    schoolId: string,
    classSectionId?: string,
  ): Promise<GradesStudentRecord[]> {
    const enrollments = await this.prisma.deliveryEnrollment.findMany({
      where: {
        deliveryId,
        schoolId,
        status: EnrollmentStatus.ACTIVE,
        student: { classSectionId },
      },
      orderBy: [{ student: { user: { name: 'asc' } } }, { studentId: 'asc' }],
      select: {
        student: {
          select: {
            user: { select: { id: true, name: true, steamxId: true } },
            classSection: { select: { className: true, sectionName: true } },
          },
        },
      },
    });
    return enrollments.map(({ student: { user, classSection } }) => ({ ...user, ...classSection }));
  }

  /** Lists every assignment that was ever published, by due date. */
  findAssignments(deliveryId: string): Promise<GradesAssignmentRecord[]> {
    return this.prisma.$queryRaw<GradesAssignmentRecord[]>(Prisma.sql`
      SELECT
        a.id::text AS id,
        a.title AS title,
        a.due_at AS "dueAt",
        (${studentVisibleAssignmentSql('a')}) AS "visible"
      FROM assignments a
      WHERE a.delivery_id = ${deliveryId}::uuid
        AND a.status <> ${AssignmentStatus.DRAFT}::assignment_status
      ORDER BY a.due_at ASC NULLS LAST, a.id ASC
    `);
  }

  /** Lists the submissions of the same students as `findStudents`, without answers or feedback. */
  async findSubmissions(
    deliveryId: string,
    schoolId: string,
    classSectionId?: string,
  ): Promise<GradesSubmissionRecord[]> {
    const submissions = await this.prisma.submission.findMany({
      where: {
        deliveryId,
        schoolId,
        enrollment: { status: EnrollmentStatus.ACTIVE, student: { classSectionId } },
      },
      select: {
        studentId: true,
        assignmentId: true,
        status: true,
        submittedAt: true,
        dueAtAtSubmission: true,
        gradePercent: true,
      },
    });
    return submissions.map((submission) => ({
      ...submission,
      gradePercent: submission.gradePercent?.toNumber() ?? null,
    }));
  }
}
