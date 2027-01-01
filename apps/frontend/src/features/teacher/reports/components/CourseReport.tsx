/** All students against all assignments of one delivery. */
import {
  reportCellClass,
  reportHeadClass,
  ReportSummary,
  reportTableClass,
} from '@/components/ReportPage';
import type { Delivery, DeliveryGrades } from '@/features/deliveries/model/types';
import { formatDate } from '@/lib/date-helper';
import { splitColumns } from '@/lib/split-columns';
import { cn } from '@/lib/utils';
import { cellLabel, gradeLabel } from '../model/report-text';
import { DeliveryReportPage, ReportResult } from './DeliveryReportPage';

/** What fits across A4 landscape beside the names and averages. */
const ASSIGNMENTS_PER_TABLE = 8;

export function CourseReport({
  delivery,
  grades: { students, assignments, classAverage },
  className,
}: {
  delivery: Delivery;
  grades: DeliveryGrades;
  /** The class the grades are limited to. */
  className?: string;
}) {
  const parts = splitColumns(assignments, ASSIGNMENTS_PER_TABLE);

  return (
    <DeliveryReportPage
      title="Course grades"
      subtitle={className ?? 'All classes'}
      delivery={delivery}
    >
      <ReportSummary
        items={[
          ['Class average', classAverage ? gradeLabel(classAverage) : 'No grades yet'],
          ['Students', String(students.length)],
          ['Assignments', String(assignments.length)],
          [
            'Missing work',
            String(students.reduce((total, { missingCount }) => total + missingCount, 0)),
          ],
        ]}
      />
      {parts.map((columns, index) => (
        <section key={columns[0].id} className={cn('space-y-2', index > 0 && 'break-before-page')}>
          {parts.length > 1 && (
            <h2 className="text-sm font-semibold text-black">
              Assignments, part {index + 1} of {parts.length}
            </h2>
          )}
          <table className={`${reportTableClass} table-fixed text-xs`}>
            <thead>
              <tr>
                <th className={`${reportHeadClass} w-40`}>Student</th>
                <th className={`${reportHeadClass} w-36`}>Average</th>
                {columns.map(({ id, title, dueAt }) => (
                  <th key={id} className={`${reportHeadClass} wrap-anywhere`}>
                    {title}
                    {dueAt && <span className="block font-normal">Due {formatDate(dueAt)}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <td className={reportCellClass}>
                    <span className="font-semibold text-neutral-900">{student.name}</span>
                    <span className="block text-neutral-600">{student.steamxId}</span>
                  </td>
                  <td className={reportCellClass}>
                    <span className="font-semibold text-neutral-900">
                      {student.average ? gradeLabel(student.average) : '—'}
                    </span>
                    <span className="block text-neutral-600">
                      {student.gradedCount} graded, {student.missingCount} missing
                    </span>
                  </td>
                  {columns.map(({ id }) => {
                    const cell = student.cells.find(({ assignmentId }) => assignmentId === id);
                    return (
                      <td key={id} className={reportCellClass}>
                        <ReportResult
                          label={cellLabel(cell)}
                          graded={Boolean(cell?.grade)}
                          missing={cell?.isMissing ?? false}
                        />
                        {cell?.isLate && <span className="block text-neutral-600">Late</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="bg-neutral-100 font-semibold text-neutral-900">
                <td className={reportCellClass}>Class average</td>
                <td className={reportCellClass}>{classAverage ? gradeLabel(classAverage) : '—'}</td>
                {columns.map(({ id, average }) => (
                  <td key={id} className={reportCellClass}>
                    {average ? gradeLabel(average) : '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </section>
      ))}
      <p className="text-xs text-neutral-600">
        Averages count graded work only. Missing: past the due date with nothing submitted. A dash:
        no grade, or the assignment does not count for the student.
      </p>
    </DeliveryReportPage>
  );
}
