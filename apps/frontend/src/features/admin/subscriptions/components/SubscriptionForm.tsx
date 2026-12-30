import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { toast } from 'sonner';
import { School } from 'lucide-react';
import { FormSection } from '@/components/form/FormSection';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { FormActions } from '@/components/form/FormActions';
import { Alert } from '@/components/ui/alert';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ActionError, type ActionFailure } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { API_ERROR_CODE, getErrorMessage, getFieldErrors, hasErrorCode } from '@/lib/api-errors';
import { formatDayMonthYear } from '@/lib/date-helper';
import { oneYearTermEnd, todayInIndia } from '@/lib/india-date';
import { PATHS } from '@/lib/paths';
import { plural } from '@/lib/plural';
import { useFocusFirstError } from '@/lib/use-focus-first-error';
import { useCourses } from '@/features/admin/courses/queries';
import { findOverlappingTerm } from '../api/api';
import { getRenewalStart, isRenewedWithoutGap } from '../model/rules';
import type {
  CreateSubscriptionPayload,
  RenewSubscriptionPayload,
  Subscription,
  UpdateSubscriptionPayload,
} from '../model/types';
import { subscriptionFormSchema, type SubscriptionFormValues } from '../model/schemas';
import { useCreateSubscription, useRenewSubscription, useUpdateSubscription } from '../queries';
import { SubscriptionAccessFields } from './SubscriptionAccessFields';
import { SubscriptionTermsFields } from './SubscriptionTermsFields';

type SubscriptionFormProps =
  | {
      mode: 'create';
      /** School already chosen when the form opens. */
      presetSchool?: { id: string; name: string };
      /** Course already chosen when the form opens. */
      presetCourseId?: string;
      onDone: (saved: Subscription) => void;
      onCancel: () => void;
    }
  | {
      mode: 'edit' | 'renew';
      subscription: Subscription;
      /** Called after a create or renew. Saving an edit stays on the page. */
      onDone: (saved: Subscription) => void;
      onCancel: () => void;
    };

function getDefaultDates(
  subscription: Subscription | undefined,
  mode: SubscriptionFormProps['mode'],
) {
  if (subscription && mode === 'edit') {
    return { startDate: subscription.startDate, endDate: subscription.endDate };
  }
  const startDate = subscription ? getRenewalStart(subscription) : todayInIndia();
  return { startDate, endDate: oneYearTermEnd(startDate) };
}

export function SubscriptionForm(props: SubscriptionFormProps) {
  const { mode, onDone, onCancel } = props;
  const subscription = mode === 'create' ? undefined : props.subscription;
  const presetSchool = mode === 'create' ? props.presetSchool : undefined;
  const presetCourseId = mode === 'create' ? props.presetCourseId : undefined;
  const create = useCreateSubscription();
  const renew = useRenewSubscription();
  const update = useUpdateSubscription();
  const courses = useCourses(
    { page: 1, limit: 100, q: '', status: 'ACTIVE' },
    { enabled: !subscription },
  );
  const [formError, setFormError] = useState<ActionFailure | null>(null);
  /** An edit that ends access sooner, waiting for the admin to confirm it. */
  const [shortening, setShortening] = useState<SubscriptionFormValues | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, dirtyFields, isDirty, isSubmitting },
  } = useForm<SubscriptionFormValues>({
    mode: 'onTouched',
    resolver: zodResolver(subscriptionFormSchema),
    defaultValues: {
      schoolId: subscription?.schoolId ?? presetSchool?.id ?? '',
      courseId: subscription?.courseId ?? presetCourseId ?? '',
      ...getDefaultDates(subscription, mode),
      maxDeliveries: subscription?.maxDeliveries,
    },
    // An edit follows newer server data, except in the fields the admin has changed.
    values:
      mode === 'edit' && subscription
        ? {
            schoolId: subscription.schoolId,
            courseId: subscription.courseId,
            ...getDefaultDates(subscription, mode),
            maxDeliveries: subscription.maxDeliveries,
          }
        : undefined,
    resetOptions: { keepDirtyValues: true },
  });
  const busy = isSubmitting || create.isPending || renew.isPending || update.isPending;
  const [formRef, focusFirstError] = useFocusFirstError<HTMLFormElement>(busy);
  const [startDate, endDate, maxDeliveries] = useWatch({
    control,
    name: ['startDate', 'endDate', 'maxDeliveries'],
  });
  const activeDeliveries = subscription?.activeDeliveries ?? null;
  const today = todayInIndia();

  const keepOneYear = (nextStart: string) => {
    // A half-typed date can be empty or have a year of five digits.
    const isFullDate = nextStart.length === 'YYYY-MM-DD'.length;
    if (isFullDate && !dirtyFields.endDate) {
      setValue('endDate', oneYearTermEnd(nextStart), { shouldValidate: true });
    }
  };

  const describeOverlap = async (error: unknown, values: SubscriptionFormValues) => {
    try {
      const term = await findOverlappingTerm({
        ...values,
        exceptId: mode === 'edit' ? subscription?.id : undefined,
      });
      if (term) {
        return `Overlaps the term ${formatDayMonthYear(term.startDate)} to ${formatDayMonthYear(term.endDate)}.`;
      }
    } catch {
      // The dates of the other term are only a help. The general message below still applies.
    }
    return getErrorMessage(error);
  };

  const showError = async (error: unknown, values: SubscriptionFormValues) => {
    const fieldErrors = getFieldErrors(error);
    const fields = ['schoolId', 'courseId', 'startDate', 'endDate', 'maxDeliveries'] as const;
    let hasMappedFieldError = false;
    for (const field of fields) {
      if (Object.hasOwn(fieldErrors, field)) {
        setError(field, { message: fieldErrors[field] });
        hasMappedFieldError = true;
      }
    }
    if (hasMappedFieldError) {
      focusFirstError();
      return;
    }

    if (hasErrorCode(error, API_ERROR_CODE.SUBSCRIPTION_OVERLAP)) {
      const field = mode === 'edit' ? 'endDate' : 'startDate';
      setError(field, { message: await describeOverlap(error, values) });
      focusFirstError();
      return;
    }
    if (hasErrorCode(error, API_ERROR_CODE.SUBSCRIPTION_INVALID_DATE_RANGE)) {
      setError('endDate', { message: getErrorMessage(error) });
      focusFirstError();
      return;
    }
    if (hasErrorCode(error, API_ERROR_CODE.DELIVERY_CAP_BELOW_ACTIVE)) {
      setError('maxDeliveries', { message: getErrorMessage(error) });
      focusFirstError();
      return;
    }
    setFormError({ error });
  };

  const save = async (values: SubscriptionFormValues) => {
    setFormError(null);
    try {
      if (mode === 'edit' && subscription) {
        // Only changed fields, so an old value never overwrites a newer one.
        const body: UpdateSubscriptionPayload = {
          ...(dirtyFields.endDate && { endDate: values.endDate }),
          ...(dirtyFields.maxDeliveries && { maxDeliveries: values.maxDeliveries }),
        };
        if (Object.keys(body).length === 0) {
          toast.info('No changes to save');
          return;
        }
        await update.mutateAsync({ id: subscription.id, body });
        reset(values, { keepDirtyValues: false });
        toast.success('Subscription updated');
        return;
      }
      if (mode === 'renew' && subscription) {
        const body: RenewSubscriptionPayload = {
          startDate: values.startDate,
          endDate: values.endDate,
          maxDeliveries: values.maxDeliveries,
        };
        onDone(await renew.mutateAsync({ id: subscription.id, body }));
      } else {
        const body: CreateSubscriptionPayload = {
          schoolId: values.schoolId,
          courseId: values.courseId,
          startDate: values.startDate,
          endDate: values.endDate,
          maxDeliveries: values.maxDeliveries,
        };
        onDone(await create.mutateAsync(body));
      }
    } catch (error) {
      await showError(error, values);
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (busy) return;
    if (
      mode === 'edit' &&
      subscription?.status === 'ACTIVE' &&
      dirtyFields.endDate &&
      values.endDate < subscription.endDate
    ) {
      setShortening(values);
      return;
    }
    await save(values);
  });

  const endsNow = shortening !== null && shortening.endDate < today;

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        void onSubmit(event);
      }}
      className="space-y-5"
    >
      <UnsavedChangesGuard when={isDirty && !isSubmitting} />
      {formError && <ActionError failure={formError} />}
      {subscription && (
        <p className="rounded-lg bg-neutral-50 p-4 text-sm text-neutral-600">
          {mode === 'edit'
            ? "School, course and start date can't be changed."
            : `Adds a new term after the one ending ${formatDayMonthYear(subscription.endDate)}. Existing deliveries, students and grades continue. You don't need a new delivery.`}
        </p>
      )}
      {mode === 'renew' && subscription && <NextTermNotice subscription={subscription} />}

      {subscription ? (
        <FormSection icon={School} title="Access">
          <div className="grid gap-x-4 sm:grid-cols-2">
            <FormField label="School">
              {(aria) => <Input {...aria} value={subscription.schoolName} disabled />}
            </FormField>
            <FormField label="Course">
              {(aria) => <Input {...aria} value={subscription.courseTitle} disabled />}
            </FormField>
          </div>
        </FormSection>
      ) : (
        <SubscriptionAccessFields
          control={control}
          errors={errors}
          disabled={busy}
          courses={courses}
          presetSchoolName={presetSchool?.name}
        />
      )}
      <SubscriptionTermsFields
        register={register}
        errors={errors}
        disabled={busy}
        startDateDisabled={mode === 'edit'}
        onStartDateChange={keepOneYear}
        deliveriesInUse={mode === 'edit' ? activeDeliveries : null}
        isOver={mode !== 'edit' && startDate <= endDate && endDate !== '' && endDate < today}
        isBelowUse={
          mode === 'renew' && activeDeliveries !== null && maxDeliveries < activeDeliveries
        }
      />

      <FormActions
        busy={busy}
        busyLabel={mode === 'create' ? 'Creating…' : mode === 'edit' ? 'Saving…' : 'Renewing…'}
        submitLabel={
          mode === 'create'
            ? 'Create subscription'
            : mode === 'edit'
              ? 'Save changes'
              : 'Renew subscription'
        }
        onCancel={onCancel}
        showRequiredNote
        submitDisabled={
          !subscription && (courses.isPending || courses.isError || !courses.data.items.length)
        }
      />
      <ConfirmDialog
        open={shortening !== null}
        tone="danger"
        title={endsNow ? 'End access now?' : 'End access earlier?'}
        description={[
          endsNow
            ? `The end date is before today. ${subscription?.schoolName ?? 'The school'} loses ${subscription?.courseTitle ?? 'the course'} now.`
            : `The last day of ${subscription?.courseTitle ?? 'the course'} for ${subscription?.schoolName ?? 'the school'} becomes ${formatDayMonthYear(shortening?.endDate ?? '')}, not ${formatDayMonthYear(subscription?.endDate ?? '')}.`,
          `${plural(activeDeliveries ?? 0, 'active delivery is', 'active deliveries are')} affected.`,
        ].join(' ')}
        confirmLabel={endsNow ? 'End access' : 'Save new end date'}
        onConfirm={() => {
          if (!shortening) return;
          setShortening(null);
          void save(shortening);
        }}
        onCancel={() => {
          setShortening(null);
        }}
      />
    </form>
  );
}

/** Renewing adds a term after the last one, so it can't close a gap before the next term. */
function NextTermNotice({ subscription }: { subscription: Subscription }) {
  const { state } = useLocation() as { state: unknown };
  const { id, status, endDate, nextTerm } = subscription;
  if (!nextTerm) return null;
  if (status === 'ACTIVE' && !isRenewedWithoutGap(subscription)) {
    return (
      <Alert variant="warning">
        This term ends on {formatDayMonthYear(endDate)} and the next one starts on{' '}
        {formatDayMonthYear(nextTerm.startDate)}. The school has no access in between.{' '}
        <Link to={PATHS.admin.subscriptionEdit(id)} state={state} className="font-medium underline">
          Extend this term
        </Link>{' '}
        to close the gap. The dates below add another term after the next one.
      </Alert>
    );
  }
  return (
    <Alert variant="info">
      Already renewed until {formatDayMonthYear(nextTerm.endDate)}. This adds another term after it.
    </Alert>
  );
}
