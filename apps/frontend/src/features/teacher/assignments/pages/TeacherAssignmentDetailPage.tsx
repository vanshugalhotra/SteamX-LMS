import { useLocation, useNavigate, useParams } from 'react-router';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { Alert } from '@/components/ui/alert';
import { RecordError } from '@/components/ui/record-error';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { AssignmentContent } from '@/features/assignments/components/AssignmentContent';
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
import { AssignmentVisibility } from '../components/AssignmentVisibility';
import { ASSIGNMENT_STATUS } from '../config';
import { anchorLabel, contentLockReason, toBlueprintItems } from '../model/assignment';
import { describeDueDate } from '@/lib/due-date';
import type { DeliveryAssignmentDetail } from '../model/types';
import { useDeliveryAssignment } from '../queries';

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
  const lockReason = contentLockReason(assignment);
  const facts = [
    {
      label: 'Due date',
      value: assignment.dueAt
        ? `${formatDateTime(assignment.dueAt)} (${describeDueDate(assignment.dueAt)})`
        : 'No due date',
    },
    {
      label: 'Submitted',
      value: `${String(assignment.submittedCount)} of ${String(delivery.activeStudentCount)}`,
    },
    { label: 'Graded', value: String(assignment.gradedCount) },
    { label: 'Resubmission', value: assignment.allowResubmission ? 'Allowed' : 'Not allowed' },
    { label: 'Attached to', value: anchorLabel(assignment, outline.data) },
  ];

  return (
    <div className="space-y-6">
      <BrandBackdrop className="rounded-3xl p-6 text-brand-navy lg:p-8">
        <div className="relative max-w-3xl">
          <p className="text-sm font-semibold">{delivery.displayName}</p>
          <h2 className="mt-2 text-2xl font-semibold">{assignment.title}</h2>
          {assignment.description && (
            <p className="mt-1 text-sm whitespace-pre-wrap">{assignment.description}</p>
          )}
        </div>
      </BrandBackdrop>
      <div className="space-y-4">
        <AssignmentActions
          delivery={delivery}
          assignment={assignment}
          from={backTo}
          onDeleted={() => void navigate(backTo, { replace: true })}
        />
        <p className="text-sm text-gray-600">
          <AssignmentVisibility delivery={delivery} assignment={assignment} />
        </p>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {facts.map(({ label, value }) => (
            <div key={label} className="rounded-xl bg-gray-50 p-3">
              <dt className="text-xs text-gray-600">{label}</dt>
              <dd className="mt-1 text-sm font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {lockReason && <Alert variant="info">{lockReason}</Alert>}
      </div>
      <AssignmentContent
        items={toBlueprintItems(assignment.items)}
        rubric={normalizeRubric(assignment.rubric)}
      />
    </div>
  );
}

export function TeacherAssignmentDetailPage() {
  const { id = '', assignmentId = '' } = useParams();
  const location = useLocation();
  const assignment = useDeliveryAssignment(id, assignmentId);
  const delivery = useDelivery(id);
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
    content = (
      <p role="status" aria-label="Loading assignment" className="p-8 text-center text-sm">
        Loading assignment…
      </p>
    );
  } else {
    content = (
      <AssignmentDetails delivery={delivery.data} assignment={assignment.data} backTo={backTo} />
    );
  }

  return (
    <FormPageLayout
      title={assignment.data?.title ?? 'Assignment details'}
      subtitle="Assignment details"
      backTo={backTo}
      backLabel={fromDashboard ? 'Dashboard' : 'Assignments'}
      tag={status?.label}
      tagVariant={status?.variant}
      className="max-w-5xl"
      tabs={delivery.data && <DeliveryBlockedNotice delivery={delivery.data} />}
    >
      {content}
    </FormPageLayout>
  );
}
