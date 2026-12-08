/** Persists student submissions and replaces answers atomically. */
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SubmissionStatus } from '../../generated/prisma/client.js';
import { API_ERROR } from '../../common/errors/api-errors.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { isSameSubmissionContent } from './submission-rules.js';
import type { NormalizedSubmissionAnswer } from './submission-rules.js';
import { computeMcqGrade } from './submission-rules.js';
import {
  STUDENT_SUBMISSION_SELECT,
  type StudentSubmissionRecord,
} from './student-assignments.repository.js';

export type NewSubmissionFile = {
  itemId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
};

export class SubmissionTargetChangedError extends Error {
  constructor() {
    super('Submission changed while preparing uploaded files.');
    this.name = SubmissionTargetChangedError.name;
  }
}

/** Performs insert, idempotent retry, resubmission, and MCQ grading in one transaction. */
@Injectable()
export class StudentSubmissionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Reads the existing submission ID so storage copies can be prepared before the transaction. */
  findSubmissionId(input: {
    assignmentId: string;
    deliveryId: string;
    schoolId: string;
    studentId: string;
  }): Promise<{ id: string } | null> {
    return this.prisma.submission.findFirst({
      where: {
        assignmentId: input.assignmentId,
        deliveryId: input.deliveryId,
        schoolId: input.schoolId,
        studentId: input.studentId,
      },
      select: { id: true },
    });
  }

  /** Reads a file only when every supplied owner and route scope matches. */
  findStudentFile(input: {
    fileId: string;
    assignmentId: string;
    deliveryId: string;
    schoolId: string;
    studentId: string;
  }) {
    return this.prisma.submissionFile.findFirst({
      where: {
        id: input.fileId,
        submission: {
          assignmentId: input.assignmentId,
          deliveryId: input.deliveryId,
          schoolId: input.schoolId,
          studentId: input.studentId,
        },
      },
      select: { storageKey: true, filename: true, mimeType: true },
    });
  }

  /** Locks this student's row before applying replace semantics and returning its current state. */
  submit(input: {
    submissionId: string;
    assignmentId: string;
    deliveryId: string;
    schoolId: string;
    studentId: string;
    answers: NormalizedSubmissionAnswer[];
    files: NewSubmissionFile[];
    itemCount: number;
    isMcq: boolean;
  }): Promise<{
    submission: StudentSubmissionRecord;
    unchanged: boolean;
    removedStorageKeys: string[];
  }> {
    return this.prisma.$transaction(async (tx) => {
      let removedStorageKeys: string[] = [];
      const locked = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT id::text AS id
        FROM submissions
        WHERE assignment_id = ${input.assignmentId}::uuid
          AND delivery_id = ${input.deliveryId}::uuid
          AND school_id = ${input.schoolId}::uuid
          AND student_id = ${input.studentId}::uuid
        FOR UPDATE
      `);
      const assignment = await tx.assignment.findFirst({
        where: {
          id: input.assignmentId,
          deliveryId: input.deliveryId,
          schoolId: input.schoolId,
          status: 'PUBLISHED',
        },
        select: { allowResubmission: true },
      });
      if (!assignment) {
        throw new NotFoundException(API_ERROR.NOT_FOUND);
      }

      let submissionId: string;
      if (locked[0]) {
        submissionId = locked[0].id;
        if (submissionId !== input.submissionId) {
          throw new SubmissionTargetChangedError();
        }
        const existing = await tx.submission.findUniqueOrThrow({
          where: { id: submissionId },
          select: {
            answers: { select: { itemId: true, answerText: true, selectedOptionId: true } },
            files: {
              select: {
                itemId: true,
                filename: true,
                mimeType: true,
                sizeBytes: true,
                storageKey: true,
              },
            },
          },
        });
        if (
          isSameSubmissionContent(existing.answers, input.answers) &&
          isSameFileContent(existing.files, input.files)
        ) {
          return {
            submission: await tx.submission.findUniqueOrThrow({
              where: { id: submissionId },
              select: STUDENT_SUBMISSION_SELECT,
            }),
            unchanged: true,
            removedStorageKeys: [],
          };
        }
        if (!assignment.allowResubmission) {
          throw new ConflictException(API_ERROR.SUBMISSION_ALREADY_EXISTS);
        }

        removedStorageKeys = existing.files.map((file) => file.storageKey);
        await tx.submissionAnswer.deleteMany({ where: { submissionId } });
        await tx.submissionFile.deleteMany({ where: { submissionId } });
        await this.insertAnswers(tx, submissionId, input);
        await this.insertFiles(tx, submissionId, input);
        await tx.submission.update({
          where: { id: submissionId },
          data: {
            submittedAt: new Date(),
            dueAtAtSubmission: null,
            status: SubmissionStatus.SUBMITTED,
            gradePercent: null,
            rubricLevels: Prisma.DbNull,
            overallFeedback: null,
            gradedById: null,
            gradedAt: null,
          },
        });
      } else {
        const submission = await tx.submission.create({
          data: {
            id: input.submissionId,
            schoolId: input.schoolId,
            assignmentId: input.assignmentId,
            deliveryId: input.deliveryId,
            studentId: input.studentId,
          },
          select: { id: true },
        });
        submissionId = submission.id;
        await this.insertAnswers(tx, submissionId, input);
        await this.insertFiles(tx, submissionId, input);
      }

      if (input.isMcq) {
        const [count] = await tx.$queryRaw<{ correct: number }[]>(Prisma.sql`
          SELECT COUNT(*) FILTER (WHERE is_correct IS TRUE)::int AS correct
          FROM submission_answers
          WHERE submission_id = ${submissionId}::uuid
        `);
        const grade = computeMcqGrade(count?.correct ?? 0, input.itemCount);
        await tx.submission.update({
          where: { id: submissionId },
          data: {
            status: SubmissionStatus.GRADED,
            gradePercent: grade.percent,
            gradedAt: new Date(),
            gradedById: null,
          },
        });
      }

      return {
        submission: await tx.submission.findUniqueOrThrow({
          where: { id: submissionId },
          select: STUDENT_SUBMISSION_SELECT,
        }),
        unchanged: false,
        removedStorageKeys,
      };
    });
  }

  /** Inserts normalized student answers; the database computes MCQ correctness. */
  private insertAnswers(
    tx: Prisma.TransactionClient,
    submissionId: string,
    input: {
      assignmentId: string;
      schoolId: string;
      answers: NormalizedSubmissionAnswer[];
    },
  ): Promise<unknown> {
    return tx.submissionAnswer.createMany({
      data: input.answers.map((answer) => ({
        schoolId: input.schoolId,
        submissionId,
        assignmentId: input.assignmentId,
        itemId: answer.itemId,
        answerText: answer.answerText,
        selectedOptionId: answer.selectedOptionId,
      })),
    });
  }

  private insertFiles(
    tx: Prisma.TransactionClient,
    submissionId: string,
    input: { assignmentId: string; schoolId: string; files: NewSubmissionFile[] },
  ): Promise<unknown> {
    if (input.files.length === 0) {
      return Promise.resolve();
    }
    return tx.submissionFile.createMany({
      data: input.files.map((file) => ({
        schoolId: input.schoolId,
        submissionId,
        assignmentId: input.assignmentId,
        itemId: file.itemId,
        storageKey: file.storageKey,
        filename: file.filename,
        mimeType: file.mimeType,
        sizeBytes: BigInt(file.sizeBytes),
      })),
    });
  }
}

function isSameFileContent(
  existing: Array<{
    itemId: string;
    filename: string;
    mimeType: string;
    sizeBytes: bigint;
  }>,
  submitted: NewSubmissionFile[],
): boolean {
  if (existing.length !== submitted.length) {
    return false;
  }
  const toKey = (file: {
    itemId: string;
    filename: string;
    mimeType: string;
    sizeBytes: bigint | number;
  }) => `${file.itemId}\0${file.filename}\0${file.mimeType}\0${file.sizeBytes}`;
  const existingContent = existing.map(toKey).sort();
  const submittedContent = submitted.map(toKey).sort();
  return existingContent.every((entry, index) => entry === submittedContent[index]);
}
