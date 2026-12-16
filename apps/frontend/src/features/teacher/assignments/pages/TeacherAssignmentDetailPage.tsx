import { Pencil } from 'lucide-react';
import { useLocation, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { BrandBackdrop } from '@/features/admin/components/BrandBackdrop';
import { useDelivery } from '@/features/deliveries/queries';
import { ApiError } from '@/lib/api-client';
import { PATHS } from '@/lib/paths';
import type { DeliveryAssignmentItem } from '../model/types';
import { useDeliveryAssignment } from '../queries';
import { AssignmentLifecycleActions } from '../components/AssignmentLifecycleActions';

function formatDate(value: string | null) {
  return value
    ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(value),
      )
    : 'No due date';
}

function itemTypeLabel(type: DeliveryAssignmentItem['type']) {
  if (type === 'SINGLE_CHOICE') return 'Single choice';
  if (type === 'TEXT') return 'Text';
  return 'File upload';
}

function itemConfig(item: DeliveryAssignmentItem) {
  if (!item.config || typeof item.config !== 'object') return null;
  const config = item.config as Record<string, unknown>;
  if (item.type === 'TEXT') {
    return typeof config.maxLength === 'number'
      ? `Maximum length: ${String(config.maxLength)} characters`
      : null;
  }
  if (item.type === 'FILE_UPLOAD') {
    const details = [
      typeof config.maxFiles === 'number' ? `Up to ${String(config.maxFiles)} files` : null,
      typeof config.maxSizeMb === 'number' ? `Maximum size: ${String(config.maxSizeMb)} MB` : null,
      Array.isArray(config.allowedTypes) ? `Types: ${config.allowedTypes.join(', ')}` : null,
    ].filter((detail): detail is string => detail !== null);
    return details.length ? details.join(' · ') : null;
  }
  return null;
}

export function TeacherAssignmentDetailPage() {
  const { id = '', assignmentId = '' } = useParams();
  const location = useLocation();
  const fromState =
    typeof (location.state as { from?: unknown } | null)?.from === 'string'
      ? (location.state as { from: string }).from
      : undefined;
  const assignment = useDeliveryAssignment(id, assignmentId);
  const delivery = useDelivery(id);
  const backTo =
    fromState ?? (id ? PATHS.teacher.deliveryAssignments(id) : PATHS.teacher.deliveries);

  let content;
  if (!id || !assignmentId) {
    content = <Alert>Assignment not found.</Alert>;
  } else if (assignment.isPending) {
    content = (
      <p role="status" aria-label="Loading assignment" className="p-8 text-center text-sm">
        Loading assignment…
      </p>
    );
  } else if (assignment.isError) {
    const error = assignment.error;
    const status = error instanceof ApiError ? error.status : 0;
    content = (
      <div role="alert" className="space-y-3">
        <Alert>
          {status === 404
            ? 'Assignment not found.'
            : status === 403
              ? "You don't have access to this assignment."
              : "We couldn't load this assignment. Please try again."}
        </Alert>
        {status !== 404 && status !== 403 && (
          <Button variant="secondary" onClick={() => void assignment.refetch()}>
            Try again
          </Button>
        )}
      </div>
    );
  } else {
    const detail = assignment.data;
    const orderedItems = [...detail.items].sort((a, b) => a.position - b.position);
    content = (
      <div className="space-y-6">
        <BrandBackdrop className="rounded-3xl p-6 text-brand-navy lg:p-8">
          <div className="relative max-w-3xl">
            <p className="text-sm font-semibold">{delivery.data?.displayName ?? 'Delivery'}</p>
            <h2 className="mt-2 text-2xl font-semibold">{detail.title}</h2>
            <p className="mt-1 text-sm">
              {detail.description ?? 'Assignment details for this delivery.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Badge variant={detail.status === 'PUBLISHED' ? 'success' : 'warning'}>
                {detail.status}
              </Badge>
              {detail.allowResubmission && <Badge variant="neutral">Resubmission allowed</Badge>}
            </div>
          </div>
        </BrandBackdrop>
        <section aria-label="Assignment metadata">
          {!detail.contentEditable && (
            <Alert variant="info" className="mb-4">
              This assignment’s structure is locked after publication or a submission to protect
              student work. You can still update its title, description, due date, and resubmission
              settings from Edit.
            </Alert>
          )}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {detail.submissionCount > 0 && (
              <ButtonLink
                to={PATHS.teacher.deliveryAssignmentSubmissions(id, detail.id)}
                variant="brand"
                size="sm"
                className="rounded-lg"
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                Grade submissions
              </ButtonLink>
            )}
            <ButtonLink
              to={PATHS.teacher.deliveryAssignmentEdit(id, detail.id)}
              variant="outline"
              size="sm"
              className="rounded-lg"
            >
              Edit
            </ButtonLink>
            <AssignmentLifecycleActions
              deliveryId={id}
              assignmentId={detail.id}
              title={detail.title}
              status={detail.status}
              submissionCount={detail.submissionCount}
              className="contents"
            />
          </div>
          <p className="text-sm text-gray-700">
            {detail.description ?? 'No description provided.'}
          </p>
          <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-gray-50 p-3">
              <dt className="text-[10px] text-gray-600">Due date</dt>
              <dd className="mt-1 text-xs font-semibold">{formatDate(detail.dueAt)}</dd>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <dt className="text-[10px] text-gray-600">Resubmissions</dt>
              <dd className="mt-1 text-xs font-semibold">
                {detail.allowResubmission ? 'Allowed' : 'Not allowed'}
              </dd>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <dt className="text-[10px] text-gray-600">Submissions</dt>
              <dd className="mt-1 text-xs font-semibold">{detail.submissionCount}</dd>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <dt className="text-[10px] text-gray-600">Graded</dt>
              <dd className="mt-1 text-xs font-semibold">{detail.gradedCount}</dd>
            </div>
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            {detail.hasRubric && <Badge variant="neutral">Rubric included</Badge>}
            {detail.moduleId && <Badge variant="neutral">Module {detail.moduleId}</Badge>}
            {detail.lessonId && <Badge variant="neutral">Lesson {detail.lessonId}</Badge>}
          </div>
        </section>

        {detail.rubric && detail.rubric.length > 0 && (
          <section className="space-y-3" aria-label="Rubric">
            <h2 className="text-sm font-semibold">Rubric</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {detail.rubric.map((rubric, index) => (
                <div
                  key={`${rubric.name}-${String(index)}`}
                  className="rounded-xl border border-gray-200 p-3"
                >
                  <p className="text-xs font-semibold">{rubric.name}</p>
                  {rubric.description && (
                    <p className="mt-1 text-xs text-gray-600">{rubric.description}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <section aria-label="Assignment blueprint" className="space-y-3">
          <h2 className="text-sm font-semibold">Blueprint items</h2>
          {orderedItems.length ? (
            orderedItems.map((item, index) => (
              <article key={item.id} className="rounded-2xl border border-gray-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                      Item {index + 1}
                    </p>
                    <h3 className="mt-1 text-sm font-semibold">{item.prompt}</h3>
                  </div>
                  <Badge variant="neutral">{itemTypeLabel(item.type)}</Badge>
                </div>
                {item.type === 'SINGLE_CHOICE' && (
                  <ol className="mt-3 space-y-2">
                    {[...item.options]
                      .sort((a, b) => a.position - b.position)
                      .map((option) => (
                        <li key={option.id} className="rounded-lg bg-gray-50 px-3 py-2 text-xs">
                          {option.text}
                        </li>
                      ))}
                  </ol>
                )}
                {itemConfig(item) && (
                  <p className="mt-3 text-xs text-gray-600">{itemConfig(item)}</p>
                )}
              </article>
            ))
          ) : (
            <p className="rounded-xl bg-gray-50 p-5 text-center text-sm text-gray-600">
              No blueprint items.
            </p>
          )}
        </section>
      </div>
    );
  }

  const title = assignment.data?.title ?? 'Assignment details';
  return (
    <FormPageLayout
      title={title}
      subtitle="Assignment detail"
      backTo={backTo}
      backLabel="Assignments"
      tag={assignment.data?.status}
      tagVariant={assignment.data?.status === 'PUBLISHED' ? 'success' : 'warning'}
      className="max-w-5xl"
    >
      {content}
    </FormPageLayout>
  );
}
