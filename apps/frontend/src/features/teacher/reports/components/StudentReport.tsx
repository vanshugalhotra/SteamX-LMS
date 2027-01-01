/** Report card of one student in one delivery. Made to be handed out, so unopened quiz scores stay off. */
import { classSectionLabel } from '@/features/class-sections/types';
import {
  reportCellClass,
  reportHeadClass,
  ReportSummary,
  reportTableClass,
} from '@/components/ReportPage';
import type { Delivery, StudentProgressDetail } from '@/features/deliveries/model/types';
import { formatDate } from '@/lib/date-helper';
import { cardGradeLabel, gradeLabel, sortByDueDate } from '../model/report-text';
import { DeliveryReportPage, ReportResult } from './DeliveryReportPage';

export function StudentReport({
  delivery,
  student,
}: {
  delivery: Delivery;
  student: StudentProgressDetail;
}) {
  const { assignments, lessons, classSection } = student;
  const graded = assignments.filter(({ gradeOpenToStudent }) => gradeOpenToStudent).length;
  const missing = assignments.filter(({ isOverdue }) => isOverdue).length;
  const completed = lessons.filter((lesson) => lesson.completed).length;

  return (
    <DeliveryReportPage
      title={student.name}
      subtitle="Report card"
      delivery={delivery}
      facts={[
        ['STEAMX ID', student.steamxId],
        ['Class', classSectionLabel(classSection)],
      ]}
    >
      <ReportSummary
        items={[
          [
            'Average grade',
            student.openGradeAverage ? gradeLabel(student.openGradeAverage) : 'No grades yet',
          ],
          ['Graded', `${String(graded)} of ${String(assignments.length)}`],
          ['Missing', String(missing)],
          ['Lessons completed', `${String(completed)} of ${String(lessons.length)}`],
        ]}
      />
      {assignments.length === 0 ? (
        <p>No assignments yet.</p>
      ) : (
        <table className={reportTableClass}>
          <thead>
            <tr>
              <th className={reportHeadClass}>Assignment</th>
              <th className={reportHeadClass}>Due</th>
              <th className={reportHeadClass}>Submitted</th>
              <th className={reportHeadClass}>Grade</th>
            </tr>
          </thead>
          <tbody>
            {sortByDueDate(assignments).map((assignment) => (
              <tr key={assignment.id}>
                <td className={reportCellClass}>
                  <span className="font-semibold text-neutral-900">{assignment.title}</span>
                  {assignment.feedback && (
                    <span className="mt-0.5 block whitespace-pre-line text-neutral-700">
                      Feedback: {assignment.feedback}
                    </span>
                  )}
                </td>
                <td className={`${reportCellClass} w-28`}>
                  {assignment.dueAt ? formatDate(assignment.dueAt) : '—'}
                </td>
                <td className={`${reportCellClass} w-28`}>
                  {assignment.submittedAt ? formatDate(assignment.submittedAt) : '—'}
                  {assignment.submittedAt && assignment.isLate && ' (late)'}
                </td>
                <td className={`${reportCellClass} w-36`}>
                  <ReportResult
                    label={cardGradeLabel(assignment)}
                    graded={assignment.gradePercent !== null && assignment.gradeOpenToStudent}
                    missing={assignment.isOverdue}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-xs text-neutral-600">
        The average counts graded work only. Missing: past the due date with nothing submitted.
      </p>
    </DeliveryReportPage>
  );
}
