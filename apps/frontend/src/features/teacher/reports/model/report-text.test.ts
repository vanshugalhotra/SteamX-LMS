import { expect, it } from 'vitest';
import type { StudentAssignmentProgress } from '@/features/deliveries/model/types';
import { cardGradeLabel } from './report-text';

const graded: StudentAssignmentProgress = {
  id: 'assignment-1',
  title: 'Quiz',
  dueAt: '2027-02-01T00:00:00.000Z',
  submissionId: 'submission-1',
  status: 'GRADED',
  isLate: false,
  isOverdue: false,
  submittedAt: '2027-01-01T00:00:00.000Z',
  gradePercent: 79.9,
  level: '3+',
  letter: 'B+',
  feedback: null,
  gradeOpenToStudent: true,
};

it('keeps a quiz score off the card until the student may see it', () => {
  expect(cardGradeLabel({ ...graded, gradeOpenToStudent: false })).toBe(
    'Available after the due date',
  );
  // Rounded down, because 80% would belong to the next level.
  expect(cardGradeLabel(graded)).toBe('B+ · 79%');
});
