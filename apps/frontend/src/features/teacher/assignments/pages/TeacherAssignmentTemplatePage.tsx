import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate, useParams } from 'react-router';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { ActionError, ErrorState, type ActionFailure } from '@/components/ui/error-state';
import { RecordError } from '@/components/ui/record-error';
import { AssignmentContent } from '@/features/assignments/components/AssignmentContent';
import { AssignmentRubricEditor } from '@/features/assignments/components/AssignmentRubricEditor';
import { toRubricPayload, validateRubric } from '@/features/assignments/model/blueprint-form';
import type {
  AssignmentDefaults,
  AssignmentRubricCategory,
  AssignmentTemplate,
} from '@/features/assignments/model/types';
import {
  useActiveAssignmentTemplates,
  useAssignmentDefaults,
  useVisibleAssignmentTemplate,
} from '@/features/assignments/queries';
import { getReturnPath } from '@/features/auth/model/redirects';
import { isTeacherDashboard } from '@/features/teacher/dashboard/return-path';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery } from '@/features/deliveries/model/types';
import { useDelivery } from '@/features/deliveries/queries';
import { getFieldErrors, getLoadError, type ErrorOverrides } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { AssignmentDetailsFields } from '../components/AssignmentDetailsFields';
import { CreateAssignmentButtons } from '../components/CreateAssignmentButtons';
import { TemplatePicker } from '../components/TemplatePicker';
import { hasSingleChoice } from '../model/assignment';
import {
  toDetailsPayload,
  validateDetails,
  type AssignmentDetailsValues,
} from '../model/details-form';
import {
  allDeliveryAssignmentsQueryOptions,
  useCreateDeliveryAssignmentFromTemplate,
} from '../queries';
import { useFinishCreate } from '../use-finish-create';

const COPY_ERRORS: ErrorOverrides = {
  NOT_FOUND: 'This template is no longer available for this delivery.',
  CONFLICT: 'The delivery changed while you were copying. Refresh and try again.',
};

/** The API names rubric fields `rubric.0.name`; the editor uses `rubric-0-name`. */
function mapCopyErrors(fields: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(fields).map(([field, message]) => [field.replaceAll('.', '-'), message]),
  );
}

function CopyForm({
  deliveryId,
  template,
  defaults,
  from,
  saving,
  onSavingChange,
}: {
  deliveryId: string;
  template: AssignmentTemplate;
  defaults: AssignmentDefaults;
  from: string;
  /** Kept by the page, because the template must not change while its copy is being saved. */
  saving: boolean;
  onSavingChange: (saving: boolean) => void;
}) {
  const navigate = useNavigate();
  const copy = useCreateDeliveryAssignmentFromTemplate();
  const finish = useFinishCreate(deliveryId, from);
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>();
  const [initialDetails] = useState<AssignmentDetailsValues>(() => ({
    title: template.title,
    description: template.description ?? '',
    dueAt: '',
    allowResubmission: template.blueprint.allowResubmission,
  }));
  const [details, setDetails] = useState(initialDetails);
  /** Null keeps the template's own rubric. */
  const [customRubric, setCustomRubric] = useState<AssignmentRubricCategory[] | null>(null);
  const [failedCheck, setFailedCheck] = useState<'draft' | 'publish' | null>(null);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const { items, rubric } = template.blueprint;

  const check = (level: 'draft' | 'publish') => ({
    ...validateDetails(
      details,
      defaults,
      level === 'publish' ? 'Enter a due date to publish' : null,
    ),
    ...validateRubric(customRubric, defaults.limits.rubric),
  });
  // Checked again on every change, so an error goes away as soon as it is fixed.
  const errors = { ...serverErrors, ...(failedCheck && check(failedCheck)) };

  const save = async (publish: boolean) => {
    const level = publish ? 'publish' : 'draft';
    setFormError(null);
    setServerErrors({});
    if (Object.keys(check(level)).length > 0) {
      setFailedCheck(level);
      focusFirstError();
      return;
    }
    setFailedCheck(null);
    onSavingChange(true);
    try {
      const created = await copy.mutateAsync({
        deliveryId,
        payload: {
          templateId: template.id,
          ...toDetailsPayload(details),
          allowResubmission: details.allowResubmission,
          ...(customRubric && { rubric: toRubricPayload(customRubric) ?? undefined }),
        },
      });
      await finish(created, publish);
    } catch (error) {
      setServerErrors(mapCopyErrors(getFieldErrors(error)));
      setFormError({ error, overrides: COPY_ERRORS });
      focusFirstError();
    } finally {
      onSavingChange(false);
    }
  };

  return (
    <form
      ref={formRef}
      noValidate
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        void save(false);
      }}
    >
      <UnsavedChangesGuard
        when={customRubric !== null || JSON.stringify(details) !== JSON.stringify(initialDetails)}
      />
      <AssignmentDetailsFields
        values={details}
        onChange={(change) => {
          setDetails({ ...details, ...change });
          setServerErrors({});
        }}
        errors={errors}
        limits={defaults.limits}
        isQuiz={hasSingleChoice(items)}
        dueAtHelp="Needed before you can publish."
        disabled={saving}
      />
      <p className="text-sm text-muted-foreground">
        The questions are copied as they are and can&apos;t be changed.
      </p>
      <AssignmentContent items={items} rubric={customRubric ? null : rubric} />
      {rubric && (
        <AssignmentRubricEditor
          rubric={customRubric}
          initialCategories={rubric}
          onChange={(next) => {
            setCustomRubric(next);
            setServerErrors({});
          }}
          defaults={defaults}
          disabled={saving}
          blockedByChoice={false}
          errors={errors}
          toggleLabel="Customize rubric"
          description="Change the rubric for this assignment only."
        />
      )}
      {formError && <ActionError failure={formError} />}
      <CreateAssignmentButtons
        saving={saving}
        onCancel={() => void navigate(from, { replace: true })}
        onPublish={() => void save(true)}
      />
    </form>
  );
}

function UseTemplate({ delivery, from }: { delivery: Delivery; from: string }) {
  const [templateId, setTemplateId] = useState('');
  const [saving, setSaving] = useState(false);
  const templates = useActiveAssignmentTemplates(delivery.course.id);
  // Only marks used templates. Without it the API still refuses a second copy.
  const existing = useQuery(allDeliveryAssignmentsQueryOptions(delivery.id));
  const template = useVisibleAssignmentTemplate(templateId);
  const defaults = useAssignmentDefaults();

  const templatesError = getLoadError(templates);
  const templateError = getLoadError(template);
  const defaultsError = getLoadError(defaults);

  if (templatesError) {
    return <ErrorState error={templatesError} onRetry={() => void templates.refetch()} />;
  }
  if (!templates.data) {
    return (
      <p role="status" className="p-8 text-center text-sm">
        Loading templates…
      </p>
    );
  }
  if (templates.data.length === 0) {
    return <Alert variant="info">No active templates are available for this course.</Alert>;
  }

  const usedPaths = new Map(
    (existing.data ?? []).flatMap(({ id, sourceTemplateId }) =>
      sourceTemplateId
        ? [[sourceTemplateId, PATHS.teacher.deliveryAssignment(delivery.id, id)] as const]
        : [],
    ),
  );

  let selected = null;
  if (templateError) {
    selected = <ErrorState error={templateError} onRetry={() => void template.refetch()} />;
  } else if (defaultsError) {
    selected = <ErrorState error={defaultsError} onRetry={() => void defaults.refetch()} />;
  } else if (template.data && defaults.data) {
    selected = (
      <CopyForm
        key={template.data.id}
        deliveryId={delivery.id}
        template={template.data}
        defaults={defaults.data}
        from={from}
        saving={saving}
        onSavingChange={setSaving}
      />
    );
  } else if (templateId) {
    selected = (
      <p role="status" className="text-sm text-gray-600">
        Loading template…
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <TemplatePicker
        templates={templates.data}
        selectedId={templateId}
        usedPaths={usedPaths}
        disabled={saving}
        onSelect={setTemplateId}
      />
      {selected}
    </div>
  );
}

export function TeacherAssignmentTemplatePage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const delivery = useDelivery(id);
  const backTo =
    getReturnPath(location.state) ??
    (id ? PATHS.teacher.deliveryAssignments(id) : PATHS.teacher.deliveries);

  let backLabel = 'Assignments';
  if (!id) backLabel = 'Deliveries';
  else if (isTeacherDashboard(backTo)) backLabel = 'Dashboard';

  const deliveryError = getLoadError(delivery);

  let content;
  if (!id) {
    content = <Alert>Delivery not found.</Alert>;
  } else if (deliveryError) {
    content = (
      <RecordError
        resource="Delivery"
        error={deliveryError}
        backTo={PATHS.teacher.deliveries}
        backLabel="Back to deliveries"
        onRetry={() => void delivery.refetch()}
      />
    );
  } else if (!delivery.data) {
    content = (
      <p role="status" className="p-8 text-center text-sm">
        Loading delivery…
      </p>
    );
  } else if (isDeliveryBlocked(delivery.data)) {
    content = <DeliveryBlockedNotice delivery={delivery.data} />;
  } else {
    content = <UseTemplate delivery={delivery.data} from={backTo} />;
  }

  return (
    <FormPageLayout
      title="Use template"
      subtitle={delivery.data ? `For ${delivery.data.displayName}` : 'Copy a ready-made assignment'}
      backTo={backTo}
      backLabel={backLabel}
      className="max-w-4xl"
    >
      {content}
    </FormPageLayout>
  );
}
