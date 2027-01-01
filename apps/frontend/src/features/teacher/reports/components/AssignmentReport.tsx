/** Every student's result for one assignment. */
import { formatPercent } from '@/lib/format-percent';
import {
  reportCellClass,
  reportHeadClass,
  ReportSummary,
  reportTableClass,
} from '@/components/ReportPage';
import type { Delivery } from '@/features/deliveries/model/types';
import { averagePercent } from '@/features/teacher/assignments/model/roster';
import type {
  DeliveryAssignmentDetail,
  TeacherSubmissionListItem,
} from '@/features/teacher/assignments/model/types';
import { formatDate } from '@/lib/date-helper';
import { gradeLabel } from '../model/report-text';
import { DeliveryReportPage, ReportResult } from './DeliveryReportPage';

/** Without a submission, `isLate` says that the due date has passed. */
const isMissing = ({ state, isLate }: TeacherSubmissionListItem) =>
  state === 'NOT_SUBMITTED' && isLate;

function resultLabel(row: TeacherSubmissionListItem) {
  if (row.grade) return gradeLabel(row.grade);
  if (row.state !== 'NOT_SUBMITTED') return 'To grade';
  return isMissing(row) ? 'Missing' : 'Not submitted';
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
  const submitted = rows.filter(({ state }) => state !== 'NOT_SUBMITTED').length;
  const graded = rows.filter(({ grade }) => grade !== null).length;

  return (
    <DeliveryReportPage
      title={assignment.title}
      subtitle="Assignment grades"
      delivery={delivery}
      facts={[['Due', assignment.dueAt ? formatDate(assignment.dueAt) : 'No due date']]}
    >
      <ReportSummary
        items={[
          ['Class average', average === null ? 'No grades yet' : formatPercent(average)],
          ['Submitted', `${String(submitted)} of ${String(rows.length)}`],
          ['Graded', `${String(graded)} of ${String(submitted)}`],
          ['Missing', String(rows.filter(isMissing).length)],
        ]}
      />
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
              <td className={`${reportCellClass} font-semibold text-neutral-900`}>{row.name}</td>
              <td className={reportCellClass}>{row.steamxId}</td>
              <td className={reportCellClass}>
                {row.submittedAt ? formatDate(row.submittedAt) : '—'}
                {row.submittedAt && row.isLate && ' (late)'}
              </td>
              <td className={reportCellClass}>
                <ReportResult
                  label={resultLabel(row)}
                  graded={row.grade !== null}
                  missing={isMissing(row)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </DeliveryReportPage>
  );
}
