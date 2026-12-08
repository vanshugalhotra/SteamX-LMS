/** Persists learning-owned student assignment reads and visibility filters. */
import { Injectable } from '@nestjs/common';
import { AssignmentStatus, Prisma, SubmissionStatus } from '../../generated/prisma/client.js';
import { releasedStudentLessonFilter } from '../learning-visibility.js';
import {
  revealCorrectness,
  STUDENT_SUBMISSION_STATE,
  type StudentSubmissionState,
} from './assignment-student-rules.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const STUDENT_ASSIGNMENT_DETAIL_SELECT = {
  id: true,
  title: true,
  description: true,
  dueAt: true,
  moduleId: true,
  lessonId: true,
  allowResubmission: true,
  rubric: true,
  items: {
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      position: true,
      type: true,
      prompt: true,
      config: true,
      options: {
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
        select: { id: true, position: true, text: true },
      },
    },
  },
  submissions: {
    take: 1,
    select: {
      status: true,
      submittedAt: true,
      dueAtAtSubmission: true,
      gradePercent: true,
      rubricLevels: true,
      overallFeedback: true,
      gradedAt: true,
      answers: {
        orderBy: [{ itemId: 'asc' }],
        select: { itemId: true, answerText: true, selectedOptionId: true },
      },
      files: {
        orderBy: [{ id: 'asc' }],
        select: { id: true, itemId: true, filename: true, mimeType: true, sizeBytes: true },
      },
    },
  },
} satisfies Prisma.AssignmentSelect;

export const STUDENT_SUBMISSION_SELECT = {
  status: true,
  submittedAt: true,
  dueAtAtSubmission: true,
  gradePercent: true,
  rubricLevels: true,
  overallFeedback: true,
  gradedAt: true,
  answers: {
    orderBy: [{ itemId: 'asc' }],
    select: { itemId: true, answerText: true, selectedOptionId: true },
  },
  files: {
    orderBy: [{ id: 'asc' }],
    select: {
      id: true,
      itemId: true,
      filename: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
    },
  },
} satisfies Prisma.SubmissionSelect;

export type StudentAssignmentListRecord = {
  id: string;
  title: string;
  dueAt: Date | null;
  moduleId: string | null;
  lessonId: string | null;
  allowResubmission: boolean;
  submissionId: string | null;
  submissionStatus: SubmissionStatus | null;
  submittedAt: Date | null;
  dueAtAtSubmission: Date | null;
  gradePercent: string | null;
};
export type StudentAssignmentGradeRecord = {
  id: string;
  title: string;
  dueAt: Date | null;
  moduleId: string | null;
  lessonId: string | null;
  allowResubmission: boolean;
  submissionStatus: SubmissionStatus;
  submittedAt: Date;
  dueAtAtSubmission: Date | null;
  gradePercent: string;
  rubricLevels: Prisma.JsonValue | null;
  overallFeedback: string | null;
  gradedAt: Date;
};
export type StudentAssignmentCounts = {
  total: number;
  pending: number;
  submitted: number;
  graded: number;
};
type StudentAssignmentDetailPayload = Prisma.AssignmentGetPayload<{
  select: typeof STUDENT_ASSIGNMENT_DETAIL_SELECT;
}>;
export type StudentAssignmentDetailRecord = Omit<StudentAssignmentDetailPayload, 'submissions'> & {
  submissions: (Omit<StudentAssignmentDetailPayload['submissions'][number], 'answers'> & {
    answers: (StudentAssignmentDetailPayload['submissions'][number]['answers'][number] & {
      isCorrect?: boolean | null;
    })[];
  })[];
};
export type StudentSubmissionRecord = Prisma.SubmissionGetPayload<{
  select: typeof STUDENT_SUBMISSION_SELECT;
}>;

@Injectable()
export class StudentAssignmentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findMany(
    deliveryId: string,
    studentId: string,
    query: {
      page: number;
      limit: number;
      state?: StudentSubmissionState;
      lessonId?: string;
      moduleId?: string;
    },
  ): Promise<{ items: StudentAssignmentListRecord[]; total: number }> {
    const filters = Prisma.sql`
      ${query.lessonId === undefined ? Prisma.empty : Prisma.sql`AND a.lesson_id = ${query.lessonId}::uuid`}
      ${query.moduleId === undefined ? Prisma.empty : Prisma.sql`AND a.module_id = ${query.moduleId}::uuid`}
      ${
        query.state === undefined
          ? Prisma.empty
          : query.state === STUDENT_SUBMISSION_STATE.NOT_SUBMITTED
            ? Prisma.sql`AND s.id IS NULL`
            : Prisma.sql`AND s.status = ${query.state}::submission_status`
      }
    `;
    const visibility = this.studentAssignmentVisibilityWhere(deliveryId);
    const [items, totals] = await Promise.all([
      this.prisma.$queryRaw<StudentAssignmentListRecord[]>(Prisma.sql`
        SELECT
          a.id::text AS id,
          a.title,
          a.due_at AS "dueAt",
          a.module_id::text AS "moduleId",
          a.lesson_id::text AS "lessonId",
          a.allow_resubmission AS "allowResubmission",
          s.id::text AS "submissionId",
          s.status::text AS "submissionStatus",
          s.submitted_at AS "submittedAt",
          s.due_at_at_submission AS "dueAtAtSubmission",
          s.grade_percent::text AS "gradePercent"
        FROM assignments a
        LEFT JOIN submissions s
          ON s.assignment_id = a.id
         AND s.delivery_id = a.delivery_id
         AND s.student_id = ${studentId}::uuid
        WHERE ${visibility}
          ${filters}
        ORDER BY a.due_at ASC NULLS LAST, a.id ASC
        OFFSET ${(query.page - 1) * query.limit}
        LIMIT ${query.limit}
      `),
      this.prisma.$queryRaw<{ total: number }[]>(Prisma.sql`
        SELECT COUNT(*)::int AS total
        FROM assignments a
        LEFT JOIN submissions s
          ON s.assignment_id = a.id
         AND s.delivery_id = a.delivery_id
         AND s.student_id = ${studentId}::uuid
        WHERE ${visibility}
          ${filters}
      `),
    ]);
    return { items, total: totals[0]?.total ?? 0 };
  }

  findGrades(deliveryId: string, studentId: string): Promise<StudentAssignmentGradeRecord[]> {
    return this.prisma.$queryRaw<StudentAssignmentGradeRecord[]>(Prisma.sql`
      SELECT
        a.id::text AS id,
        a.title,
        a.due_at AS "dueAt",
        a.module_id::text AS "moduleId",
        a.lesson_id::text AS "lessonId",
        a.allow_resubmission AS "allowResubmission",
        s.status AS "submissionStatus",
        s.submitted_at AS "submittedAt",
        s.due_at_at_submission AS "dueAtAtSubmission",
        s.grade_percent::text AS "gradePercent",
        s.rubric_levels AS "rubricLevels",
        s.overall_feedback AS "overallFeedback",
        s.graded_at AS "gradedAt"
      FROM assignments a
      JOIN submissions s
        ON s.assignment_id = a.id
       AND s.delivery_id = a.delivery_id
       AND s.student_id = ${studentId}::uuid
      WHERE ${this.studentAssignmentVisibilityWhere(deliveryId)}
        AND s.status = 'GRADED'::submission_status
        AND s.grade_percent IS NOT NULL
      ORDER BY s.graded_at DESC, a.id ASC
    `);
  }

  async countStates(deliveryId: string, studentId: string): Promise<StudentAssignmentCounts> {
    const [counts] = await this.prisma.$queryRaw<StudentAssignmentCounts[]>(Prisma.sql`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE s.id IS NULL)::int AS pending,
        COUNT(*) FILTER (
          WHERE s.status = 'SUBMITTED'::submission_status
        )::int AS submitted,
        COUNT(*) FILTER (
          WHERE s.status = 'GRADED'::submission_status
        )::int AS graded
      FROM assignments a
      LEFT JOIN submissions s
        ON s.assignment_id = a.id
       AND s.delivery_id = a.delivery_id
       AND s.student_id = ${studentId}::uuid
      WHERE ${this.studentAssignmentVisibilityWhere(deliveryId)}
    `);
    if (!counts) {
      throw new Error('Expected assignment count aggregates for a delivery.');
    }
    return counts;
  }

  findById(
    deliveryId: string,
    studentId: string,
    assignmentId: string,
    now?: Date,
  ): Promise<StudentAssignmentDetailRecord | null> {
    return this.prisma.$transaction(
      async (tx) => {
        const [visible] = await tx.$queryRaw<
          {
            id: string;
            allowResubmission: boolean;
            dueAt: Date | null;
            submissionId: string | null;
            submissionStatus: SubmissionStatus | null;
            hasGrade: boolean;
          }[]
        >(Prisma.sql`
          SELECT
            a.id::text AS id,
            a.allow_resubmission AS "allowResubmission",
            a.due_at AS "dueAt",
            s.id::text AS "submissionId",
            s.status AS "submissionStatus",
            s.grade_percent IS NOT NULL AS "hasGrade"
          FROM assignments a
          LEFT JOIN submissions s
            ON s.assignment_id = a.id
           AND s.delivery_id = a.delivery_id
           AND s.student_id = ${studentId}::uuid
          WHERE ${this.studentAssignmentVisibilityWhere(deliveryId, assignmentId)}
          LIMIT 1
        `);
        if (!visible) {
          return null;
        }

        const assignment = await tx.assignment.findFirst({
          where: { id: visible.id, deliveryId },
          select: {
            ...STUDENT_ASSIGNMENT_DETAIL_SELECT,
            submissions: {
              ...STUDENT_ASSIGNMENT_DETAIL_SELECT.submissions,
              where: { studentId },
            },
          } satisfies Prisma.AssignmentSelect,
        });
        if (
          !assignment ||
          visible.submissionId === null ||
          visible.submissionStatus !== SubmissionStatus.GRADED ||
          !visible.hasGrade ||
          now === undefined ||
          !revealCorrectness(visible.allowResubmission, visible.dueAt, now)
        ) {
          return assignment;
        }

        const answers = await tx.submissionAnswer.findMany({
          where: { submissionId: visible.submissionId },
          select: { itemId: true, isCorrect: true },
        });
        const correctness = new Map(answers.map(({ itemId, isCorrect }) => [itemId, isCorrect]));
        const submission = assignment.submissions[0];
        if (!submission) {
          return assignment;
        }
        return {
          ...assignment,
          submissions: [
            {
              ...submission,
              answers: submission.answers.map((answer) => ({
                ...answer,
                isCorrect: correctness.get(answer.itemId) ?? null,
              })),
            },
          ],
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  private studentAssignmentVisibilityWhere(deliveryId: string, assignmentId?: string): Prisma.Sql {
    const lessonFilter = releasedStudentLessonFilter();
    return Prisma.sql`
      a.delivery_id = ${deliveryId}::uuid
      AND a.status = ${AssignmentStatus.PUBLISHED}::assignment_status
      AND (
        a.lesson_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM delivery_lesson_releases r
          JOIN lessons l
            ON l.id = r.lesson_id
           AND l.course_id = r.course_id
          WHERE r.delivery_id = a.delivery_id
            AND r.lesson_id = a.lesson_id
            AND r.course_id = a.course_id
            AND ${lessonFilter}
        )
      )
      ${assignmentId === undefined ? Prisma.empty : Prisma.sql`AND a.id = ${assignmentId}::uuid`}
    `;
  }
}
