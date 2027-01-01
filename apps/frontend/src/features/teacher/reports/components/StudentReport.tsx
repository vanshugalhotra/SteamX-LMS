/** Report card of one student in one delivery. Made to be handed out, so unopened quiz scores stay off. */
import type { Delivery, StudentProgressDetail } from '@/features/deliveries/model/types';
import { formatDate } from '@/lib/date-helper';
import { cardGradeLabel, gradeLabel, sortByDueDate } from '../model/report-text';
import {
  reportCellClass,
  ReportFacts,
  reportHeadClass,
  ReportPage,
  reportTableClass,
} from './ReportPage';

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
    <ReportPage
      title="Report card"
      delivery={delivery}
      facts={[
        ['Student', student.name],
        ['STEAMX ID', student.steamxId],
        ['Class', `${classSection.className} - ${classSection.sectionName}`],
      ]}
    >
      <ReportFacts
        className="print-together border border-black p-3"
        facts={[
          [
            'Average of graded work',
            student.openGradeAverage ? gradeLabel(student.openGradeAverage) : 'No grades yet',
          ],
          ['Graded', `${String(graded)} of ${String(assignments.length)} assignments`],
          ['Missing', String(missing)],
          ['Lessons completed', `${String(completed)} of ${String(lessons.length)} released`],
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
                  <span className="font-semibold">{assignment.title}</span>
                  {assignment.feedback && (
                    <span className="block whitespace-pre-line">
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
                <td className={`${reportCellClass} w-32`}>{cardGradeLabel(assignment)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </ReportPage>
  );
}
