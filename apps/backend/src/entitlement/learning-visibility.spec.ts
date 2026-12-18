import { describe, expect, it } from 'vitest';
import { revealCorrectness, showStudentGrade } from './learning-visibility.js';

describe('student grade visibility', () => {
  const dueAt = new Date('2026-01-10T12:00:00.000Z');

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
});
