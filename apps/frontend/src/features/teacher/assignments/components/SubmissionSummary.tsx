/** Top of the grading page: which assignment and class this is, and how far grading has come. */
import { formatPercent } from '@/lib/format-percent';
import { Eye } from 'lucide-react';
import { DateTile } from '@/components/DateTile';
import { PrintButton } from '@/components/PrintButton';
import { ButtonLink } from '@/components/ui/button-link';
import type { Delivery } from '@/features/deliveries/model/types';
import { formatDate } from '@/lib/date-helper';
import { describeDueDate } from '@/lib/due-date';
import { PATHS } from '@/lib/paths';
import { AssignmentReport } from '@/features/teacher/reports/components/AssignmentReport';
import { averagePercent } from '../model/roster';
import type { DeliveryAssignmentDetail, TeacherSubmissionListItem } from '../model/types';
import { GradingArt } from './GradingArt';

function ProgressStat({ label, value, total }: { label: string; value: number; total: number }) {
  const percent = total === 0 ? 0 : (value / total) * 100;
  return (
    <div>
      <dt className="text-xs text-neutral-800">{label}</dt>
      <dd>
        <span className="text-base font-semibold whitespace-nowrap">
          {value} of {total}
        </span>
        <span
          aria-hidden="true"
          className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white"
        >
          <span
            className="block h-full rounded-full bg-secondary"
            style={{ width: `${String(percent)}%` }}
          />
        </span>
      </dd>
    </div>
  );
}

export function SubmissionSummary({
  delivery,
  assignment,
  rows,
  assignmentLinkState,
}: {
  delivery: Delivery;
  assignment: DeliveryAssignmentDetail;
  rows: TeacherSubmissionListItem[];
  /** Router state for the assignment page, so it links back to the right list. */
  assignmentLinkState: unknown;
}) {
  const { dueAt } = assignment;
  const submitted = rows.filter(({ state }) => state !== 'NOT_SUBMITTED').length;
  const graded = rows.filter(({ state }) => state === 'GRADED').length;
  const average = averagePercent(rows);

  return (
    <header className="relative isolate overflow-hidden rounded-lg bg-teal-200 p-4 text-neutral-900 sm:p-6">
      <span
        aria-hidden="true"
        className="absolute -top-24 -right-16 -z-10 size-96 rounded-full bg-white/35 max-md:hidden"
      />
      {/* Beside the title on tablets, beside the whole text where there is room. */}
      <GradingArt className="absolute top-4 right-4 -z-10 w-72 max-md:hidden xl:top-1/2 xl:right-6 xl:w-80 xl:-translate-y-1/2 min-[90rem]:w-104" />
      <div className="md:mr-76 xl:mr-84">
        <h1 className="text-lg font-semibold wrap-anywhere sm:text-xl">{assignment.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-sm wrap-anywhere">{delivery.displayName}</p>
          <ButtonLink
            to={PATHS.teacher.deliveryAssignment(delivery.id, assignment.id)}
            state={assignmentLinkState}
            variant="secondary"
            size="sm"
          >
            <Eye aria-hidden="true" />
            View assignment
          </ButtonLink>
          {rows.length > 0 && (
            <PrintButton size="sm" fileName={`${assignment.title} - ${delivery.displayName}`}>
              <AssignmentReport delivery={delivery} assignment={assignment} rows={rows} />
            </PrintButton>
          )}
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-4 xl:mr-84">
        <div className="flex items-center gap-3">
          {dueAt && <DateTile date={new Date(dueAt)} />}
          <p className="min-w-0 text-base font-semibold">
            {describeDueDate(dueAt)}
            {dueAt && (
              <span className="block text-xs font-normal text-neutral-800">
                {formatDate(dueAt, { dateStyle: 'medium' })}
              </span>
            )}
          </p>
        </div>
        <dl
          aria-label="Class summary"
          className="grid max-w-md flex-1 basis-72 grid-cols-3 gap-x-4 sm:gap-x-6"
        >
          <ProgressStat label="Submitted" value={submitted} total={rows.length} />
          <ProgressStat label="Graded" value={graded} total={submitted} />
          <div>
            <dt className="text-xs text-neutral-800">Average</dt>
            <dd className="text-base font-semibold">
              {average === null ? '—' : formatPercent(average)}
            </dd>
          </div>
        </dl>
      </div>
    </header>
  );
}
