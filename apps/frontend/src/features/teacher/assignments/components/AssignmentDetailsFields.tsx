/** Title, description, due date and resubmission, shared by Create, Use template and Edit. */
import type { ReactNode } from 'react';
import { ClipboardList } from 'lucide-react';
import { FormSection } from '@/components/form/FormSection';
import { Alert } from '@/components/ui/alert';
import { cardClass } from '@/components/ui/card-styles';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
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
  /** Field for the lesson or module, shown beside the due date. */
  attachedTo: ReactNode;
  disabled: boolean;
}

export function AssignmentDetailsFields({
  values,
  onChange,
  errors,
  limits,
  isQuiz,
  dueAtHelp,
  attachedTo,
  disabled,
}: AssignmentDetailsFieldsProps) {
  return (
    <div className={cardClass}>
      <FormSection icon={ClipboardList} iconClass="bg-teal-100" title="Details">
        <FormField label="Title" required error={errors.title}>
          {(aria) => (
            <Input
              {...aria}
              value={values.title}
              maxLength={limits.titleMaxLength}
              disabled={disabled}
              placeholder="e.g. Line-following bot build log"
              onChange={(event) => {
                onChange({ title: event.target.value });
              }}
            />
          )}
        </FormField>
        <FormField label="Instructions for students" error={errors.description}>
          {(aria) => (
            <Textarea
              {...aria}
              value={values.description}
              maxLength={limits.descriptionMaxLength}
              rows={4}
              disabled={disabled}
              placeholder="Explain what students should do and how you will review it."
              onChange={(event) => {
                onChange({ description: event.target.value });
              }}
            />
          )}
        </FormField>
        <div className="grid gap-x-6 sm:grid-cols-2">
          <FormField label="Due date" help={dueAtHelp} error={errors.dueAt}>
            {(aria) => (
              <DateTimePicker
                {...aria}
                timeLabel="Due time"
                value={values.dueAt}
                disabled={disabled}
                onChange={(dueAt) => {
                  onChange({ dueAt });
                }}
              />
            )}
          </FormField>
          {attachedTo}
        </div>
        <PastDueWarning dueAt={values.dueAt} />
        <div className="rounded-lg border border-border px-4 pt-1 pb-3">
          <Switch
            label="Allow resubmission"
            className="font-medium"
            checked={values.allowResubmission}
            disabled={disabled}
            onCheckedChange={(allowResubmission) => {
              onChange({ allowResubmission });
            }}
          />
          <p className="text-sm text-neutral-600 sm:pl-13">
            A new submission replaces the old one and clears its grade. Turn this off before you
            start grading.
          </p>
        </div>
        {isQuiz && values.allowResubmission && (
          <Alert variant="warning" className="mt-4">
            Students see which answers were wrong after the due date, and can then submit again.
          </Alert>
        )}
      </FormSection>
    </div>
  );
}
