import { describe, expect, it } from 'vitest';
import { mcqResultsOpen, showStudentGrade } from './learning-visibility.js';

describe('student grade visibility', () => {
  const dueAt = new Date('2026-01-10T12:00:00.000Z');
  const before = new Date(dueAt.getTime() - 1);
  const after = new Date(dueAt.getTime() + 1);

  it('opens multiple-choice results only after the due date', () => {
    expect(mcqResultsOpen(dueAt, before)).toBe(false);
    expect(mcqResultsOpen(dueAt, dueAt)).toBe(false);
    expect(mcqResultsOpen(dueAt, after)).toBe(true);
    expect(mcqResultsOpen(null, after)).toBe(false);
  });

  it('shows teacher grades at once and auto-graded scores after the due date', () => {
    expect(showStudentGrade({ dueAt }, { gradedById: 'teacher-id' }, before)).toBe(true);
    expect(showStudentGrade({ dueAt }, { gradedById: null }, before)).toBe(false);
    expect(showStudentGrade({ dueAt }, { gradedById: null }, after)).toBe(true);
  });
});
