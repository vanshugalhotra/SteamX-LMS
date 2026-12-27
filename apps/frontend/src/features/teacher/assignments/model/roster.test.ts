import { describe, expect, it } from 'vitest';
import { filterRoster, findNeighbours, findNextToGrade, formatGrade, sortRoster } from './roster';
import type { TeacherSubmissionListItem } from './types';

function student(
  name: string,
  submittedAt: string | null,
  percent: number | null = null,
): TeacherSubmissionListItem {
  return {
    studentId: name,
    name,
    steamxId: `SX-${name}`,
    submissionId: submittedAt && `sub-${name}`,
    state: percent !== null ? 'GRADED' : submittedAt ? 'SUBMITTED' : 'NOT_SUBMITTED',
    submittedAt,
    isLate: false,
    grade: percent === null ? null : { percent, level: '4', letter: 'A' },
  };
}

const rows = [
  student('Ana', '2026-12-03T00:00:00Z'),
  student('Ben', null),
  student('Casey', '2026-12-01T00:00:00Z', 90),
  student('Dev', '2026-12-02T00:00:00Z'),
];
const names = (list: TeacherSubmissionListItem[]) => list.map((row) => row.name);

describe('roster', () => {
  it('sorts with missing values last', () => {
    expect(names(sortRoster(rows, 'submitted'))).toEqual(['Casey', 'Dev', 'Ana', 'Ben']);
    expect(names(sortRoster(rows, 'grade'))).toEqual(['Casey', 'Ana', 'Ben', 'Dev']);
  });

  it('filters by state, name and SteamX ID', () => {
    expect(names(filterRoster(rows, { filter: 'SUBMITTED', q: '' }))).toEqual(['Ana', 'Dev']);
    expect(names(filterRoster(rows, { filter: 'ALL', q: 'sx-ben' }))).toEqual(['Ben']);
  });

  it('keeps the arrows working after the open student left the filter', () => {
    const toGrade = filterRoster(rows, { filter: 'SUBMITTED', q: '' });
    expect(findNeighbours(rows, toGrade, 'sub-Casey')).toEqual({
      previous: 'sub-Ana',
      next: 'sub-Dev',
    });
    expect(findNeighbours(rows, rows, 'sub-Dev')).toEqual({ previous: 'sub-Casey', next: null });
  });

  it('finds the next ungraded student, going round to the start', () => {
    expect(findNextToGrade(rows, 'sub-Ana')).toBe('sub-Dev');
    expect(findNextToGrade(rows, 'sub-Dev')).toBe('sub-Ana');
    expect(findNextToGrade(rows.slice(0, 3), 'sub-Ana')).toBeNull();
  });

  it('never shows a percent of the next level', () => {
    expect(formatGrade({ level: '3+', letter: 'B+', percent: 79.67 })).toBe('3+ (B+, 79%)');
  });
});
