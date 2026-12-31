import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { FormSection } from '@/components/form/FormSection';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import type { SubscriptionFormValues } from '../model/schemas';

interface SubscriptionTermsFieldsProps {
  register: UseFormRegister<SubscriptionFormValues>;
  errors: FieldErrors<SubscriptionFormValues>;
  disabled: boolean;
  startDateDisabled: boolean;
  onStartDateChange: (value: string) => void;
  /** Active deliveries of the term being edited, or null when it is not the current one. */
  deliveriesInUse: number | null;
  /** The term ends before today. */
  isOver: boolean;
  /** The limit is lower than the number of deliveries that already exist. */
  isBelowUse: boolean;
}

const LIMIT_HELP = 'The most active deliveries this school can have for this course.';

export function SubscriptionTermsFields({
  register,
  errors,
  disabled,
  startDateDisabled,
  onStartDateChange,
  deliveriesInUse,
  isOver,
  isBelowUse,
}: SubscriptionTermsFieldsProps) {
  return (
    <>
      <FormSection
        title="Term"
        description={`Dates are in India time. The end date is the last day of access.${
          startDateDisabled ? " The start date can't be changed." : ''
        }`}
      >
        <div className="grid gap-x-4 sm:grid-cols-2">
          <FormField label="Start date" required error={errors.startDate?.message}>
            {(aria) => (
              <Input
                {...aria}
                {...register('startDate', {
                  onChange: (event: { target: { value: string } }) => {
                    onStartDateChange(event.target.value);
                  },
                })}
                type="date"
                disabled={disabled || startDateDisabled}
              />
            )}
          </FormField>
          <FormField label="End date" required error={errors.endDate?.message}>
            {(aria) => <Input {...aria} {...register('endDate')} type="date" disabled={disabled} />}
          </FormField>
        </div>
        {isOver && (
          <Alert variant="warning" className="mb-5">
            This term is already over. It will be saved as Expired.
          </Alert>
        )}
      </FormSection>
      <FormSection title="Delivery limit">
        <div className="sm:w-1/2 sm:pr-2">
          <FormField
            label="Max deliveries"
            required
            help={
              deliveriesInUse === null
                ? LIMIT_HELP
                : `${LIMIT_HELP} ${String(deliveriesInUse)} in use.`
            }
            error={errors.maxDeliveries?.message}
          >
            {(aria) => (
              <Input
                {...aria}
                {...register('maxDeliveries', { valueAsNumber: true })}
                type="number"
                min={1}
                step={1}
                placeholder="e.g. 4"
                disabled={disabled}
              />
            )}
          </FormField>
        </div>
        {isBelowUse && (
          <Alert variant="warning" className="mb-5">
            Existing deliveries stay, but no new ones can be created.
          </Alert>
        )}
      </FormSection>
    </>
  );
}
