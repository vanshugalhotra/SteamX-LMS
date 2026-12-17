import { useState, type SubmitEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { AssignmentRubricEditor } from '@/features/assignments/components/AssignmentRubricEditor';
import type { AssignmentRubricCategory } from '@/features/assignments/model/types';
import {
  useActiveAssignmentTemplates,
  useAssignmentDefaults,
  useVisibleAssignmentTemplate,
} from '@/features/assignments/queries';
import { useDelivery } from '@/features/deliveries/queries';
import { ApiError } from '@/lib/api-client';
import { getErrorMessage, getFieldErrors } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { useCreateDeliveryAssignmentFromTemplate } from '../queries';

function getResourceMessage(error: unknown, resource: string) {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 403) return `You don't have access to ${resource}.`;
  if (status === 404) return `${resource.charAt(0).toUpperCase()}${resource.slice(1)} not found.`;
  return getErrorMessage(error);
}

function mapTemplateOverrideErrors(fields: Record<string, string>) {
  const mapped: Record<string, string> = {};
  for (const [field, message] of Object.entries(fields)) {
    if (field === 'title' || field === 'description' || field === 'dueAt') {
      mapped[field] = message;
      continue;
    }
    const rubricMatch = /^rubric\.(\d+)\.(name|description)$/.exec(field);
    if (rubricMatch) mapped[`rubric-${rubricMatch[1]}-${rubricMatch[2]}`] = message;
  }
  return mapped;
}

export function TeacherAssignmentTemplatePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const delivery = useDelivery(id);
  const canLoadTemplates =
    Boolean(delivery.data) &&
    delivery.data?.status === 'ACTIVE' &&
    delivery.data.subscriptionActive;
  const templates = useActiveAssignmentTemplates(delivery.data?.course.id ?? '', canLoadTemplates);
  const defaults = useAssignmentDefaults();
  const copy = useCreateDeliveryAssignmentFromTemplate();
  const [templateId, setTemplateId] = useState('');
  const template = useVisibleAssignmentTemplate(templateId);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [clearDescription, setClearDescription] = useState(false);
  const [dueAt, setDueAt] = useState('');
  const [resubmissionOverride, setResubmissionOverride] = useState<boolean | null>(null);
  const [rubricOverride, setRubricOverride] = useState<AssignmentRubricCategory[] | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const backTo = id ? PATHS.teacher.deliveryAssignments(id) : PATHS.teacher.deliveries;

  const chooseTemplate = (value: string) => {
    setTemplateId(value);
    setTitle('');
    setDescription('');
    setClearDescription(false);
    setDueAt('');
    setResubmissionOverride(null);
    setRubricOverride(null);
    setFieldErrors({});
    setFormError(null);
  };

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    if (!id || !template.data || !defaults.data) return;

    const errors: Record<string, string> = {};
    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    if (title && !normalizedTitle) errors.title = 'Enter a title or leave the override blank';
    else if (normalizedTitle.length > defaults.data.limits.titleMaxLength) {
      errors.title = `Use at most ${String(defaults.data.limits.titleMaxLength)} characters`;
    }
    if (description.length > defaults.data.limits.descriptionMaxLength) {
      errors.description = `Use at most ${String(defaults.data.limits.descriptionMaxLength)} characters`;
    }
    if (dueAt && Number.isNaN(new Date(dueAt).getTime())) errors.dueAt = 'Enter a valid due date';
    if (rubricOverride) {
      rubricOverride.forEach((category, index) => {
        if (!category.name.trim()) errors[`rubric-${String(index)}-name`] = 'Enter a category name';
        else if (category.name.trim().length > defaults.data.limits.rubric.nameMaxLength) {
          errors[`rubric-${String(index)}-name`] =
            `Use at most ${String(defaults.data.limits.rubric.nameMaxLength)} characters`;
        }
        if (
          (category.description ?? '').length > defaults.data.limits.rubric.descriptionMaxLength
        ) {
          errors[`rubric-${String(index)}-description`] =
            `Use at most ${String(defaults.data.limits.rubric.descriptionMaxLength)} characters`;
        }
      });
    }
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    try {
      const created = await copy.mutateAsync({
        deliveryId: id,
        payload: {
          templateId: template.data.id,
          ...(normalizedTitle ? { title: normalizedTitle } : {}),
          ...(clearDescription
            ? { description: null }
            : normalizedDescription
              ? { description: normalizedDescription }
              : {}),
          ...(dueAt ? { dueAt: new Date(dueAt).toISOString() } : {}),
          ...(resubmissionOverride !== null ? { allowResubmission: resubmissionOverride } : {}),
          ...(rubricOverride
            ? {
                rubric: rubricOverride.map((category) => ({
                  name: category.name.trim(),
                  description: category.description?.trim() ?? null,
                })),
              }
            : {}),
        },
      });
      void navigate(PATHS.teacher.deliveryAssignment(id, created.id), {
        state: { from: PATHS.teacher.deliveryAssignments(id) },
      });
    } catch (error) {
      const serverFields = mapTemplateOverrideErrors(getFieldErrors(error));
      setFieldErrors(serverFields);
      const codeOverrides = {
        FORBIDDEN: 'Your access or the course subscription has expired.',
        NOT_FOUND: 'This active template is no longer available for this delivery.',
        DELIVERY_NOT_ACTIVE: 'This delivery is no longer active. Return to its assignment list.',
        SUBSCRIPTION_EXPIRED: 'The course subscription has expired. Contact your administrator.',
        TEMPLATE_ALREADY_PUBLISHED_TO_DELIVERY:
          'This template has already been copied to this delivery.',
        DUPLICATE_REQUEST: 'This request was already processed. Check the assignment list.',
        CONFLICT: 'The delivery changed while you were copying. Refresh and try again.',
      } as const;
      setFormError(getErrorMessage(error, codeOverrides));
    }
  };

  let content;
  if (!id) {
    content = <Alert>Delivery not found.</Alert>;
  } else if (delivery.isPending) {
    content = (
      <p role="status" className="p-8 text-center text-sm">
        Loading delivery…
      </p>
    );
  } else if (delivery.isError) {
    const status = delivery.error instanceof ApiError ? delivery.error.status : 0;
    content = (
      <div className="space-y-3">
        <Alert>{getResourceMessage(delivery.error, 'delivery')}</Alert>
        {status !== 403 && status !== 404 && (
          <Button variant="secondary" onClick={() => void delivery.refetch()}>
            Try again
          </Button>
        )}
      </div>
    );
  } else if (delivery.data.status !== 'ACTIVE' || !delivery.data.subscriptionActive) {
    content = (
      <Alert>
        {delivery.data.status !== 'ACTIVE'
          ? 'Templates can only be used with an active delivery.'
          : 'Templates require an active course subscription.'}
      </Alert>
    );
  } else if (templates.isPending) {
    content = (
      <p role="status" className="p-8 text-center text-sm">
        Loading active templates…
      </p>
    );
  } else if (templates.isError) {
    const status = templates.error instanceof ApiError ? templates.error.status : 0;
    content = (
      <div className="space-y-3">
        <Alert>{getResourceMessage(templates.error, 'active templates')}</Alert>
        {status !== 403 && status !== 404 && (
          <Button variant="secondary" onClick={() => void templates.refetch()}>
            Try again
          </Button>
        )}
      </div>
    );
  } else if (!templates.data.length) {
    content = <Alert>No active templates are available for this course.</Alert>;
  } else {
    const selectedTemplate =
      template.data?.status === 'ACTIVE' && template.data.courseId === delivery.data.course.id
        ? template.data
        : undefined;
    const selectedTemplateError = template.isError ? template.error : undefined;
    const selectedTemplateStatus =
      selectedTemplateError instanceof ApiError ? selectedTemplateError.status : 0;

    content = (
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="space-y-5">
        {formError && <Alert>{formError}</Alert>}
        <fieldset disabled={copy.isPending} className="space-y-3">
          <legend className="mb-2 text-sm font-semibold text-brand-navy">
            Choose an active template
          </legend>
          {templates.data.map((candidate) => (
            <label
              key={candidate.id}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 outline-none transition-colors focus-within:ring-4 focus-within:ring-ring/40 ${
                templateId === candidate.id
                  ? 'border-coral-500 bg-coral-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <input
                type="radio"
                name="assignment-template"
                value={candidate.id}
                checked={templateId === candidate.id}
                onChange={() => {
                  chooseTemplate(candidate.id);
                }}
                className="mt-1 size-4 accent-coral-600"
                aria-label={`Use ${candidate.title}`}
              />
              <span>
                <span className="block font-semibold text-brand-navy">{candidate.title}</span>
                <span className="mt-1 block text-sm text-gray-600">
                  {candidate.itemCount} {candidate.itemCount === 1 ? 'item' : 'items'}
                  {candidate.hasRubric ? ' · Includes rubric' : ''}
                </span>
              </span>
            </label>
          ))}
        </fieldset>

        {templateId && template.isPending && (
          <p role="status" className="text-sm text-gray-600">
            Loading selected template…
          </p>
        )}
        {selectedTemplateError && (
          <div className="space-y-3">
            <Alert>{getResourceMessage(selectedTemplateError, 'template')}</Alert>
            {selectedTemplateStatus !== 403 && selectedTemplateStatus !== 404 && (
              <Button variant="secondary" type="button" onClick={() => void template.refetch()}>
                Try again
              </Button>
            )}
          </div>
        )}
        {templateId && !template.isPending && !selectedTemplate && !selectedTemplateError && (
          <Alert>This template is not available for the current delivery.</Alert>
        )}
        {selectedTemplate && defaults.isPending && (
          <p role="status" className="text-sm text-gray-600">
            Loading assignment defaults…
          </p>
        )}
        {selectedTemplate && defaults.isError && (
          <div className="space-y-3">
            <Alert>We couldn&apos;t load assignment defaults.</Alert>
            <Button variant="secondary" type="button" onClick={() => void defaults.refetch()}>
              Try again
            </Button>
          </div>
        )}
        {selectedTemplate && defaults.data && (
          <>
            <section className="space-y-4 rounded-[20px] border border-gray-200 bg-white p-5">
              <h2 className="text-[17px] font-bold text-brand-navy">Copy details</h2>
              <p className="text-sm text-gray-600">
                Leave an override blank to keep the value from “{selectedTemplate.title}”.
              </p>
              <FormField label="Title override" error={fieldErrors.title}>
                {(aria) => (
                  <Input
                    {...aria}
                    value={title}
                    maxLength={defaults.data.limits.titleMaxLength}
                    disabled={copy.isPending}
                    onChange={(event) => {
                      setTitle(event.currentTarget.value);
                    }}
                    placeholder={selectedTemplate.title}
                  />
                )}
              </FormField>
              <FormField label="Description override" error={fieldErrors.description}>
                {(aria) => (
                  <Textarea
                    {...aria}
                    value={description}
                    maxLength={defaults.data.limits.descriptionMaxLength}
                    rows={4}
                    disabled={copy.isPending}
                    onChange={(event) => {
                      setDescription(event.currentTarget.value);
                      setClearDescription(false);
                    }}
                    placeholder={selectedTemplate.description ?? 'No description'}
                  />
                )}
              </FormField>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={clearDescription}
                  disabled={copy.isPending}
                  onChange={(event) => {
                    setClearDescription(event.currentTarget.checked);
                    if (event.currentTarget.checked) setDescription('');
                  }}
                  className="size-4 accent-coral-600"
                />
                Clear copied description
              </label>
              <FormField label="Due date" error={fieldErrors.dueAt}>
                {(aria) => (
                  <Input
                    {...aria}
                    type="datetime-local"
                    value={dueAt}
                    disabled={copy.isPending}
                    onChange={(event) => {
                      setDueAt(event.currentTarget.value);
                    }}
                  />
                )}
              </FormField>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={resubmissionOverride ?? selectedTemplate.blueprint.allowResubmission}
                  disabled={copy.isPending}
                  onChange={(event) => {
                    setResubmissionOverride(event.currentTarget.checked);
                  }}
                  className="size-4 accent-coral-600"
                />
                Allow resubmission
              </label>
            </section>
            {selectedTemplate.blueprint.rubric && (
              <AssignmentRubricEditor
                enabled={rubricOverride !== null}
                categories={rubricOverride ?? selectedTemplate.blueprint.rubric}
                onEnabledChange={(enabled) => {
                  setRubricOverride(
                    enabled
                      ? (selectedTemplate.blueprint.rubric?.map((category) => ({ ...category })) ??
                          null)
                      : null,
                  );
                }}
                onChange={setRubricOverride}
                defaults={defaults.data}
                busy={copy.isPending}
                archived={false}
                blockedByChoice={false}
                errors={fieldErrors}
                toggleLabel="Customize rubric"
                description="Optionally override the rubric copied from this template."
              />
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => void navigate(backTo)}
                disabled={copy.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" variant="brand" disabled={copy.isPending}>
                {copy.isPending ? 'Copying…' : 'Create assignment'}
              </Button>
            </div>
          </>
        )}
        {!selectedTemplate && (
          <div className="flex justify-end">
            <Button type="button" variant="outline" onClick={() => void navigate(backTo)}>
              Back to assignments
            </Button>
          </div>
        )}
      </form>
    );
  }

  return (
    <FormPageLayout
      title="Use assignment template"
      subtitle="Create a delivery assignment from an active template"
      backTo={backTo}
      backLabel={id ? 'Assignments' : 'Deliveries'}
      className="max-w-4xl"
    >
      {content}
    </FormPageLayout>
  );
}
