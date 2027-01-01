import { useLocation, useNavigate, useParams } from 'react-router';
import { CourseTint } from '@/components/course/CourseTint';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { DateTile } from '@/components/DateTile';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { Alert } from '@/components/ui/alert';
import { cardClass } from '@/components/ui/card-styles';
import { RecordError } from '@/components/ui/record-error';
import { AssignmentContent } from '@/features/assignments/components/AssignmentContent';
import { AssignmentEditorColumns } from '@/features/assignments/components/AssignmentEditorLayout';
import { normalizeRubric } from '@/features/assignments/model/blueprint';
import { getReturnPath } from '@/features/auth/model/redirects';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import type { Delivery } from '@/features/deliveries/model/types';
import { useDelivery, useDeliveryReleaseOutline } from '@/features/deliveries/queries';
import { isTeacherDashboard } from '@/features/teacher/dashboard/return-path';
import { formatDateTime } from '@/lib/date-helper';
import { getLoadError } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { AssignmentActions } from '../components/AssignmentActions';
import { AssignmentDeliveryCard } from '../components/AssignmentDeliveryCard';
import { AssignmentFormSkeleton } from '../components/AssignmentFormSkeleton';
import { AssignmentVisibility } from '../components/AssignmentVisibility';
import { ASSIGNMENT_STATUS } from '../config';
import {
  anchorLabel,
  contentLockReason,
  countToGrade,
  toBlueprintItems,
} from '../model/assignment';
import { describeDueDate } from '@/lib/due-date';
import { cn } from '@/lib/utils';
import type { DeliveryAssignmentDetail } from '../model/types';
import { useDeliveryAssignment } from '../queries';
import { usePageTitle } from '@/lib/use-page-title';

/** A number out of a total, with a bar in the course colour. */
function Progress({
  label,
  value,
  total,
  note,
  barClass,
}: {
  label: string;
  value: number;
  total: number;
  note?: string;
  barClass: string;
}) {
  const percent = total === 0 ? 0 : Math.min(100, (value / total) * 100);

  return (
    <div>
      <dt className="text-sm text-neutral-600">{label}</dt>
      <dd className="mt-0.5 text-sm text-neutral-700">
        <span className="text-lg font-semibold text-neutral-900">{value}</span> of {total}
        {note && <span className="font-medium text-neutral-900"> · {note}</span>}
        <span
          aria-hidden="true"
          className="mt-2 block h-1.5 overflow-hidden rounded-full bg-neutral-200"
        >
          <span
            className={cn('block h-full rounded-full', barClass)}
            style={{ width: `${String(percent)}%` }}
          />
        </span>
      </dd>
    </div>
  );
}

function AssignmentDetails({
  delivery,
  assignment,
  backTo,
}: {
  delivery: Delivery;
  assignment: DeliveryAssignmentDetail;
  backTo: string;
}) {
  const navigate = useNavigate();
  const outline = useDeliveryReleaseOutline(delivery.id);
  const { status, description, dueAt, submittedCount, gradedCount } = assignment;
  const colors = COURSE_THUMBNAILS[courseThumbnailKey(delivery.course)];
  const lockReason = contentLockReason(assignment);
  const toGrade = countToGrade(assignment);
  const settings = [
    { label: 'Attached to', value: anchorLabel(assignment, outline.data) },
    { label: 'Resubmission', value: assignment.allowResubmission ? 'Allowed' : 'Not allowed' },
    {
      label: 'Made from',
      value: assignment.sourceTemplateId ? 'A STEAMX template' : 'Your own questions',
    },
  ];

  return (
    <div className="space-y-6">
      <section
        aria-label="Overview"
        className="overflow-hidden rounded-lg border border-border bg-white"
      >
        <div className="relative isolate flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
          <CourseTint className={colors.sky} />
          <p className="text-sm text-neutral-700">
            <AssignmentVisibility delivery={delivery} assignment={assignment} />
          </p>
          <AssignmentActions
            delivery={delivery}
            assignment={assignment}
            from={backTo}
            alwaysShowSubmissions
            onDeleted={() => void navigate(backTo, { replace: true })}
          />
        </div>
        <dl className="grid gap-6 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
          <div className="flex items-center gap-3">
            {dueAt && <DateTile date={new Date(dueAt)} />}
            <div className="min-w-0">
              <dt className="text-sm text-neutral-600">Due date</dt>
              <dd className="mt-0.5 text-sm">
                <span className="block font-semibold text-neutral-900">
                  {describeDueDate(dueAt)}
                </span>
                <span className="text-neutral-600">
                  {dueAt ? formatDateTime(dueAt) : 'Needed before you can publish.'}
                </span>
              </dd>
            </div>
          </div>
          {(status === 'PUBLISHED' || submittedCount > 0) && (
            <>
              <Progress
                label="Submitted"
                value={submittedCount}
                total={delivery.activeStudentCount}
                barClass={colors.bar}
              />
              <Progress
                label="Graded"
                value={gradedCount}
                total={submittedCount}
                note={toGrade > 0 ? `${String(toGrade)} to grade` : undefined}
                barClass={colors.bar}
              />
            </>
          )}
        </dl>
      </section>
      <AssignmentEditorColumns
        aside={
          <>
            <AssignmentDeliveryCard delivery={delivery} />
            <section aria-label="Settings" className={cn(cardClass, 'sm:p-5')}>
              <h2 className="font-sans text-base font-semibold text-neutral-900">Settings</h2>
              <dl className="mt-3 divide-y divide-border text-sm">
                {settings.map(({ label, value }) => (
                  <div key={label} className="flex justify-between gap-4 py-2.5 last:pb-0">
                    <dt className="shrink-0 text-neutral-600">{label}</dt>
                    <dd className="min-w-0 text-right font-medium wrap-anywhere text-neutral-900">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </>
        }
      >
        {description && (
          <section aria-label="Instructions for students" className={cardClass}>
            <h2 className="font-sans text-base font-semibold text-neutral-900">
              Instructions for students
            </h2>
            <p className="mt-2 text-sm wrap-anywhere whitespace-pre-wrap text-neutral-700">
              {description}
            </p>
          </section>
        )}
        <div className={cn(cardClass, 'space-y-6')}>
          {lockReason && <Alert variant="info">{lockReason}</Alert>}
          <AssignmentContent
            items={toBlueprintItems(assignment.items)}
            rubric={normalizeRubric(assignment.rubric)}
          />
        </div>
      </AssignmentEditorColumns>
    </div>
  );
}

export function TeacherAssignmentDetailPage() {
  const { id = '', assignmentId = '' } = useParams();
  const location = useLocation();
  const assignment = useDeliveryAssignment(id, assignmentId);
  const delivery = useDelivery(id);
  usePageTitle(assignment.data?.title ?? 'Assignment', delivery.data?.label ?? 'My deliveries');
  const backTo =
    getReturnPath(location.state) ??
    (id ? PATHS.teacher.deliveryAssignments(id) : PATHS.teacher.deliveries);
  const fromDashboard = isTeacherDashboard(backTo);
  const status = assignment.data && ASSIGNMENT_STATUS[assignment.data.status];
  const loadError = getLoadError(assignment) ?? getLoadError(delivery);

  let content;
  if (!id || !assignmentId) {
    content = <Alert>Assignment not found.</Alert>;
  } else if (loadError) {
    content = (
      <RecordError
        resource="Assignment"
        error={loadError}
        backTo={backTo}
        backLabel={fromDashboard ? 'Back to dashboard' : 'Back to assignments'}
        onRetry={() => void Promise.all([assignment.refetch(), delivery.refetch()])}
      />
    );
  } else if (!assignment.data || !delivery.data) {
    content = <AssignmentFormSkeleton />;
  } else {
    content = (
      <AssignmentDetails delivery={delivery.data} assignment={assignment.data} backTo={backTo} />
    );
  }

  return (
    <FormPageLayout
      bare
      title={assignment.data?.title ?? 'Assignment details'}
      subtitle={delivery.data ? `In ${delivery.data.displayName}` : 'Assignment details'}
      backTo={backTo}
      backLabel={fromDashboard ? 'Dashboard' : 'Assignments'}
      tag={status?.label}
      tagVariant={status?.variant}
      tabs={delivery.data && <DeliveryBlockedNotice delivery={delivery.data} />}
    >
      {content}
    </FormPageLayout>
  );
}
