import { describe, expect, it } from 'vitest';
import { ItemType, SubmissionStatus } from '../generated/prisma/client.js';
import {
  canSubmit,
  isLate,
  revealCorrectness,
  showStudentGrade,
  STUDENT_SUBMISSION_STATE,
  submissionState,
  toStudentSafeAssignmentItem,
} from './assignment-student-rules.js';

describe('student assignment rules', () => {
  const dueAt = new Date('2026-01-10T12:00:00.000Z');

  it('derives student submission state', () => {
    expect(submissionState(null)).toBe(STUDENT_SUBMISSION_STATE.NOT_SUBMITTED);
    expect(submissionState({ status: SubmissionStatus.SUBMITTED })).toBe(
      STUDENT_SUBMISSION_STATE.SUBMITTED,
    );
    expect(submissionState({ status: SubmissionStatus.GRADED })).toBe(
      STUDENT_SUBMISSION_STATE.GRADED,
    );
  });

  it('checks lateness against the submitted deadline snapshot', () => {
    expect(
      isLate(
        { submittedAt: dueAt, dueAtAtSubmission: dueAt },
        new Date('2027-01-10T12:00:00.000Z'),
        new Date(),
      ),
    ).toBe(false);
    expect(
      isLate(
        {
          submittedAt: new Date(dueAt.getTime() + 1),
          dueAtAtSubmission: dueAt,
        },
        dueAt,
        new Date(),
      ),
    ).toBe(true);
    expect(isLate(null, dueAt, new Date(dueAt.getTime() - 1))).toBe(false);
    expect(isLate(null, dueAt, new Date(dueAt.getTime() + 1))).toBe(true);
    expect(isLate({ submittedAt: new Date(), dueAtAtSubmission: null }, null, new Date())).toBe(
      false,
    );
    expect(isLate(null, null, new Date())).toBe(false);
  });

  it('allows submission when absent or resubmission is enabled', () => {
    const submission = {
      status: SubmissionStatus.SUBMITTED,
      submittedAt: dueAt,
      dueAtAtSubmission: dueAt,
    };
    expect(canSubmit({ allowResubmission: false }, null)).toBe(true);
    expect(canSubmit({ allowResubmission: false }, submission)).toBe(false);
    expect(canSubmit({ allowResubmission: true }, submission)).toBe(true);
    expect(
      canSubmit({ allowResubmission: false }, { ...submission, status: SubmissionStatus.GRADED }),
    ).toBe(false);
    expect(
      canSubmit({ allowResubmission: true }, { ...submission, status: SubmissionStatus.GRADED }),
    ).toBe(true);
  });

  it('reveals correctness only when resubmission is disabled or the deadline has passed', () => {
    const beforeDeadline = new Date(dueAt.getTime() - 1);
    const atDeadline = new Date(dueAt);
    const afterDeadline = new Date(dueAt.getTime() + 1);

    expect(revealCorrectness(false, dueAt, beforeDeadline)).toBe(true);
    expect(revealCorrectness(true, dueAt, beforeDeadline)).toBe(false);
    expect(revealCorrectness(true, dueAt, atDeadline)).toBe(false);
    expect(revealCorrectness(true, dueAt, afterDeadline)).toBe(true);
    expect(revealCorrectness(true, null, afterDeadline)).toBe(false);
  });
  it('hides only an auto-graded score while resubmission is open before the deadline', () => {
    const beforeDeadline = new Date(dueAt.getTime() - 1);
    const afterDeadline = new Date(dueAt.getTime() + 1);
    const open = { allowResubmission: true, dueAt };
    const autoGraded = { gradedById: null };

    expect(showStudentGrade(open, autoGraded, beforeDeadline)).toBe(false);
    expect(showStudentGrade(open, autoGraded, afterDeadline)).toBe(true);
    expect(showStudentGrade({ allowResubmission: false, dueAt }, autoGraded, beforeDeadline)).toBe(
      true,
    );
    expect(showStudentGrade(open, { gradedById: 'teacher-id' }, beforeDeadline)).toBe(true);
  });

  it('maps an item without option correctness or other selected fields', () => {
    const item = {
      id: 'item-1',
      position: 1,
      type: ItemType.SINGLE_CHOICE,
      prompt: 'Pick one.',
      config: null,
      assignmentId: 'assignment-1',
      options: [{ id: 'option-1', position: 1, text: 'A', isCorrect: true }],
    };
    expect(toStudentSafeAssignmentItem(item)).toEqual({
      id: 'item-1',
      position: 1,
      type: ItemType.SINGLE_CHOICE,
      prompt: 'Pick one.',
      config: null,
      options: [{ id: 'option-1', position: 1, text: 'A' }],
    });
  });
});
