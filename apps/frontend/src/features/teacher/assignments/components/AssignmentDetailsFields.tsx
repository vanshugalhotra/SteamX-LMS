/** Title, description, due date and resubmission, shared by Create, Use template and Edit. */
import { ClipboardList } from 'lucide-react';
import { FormSection } from '@/components/form/FormSection';
import { Alert } from '@/components/ui/alert';
import { Checkbox } from '@/components/ui/choice';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { AssignmentDefaults } from '@/features/assignments/model/types';
import type { AssignmentDetailsValues } from '../model/details-form';
import { PastDueWarning } from './PastDueWarning';

interface AssignmentDetailsFieldsProps {
  values: AssignmentDetailsValues;
  onChange: (change: Partial<AssignmentDetailsValues>) => void;
  errors: Record<string, string>;
  limits: AssignmentDefaults['limits'];
  /** Has single choice questions, which show right and wrong marks after the due date. */
  isQuiz: boolean;
  dueAtHelp?: string;
  disabled: boolean;
}

export function AssignmentDetailsFields({
  values,
  onChange,
  errors,
  limits,
  isQuiz,
  dueAtHelp,
  disabled,
}: AssignmentDetailsFieldsProps) {
  return (
    <FormSection icon={ClipboardList} title="Assignment details">
      <FormField label="Title" required error={errors.title}>
        {(aria) => (
          <Input
            {...aria}
            value={values.title}
            maxLength={limits.titleMaxLength}
            disabled={disabled}
            onChange={(event) => {
              onChange({ title: event.target.value });
            }}
          />
        )}
      </FormField>
      <FormField label="Description" error={errors.description}>
        {(aria) => (
          <Textarea
            {...aria}
            value={values.description}
            maxLength={limits.descriptionMaxLength}
            rows={5}
            disabled={disabled}
            onChange={(event) => {
              onChange({ description: event.target.value });
            }}
          />
        )}
      </FormField>
      <FormField label="Due date" help={dueAtHelp} error={errors.dueAt}>
        {(aria) => (
          <Input
            {...aria}
            type="datetime-local"
            value={values.dueAt}
            disabled={disabled}
            onChange={(event) => {
              onChange({ dueAt: event.target.value });
            }}
          />
        )}
      </FormField>
      <PastDueWarning dueAt={values.dueAt} />
      <Checkbox
        label="Allow resubmission"
        description="A new submission replaces the old one and clears its grade. Turn this off before you start grading."
        checked={values.allowResubmission}
        disabled={disabled}
        onChange={(event) => {
          onChange({ allowResubmission: event.target.checked });
        }}
      />
      {isQuiz && values.allowResubmission && (
        <Alert variant="warning">
          Students see which answers were wrong after the due date, and can then submit again.
        </Alert>
      )}
    </FormSection>
  );
}
