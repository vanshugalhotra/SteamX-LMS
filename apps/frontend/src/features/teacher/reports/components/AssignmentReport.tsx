/** Every student's result for one assignment. */
import type { Delivery } from '@/features/deliveries/model/types';
import { averagePercent, formatPercent } from '@/features/teacher/assignments/model/roster';
import type {
  DeliveryAssignmentDetail,
  TeacherSubmissionListItem,
} from '@/features/teacher/assignments/model/types';
import { formatDate } from '@/lib/date-helper';
import { gradeLabel } from '../model/report-text';
import { reportCellClass, reportHeadClass, ReportPage, reportTableClass } from './ReportPage';

function resultLabel({ grade, state, isLate }: TeacherSubmissionListItem) {
  if (grade) return gradeLabel(grade);
  if (state !== 'NOT_SUBMITTED') return 'To grade';
  // Without a submission, `isLate` says that the due date has passed.
  return isLate ? 'Missing' : 'Not submitted';
}

export function AssignmentReport({
  delivery,
  assignment,
  rows,
}: {
  delivery: Delivery;
  assignment: DeliveryAssignmentDetail;
  rows: TeacherSubmissionListItem[];
}) {
  const average = averagePercent(rows);
  const graded = rows.filter(({ grade }) => grade !== null).length;

  return (
    <ReportPage
      title={`Assignment grades: ${assignment.title}`}
      delivery={delivery}
      facts={[
        ['Due', assignment.dueAt ? formatDate(assignment.dueAt) : 'No due date'],
        ['Graded', `${String(graded)} of ${String(rows.length)} students`],
        ['Class average', average === null ? 'No grades yet' : formatPercent(average)],
      ]}
    >
      <table className={reportTableClass}>
        <thead>
          <tr>
            <th className={reportHeadClass}>Student</th>
            <th className={reportHeadClass}>STEAMX ID</th>
            <th className={reportHeadClass}>Submitted</th>
            <th className={reportHeadClass}>Grade</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.studentId}>
              <td className={reportCellClass}>{row.name}</td>
              <td className={reportCellClass}>{row.steamxId}</td>
              <td className={reportCellClass}>
                {row.submittedAt ? formatDate(row.submittedAt) : '—'}
                {row.submittedAt && row.isLate && ' (late)'}
              </td>
              <td className={reportCellClass}>{resultLabel(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ReportPage>
  );
}
