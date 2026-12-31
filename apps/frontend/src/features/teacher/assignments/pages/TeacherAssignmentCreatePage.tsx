import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { BookOpen } from 'lucide-react';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { FormSection } from '@/components/form/FormSection';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { AsyncSelect, type AsyncOption } from '@/components/ui/async-select';
import { staticOptionSearch } from '@/components/ui/async-select-utils';
import { Button } from '@/components/ui/button';
import { ActionError, ErrorState, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { RecordError } from '@/components/ui/record-error';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { AssignmentStudentPreview } from '@/features/assignments/components/AssignmentStudentPreview';
import {
  mapServerBlueprintErrors,
  toBlueprintItemsPayload,
  toRubricPayload,
  validateBlueprint,
} from '@/features/assignments/model/blueprint-form';
import type { AssignmentDefaults } from '@/features/assignments/model/types';
import { useAssignmentDefaults } from '@/features/assignments/queries';
import { getReturnPath } from '@/features/auth/model/redirects';
import { isTeacherDashboard } from '@/features/teacher/dashboard/return-path';
import { DeliveryBlockedNotice } from '@/features/deliveries/components/DeliveryBlockedNotice';
import { isDeliveryBlocked } from '@/features/deliveries/model/status';
import type { Delivery, ReleaseModule } from '@/features/deliveries/model/types';
import { useDelivery, useDeliveryReleaseOutline } from '@/features/deliveries/queries';
import { API_ERROR_CODE, getFieldErrors, getLoadError, hasErrorCode } from '@/lib/api-errors';
import { PATHS } from '@/lib/paths';
import { useCreateAttemptId } from '@/lib/use-create-attempt-id';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import {
  AssignmentContentFields,
  type AssignmentContentValues,
} from '../components/AssignmentContentFields';
import { AssignmentDetailsFields } from '../components/AssignmentDetailsFields';
import { CreateAssignmentButtons } from '../components/CreateAssignmentButtons';
import { hasSingleChoice } from '../model/assignment';
import {
  toDetailsPayload,
  validateDetails,
  type AssignmentDetailsValues,
} from '../model/details-form';
import { useCreateDeliveryAssignment } from '../queries';
import { useFinishCreate } from '../use-finish-create';

const EMPTY_DETAILS: AssignmentDetailsValues = {
  title: '',
  description: '',
  dueAt: '',
  allowResubmission: false,
};
const EMPTY_CONTENT: AssignmentContentValues = { items: [], rubric: null };

/** Each module, then its lessons. Work on a teacher-only lesson could never be published. */
function attachOptions(modules: ReleaseModule[]): AsyncOption[] {
  return [
    { value: '', label: 'Whole course' },
    ...modules.flatMap((module) => [
      { value: module.id, label: module.title },
      ...module.lessons
        .filter((lesson) => lesson.audience === 'STUDENT')
        .map((lesson) => ({
          value: lesson.id,
          label: `${module.title} › ${lesson.title}${lesson.released ? '' : ' (not released)'}`,
        })),
    ]),
  ];
}

function CreateForm({
  delivery,
  defaults,
  from,
}: {
  delivery: Delivery;
  defaults: AssignmentDefaults;
  from: string;
}) {
  const navigate = useNavigate();
  const outline = useDeliveryReleaseOutline(delivery.id);
  const create = useCreateDeliveryAssignment();
  const createAttempt = useCreateAttemptId();
  const finish = useFinishCreate(delivery.id, from);
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>();
  const [view, setView] = useState<'build' | 'preview'>('build');
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [content, setContent] = useState(EMPTY_CONTENT);
  const [attachedTo, setAttachedTo] = useState('');
  const [failedCheck, setFailedCheck] = useState<'draft' | 'publish' | null>(null);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  const [saving, setSaving] = useState(false);

  const modules = outline.data?.modules;
  const options = useMemo(() => attachOptions(modules ?? []), [modules]);

  const check = (level: 'draft' | 'publish') => ({
    ...validateDetails(
      details,
      defaults,
      level === 'publish' ? 'Enter a due date to publish' : null,
    ),
    ...validateBlueprint(content.items, content.rubric, defaults, level === 'publish'),
  });
  // Checked again on every change, so an error goes away as soon as it is fixed.
  const errors = { ...serverErrors, ...(failedCheck && check(failedCheck)) };

  const save = async (publish: boolean) => {
    const level = publish ? 'publish' : 'draft';
    setFormError(null);
    setServerErrors({});
    if (Object.keys(check(level)).length > 0) {
      setFailedCheck(level);
      setView('build');
      focusFirstError();
      return;
    }
    setFailedCheck(null);
    setSaving(true);
    const isModule = modules?.some((module) => module.id === attachedTo);
    try {
      const created = await create.mutateAsync({
        deliveryId: delivery.id,
        payload: {
          id: createAttempt.id,
          ...toDetailsPayload(details),
          ...(attachedTo && (isModule ? { moduleId: attachedTo } : { lessonId: attachedTo })),
          blueprint: {
            items: toBlueprintItemsPayload(content.items),
            rubric: toRubricPayload(content.rubric),
            allowResubmission: details.allowResubmission,
          },
        },
      });
      createAttempt.renew();
      await finish(created, publish);
    } catch (error) {
      if (hasErrorCode(error, API_ERROR_CODE.DUPLICATE_REQUEST)) {
        createAttempt.renew();
        toast.message('Assignment was already created. The assignments list has been refreshed.');
        void navigate(from, { replace: true, state: { discardChanges: true } });
        return;
      }
      const { metadata, blueprint } = mapServerBlueprintErrors(getFieldErrors(error));
      setServerErrors({ ...metadata, ...blueprint });
      setFormError({ error });
      setView('build');
      focusFirstError();
    } finally {
      setSaving(false);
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
        when={
          details.title !== '' ||
          details.description !== '' ||
          details.dueAt !== '' ||
          details.allowResubmission ||
          content.items.length > 0 ||
          content.rubric !== null ||
          attachedTo !== ''
        }
      />
      <SegmentedControl
        label="View"
        hideLabel
        inline
        options={[
          { value: 'build', label: 'Build' },
          { value: 'preview', label: 'Student preview' },
        ]}
        value={view}
        onChange={setView}
      />
      {view === 'preview' && (
        <AssignmentStudentPreview
          title={details.title}
          description={details.description}
          courseName={delivery.course.title}
          items={content.items}
          rubric={content.rubric}
          dueAt={details.dueAt}
          allowResubmission={details.allowResubmission}
        />
      )}
      {/* Hidden, not removed, so switched-off rubric text survives a look at the preview. */}
      <div hidden={view === 'preview'} className="space-y-5">
        <AssignmentDetailsFields
          values={details}
          onChange={(change) => {
            setDetails({ ...details, ...change });
            setServerErrors({});
          }}
          errors={errors}
          limits={defaults.limits}
          isQuiz={hasSingleChoice(content.items)}
          dueAtHelp="Needed before you can publish."
          disabled={saving}
        />
        <AssignmentContentFields
          values={content}
          onChange={(next) => {
            setContent(next);
            setServerErrors({});
          }}
          defaults={defaults}
          errors={errors}
          disabled={saving}
        />
        <FormSection icon={BookOpen} title="Attached to">
          <FormField
            label="Attach to"
            help="Can't be changed after you save."
            error={errors.moduleId || errors.lessonId}
          >
            {(aria) => (
              <AsyncSelect
                {...aria}
                value={attachedTo}
                initialLabel={options.find((option) => option.value === attachedTo)?.label}
                onChange={setAttachedTo}
                useSearch={(search) => staticOptionSearch(options, search)}
                placeholder={outline.isPending ? 'Loading lessons…' : 'Whole course'}
                disabled={saving || !outline.data}
              />
            )}
          </FormField>
          {outline.isError && (
            <Alert
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void outline.refetch()}
                >
                  Retry
                </Button>
              }
            >
              We couldn&apos;t load the modules and lessons.
            </Alert>
          )}
        </FormSection>
      </div>
      {formError && <ActionError failure={formError} />}
      <CreateAssignmentButtons
        saving={saving}
        onCancel={() => void navigate(from, { replace: true })}
        onPublish={() => void save(true)}
      />
    </form>
  );
}

export function TeacherAssignmentCreatePage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const delivery = useDelivery(id);
  const defaults = useAssignmentDefaults();
  const backTo =
    getReturnPath(location.state) ??
    (id ? PATHS.teacher.deliveryAssignments(id) : PATHS.teacher.deliveries);

  const deliveryError = getLoadError(delivery);
  const defaultsError = getLoadError(defaults);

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
  } else if (defaultsError) {
    content = <ErrorState error={defaultsError} onRetry={() => void defaults.refetch()} />;
  } else if (!delivery.data || !defaults.data) {
    content = (
      <p role="status" className="p-8 text-center text-sm">
        Loading…
      </p>
    );
  } else if (isDeliveryBlocked(delivery.data)) {
    content = <DeliveryBlockedNotice delivery={delivery.data} />;
  } else {
    content = <CreateForm delivery={delivery.data} defaults={defaults.data} from={backTo} />;
  }

  return (
    <FormPageLayout
      title="Create assignment"
      subtitle={delivery.data ? `For ${delivery.data.displayName}` : 'Set new work for a delivery'}
      backTo={backTo}
      backLabel={isTeacherDashboard(backTo) ? 'Dashboard' : 'Assignments'}
      className="max-w-4xl"
    >
      {content}
    </FormPageLayout>
  );
}
