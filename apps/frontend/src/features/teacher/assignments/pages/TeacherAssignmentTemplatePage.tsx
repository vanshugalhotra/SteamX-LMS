import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LayoutTemplate, Plus } from 'lucide-react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigate, useParams } from 'react-router';
import { CourseTint } from '@/components/course/CourseTint';
import { COURSE_THUMBNAILS, courseThumbnailKey } from '@/components/course/course-thumbnails';
import { FormPageLayout } from '@/components/form/FormPageLayout';
import { LockedField } from '@/components/form/LockedField';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { cardClass } from '@/components/ui/card-styles';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState, type ActionFailure } from '@/components/ui/error-state';
import { RecordError } from '@/components/ui/record-error';
import { Skeleton } from '@/components/ui/skeleton';
import { AssignmentContent } from '@/features/assignments/components/AssignmentContent';
import { AssignmentEditorColumns } from '@/features/assignments/components/AssignmentEditorLayout';
import { AssignmentRubricEditor } from '@/features/assignments/components/AssignmentRubricEditor';
import { ReadyChecklist } from '@/features/assignments/components/ReadyChecklist';
import { toRubricPayload, validateRubric } from '@/features/assignments/model/blueprint-form';
import { attachedToLabel, contentsLabel } from '@/features/assignments/model/labels';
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
import { scrollToElement } from '@/lib/scroll';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { cn } from '@/lib/utils';
import { AssignmentDeliveryCard } from '../components/AssignmentDeliveryCard';
import { AssignmentDetailsFields } from '../components/AssignmentDetailsFields';
import { AssignmentFormSkeleton } from '../components/AssignmentFormSkeleton';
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
import { usePageTitle } from '@/lib/use-page-title';

const TIPS = [
  'You can use each template once per delivery.',
  'You can change the title, instructions, due date and rubric of your copy, but not its questions.',
  'Your copy stays the same if STEAMX changes the template later.',
];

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
  delivery,
  template,
  defaults,
  from,
  saving,
  onSavingChange,
}: {
  delivery: Delivery;
  template: AssignmentTemplate;
  defaults: AssignmentDefaults;
  from: string;
  /** Kept by the page, because the template must not change while its copy is being saved. */
  saving: boolean;
  onSavingChange: (saving: boolean) => void;
}) {
  const navigate = useNavigate();
  const copy = useCreateDeliveryAssignmentFromTemplate();
  const finish = useFinishCreate(delivery.id, from);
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
        deliveryId: delivery.id,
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
      onSubmit={(event) => {
        event.preventDefault();
        void save(false);
      }}
    >
      <UnsavedChangesGuard
        when={customRubric !== null || JSON.stringify(details) !== JSON.stringify(initialDetails)}
      />
      <AssignmentEditorColumns
        aside={
          <>
            <AssignmentDeliveryCard delivery={delivery} />
            <ReadyChecklist
              title="Before you publish"
              readyTitle="Ready to publish"
              steps={[
                { label: 'Enter a title', done: details.title.trim() !== '' },
                { label: 'Set a due date', done: details.dueAt !== '' },
              ]}
              note="Students can't see drafts. You can save one and publish it later."
            />
          </>
        }
      >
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
          attachedTo={
            <LockedField
              label="Attached to"
              help="Set by the template."
              value={attachedToLabel(template)}
            />
          }
          disabled={saving}
        />
        <div className={cn(cardClass, 'space-y-6')}>
          <Alert variant="info">
            The questions are copied as they are and can&apos;t be changed.
          </Alert>
          <AssignmentContent items={items} rubric={customRubric ? null : rubric} />
        </div>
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
            title="Your own rubric"
            description="Optional. Changes the rubric for this assignment only."
          />
        )}
        <CreateAssignmentButtons
          error={formError}
          saving={saving}
          onCancel={() => void navigate(from, { replace: true })}
          onPublish={() => void save(true)}
        />
      </AssignmentEditorColumns>
    </form>
  );
}

function UseTemplate({ delivery, from }: { delivery: Delivery; from: string }) {
  const [templateId, setTemplateId] = useState('');
  const [picking, setPicking] = useState(true);
  const areaRef = useRef<HTMLDivElement>(null);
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
      <div role="status" aria-label="Loading templates" className="space-y-6">
        <Skeleton className="h-11 max-w-md" />
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
      </div>
    );
  }
  if (templates.data.length === 0) {
    return (
      <EmptyState
        icon={LayoutTemplate}
        title="No templates yet"
        heading="h2"
        description="STEAMX hasn't added ready-made assignments to this course. You can write your own."
        action={
          <ButtonLink to={PATHS.teacher.deliveryAssignmentNew(delivery.id)} state={{ from }}>
            <Plus aria-hidden="true" />
            Create assignment
          </ButtonLink>
        }
      />
    );
  }

  const usedPaths =
    existing.data &&
    new Map(
      existing.data.flatMap(({ id, sourceTemplateId }) =>
        sourceTemplateId
          ? [[sourceTemplateId, PATHS.teacher.deliveryAssignment(delivery.id, id)] as const]
          : [],
      ),
    );
  const colors = COURSE_THUMBNAILS[courseThumbnailKey(delivery.course)];
  const chosen = templates.data.find(({ id }) => id === templateId);

  /** The clicked button is hidden next, so the focus moves to what replaces it. */
  const show = (change: () => void) => {
    flushSync(change);
    const area = areaRef.current;
    if (!area) return;
    area.focus({ preventScroll: true });
    scrollToElement(area);
  };

  let form;
  if (templateError) {
    form = <ErrorState error={templateError} onRetry={() => void template.refetch()} />;
  } else if (defaultsError) {
    form = <ErrorState error={defaultsError} onRetry={() => void defaults.refetch()} />;
  } else if (template.data && defaults.data) {
    form = (
      <CopyForm
        key={template.data.id}
        delivery={delivery}
        template={template.data}
        defaults={defaults.data}
        from={from}
        saving={saving}
        onSavingChange={setSaving}
      />
    );
  } else {
    form = <AssignmentFormSkeleton />;
  }

  return (
    <div
      ref={areaRef}
      tabIndex={-1}
      role="group"
      aria-label={picking ? 'Choose a template' : 'Set up the assignment'}
      className="scroll-mt-24 outline-none"
    >
      {picking && (
        <TemplatePicker
          templates={templates.data}
          selectedId={templateId}
          usedPaths={usedPaths}
          tint={colors.sky}
          onSelect={(id) => {
            show(() => {
              setTemplateId(id);
              setPicking(false);
            });
          }}
        />
      )}
      {chosen && (
        // Hidden, not removed, so going back to the same template keeps what was typed.
        <div hidden={picking} className="space-y-6">
          <section
            aria-label="Chosen template"
            className={cn(cardClass, 'relative isolate flex flex-wrap items-center gap-4')}
          >
            <CourseTint className={colors.sky} />
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-lg bg-white"
            >
              <LayoutTemplate className="size-5 text-neutral-800" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-sm text-neutral-700">Template</p>
              <h2 className="font-sans text-base font-semibold wrap-anywhere text-neutral-900">
                {chosen.title}
              </h2>
              <p className="mt-0.5 text-sm text-neutral-700">{contentsLabel(chosen)}</p>
            </div>
            <Button
              variant="secondary"
              className="max-sm:w-full"
              disabled={saving}
              onClick={() => {
                show(() => {
                  setPicking(true);
                });
              }}
            >
              Change template
            </Button>
          </section>
          {form}
        </div>
      )}
    </div>
  );
}

export function TeacherAssignmentTemplatePage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const delivery = useDelivery(id);
  usePageTitle('Use template', delivery.data?.label ?? 'My deliveries');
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
      <div role="status" aria-label="Loading delivery">
        <Skeleton className="h-56" />
      </div>
    );
  } else if (isDeliveryBlocked(delivery.data)) {
    content = <DeliveryBlockedNotice delivery={delivery.data} />;
  } else {
    content = <UseTemplate delivery={delivery.data} from={backTo} />;
  }

  return (
    <FormPageLayout
      bare
      title="Use template"
      subtitle={delivery.data ? `For ${delivery.data.displayName}` : 'Copy a ready-made assignment'}
      backTo={backTo}
      backLabel={backLabel}
      tips={TIPS}
    >
      {content}
    </FormPageLayout>
  );
}
