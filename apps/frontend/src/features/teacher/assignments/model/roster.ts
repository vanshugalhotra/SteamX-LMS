/** Filter, order and step through a class's submissions. The page loads the whole class once. */
import type { TeacherSubmissionListItem, TeacherSubmissionState } from './types';

export type RosterFilter = 'ALL' | TeacherSubmissionState;
export type RosterSort = 'name' | 'submitted' | 'grade';

export const ROSTER_SORTS: { value: RosterSort; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'submitted', label: 'Oldest submitted first' },
  { value: 'grade', label: 'Lowest grade first' },
];

/** Rows arrive by name. Students without a submission or grade come last. */
export function sortRoster(rows: TeacherSubmissionListItem[], sort: RosterSort) {
  if (sort === 'name') return rows;
  const key = (row: TeacherSubmissionListItem) =>
    sort === 'submitted'
      ? row.submittedAt && new Date(row.submittedAt).getTime()
      : row.grade?.percent;
  return [...rows].sort((a, b) => Number(key(a) ?? Infinity) - Number(key(b) ?? Infinity) || 0);
}

export function filterRoster(
  rows: TeacherSubmissionListItem[],
  { filter, q }: { filter: RosterFilter; q: string },
) {
  const query = q.toLowerCase();
  return rows.filter(
    (row) =>
      (filter === 'ALL' || row.state === filter) &&
      `${row.name} ${row.steamxId}`.toLowerCase().includes(query),
  );
}

/**
 * Submissions before and after the open one among the visible rows. The place comes from the whole
 * class, because a graded student drops out of "To grade" while still open.
 */
export function findNeighbours(
  rows: TeacherSubmissionListItem[],
  visibleRows: TeacherSubmissionListItem[],
  submissionId: string,
) {
  const place = rows.findIndex((row) => row.submissionId === submissionId);
  const others = visibleRows.filter((row) => row.submissionId !== null);
  return {
    previous: others.findLast((row) => rows.indexOf(row) < place)?.submissionId ?? null,
    next: others.find((row) => rows.indexOf(row) > place)?.submissionId ?? null,
  };
}

/** The next ungraded submission after the open one, going round to the start of the class. */
export function findNextToGrade(rows: TeacherSubmissionListItem[], submissionId: string) {
  const place = rows.findIndex((row) => row.submissionId === submissionId);
  return (
    [...rows.slice(place + 1), ...rows.slice(0, Math.max(place, 0))].find(
      (row) => row.state === 'SUBMITTED',
    )?.submissionId ?? null
  );
}

/** Average percent of the graded rows, or null without any. */
export function averagePercent(rows: TeacherSubmissionListItem[]) {
  const percents = rows.flatMap(({ grade }) => (grade ? [grade.percent] : []));
  if (percents.length === 0) return null;
  return percents.reduce((total, percent) => total + percent, 0) / percents.length;
}

/** "79%". Rounded down: rounding up could show a percent that belongs to the next level. */
export function formatPercent(percent: number) {
  return `${String(Math.floor(percent))}%`;
}
