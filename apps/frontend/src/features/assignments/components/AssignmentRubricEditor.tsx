import { useState } from 'react';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { AssignmentDefaults, AssignmentRubricCategory } from '../model/types';

interface Props {
  /** Null while the rubric is switched off. */
  rubric: AssignmentRubricCategory[] | null;
  /** What the first switch-on starts with. */
  initialCategories: AssignmentRubricCategory[];
  onChange: (rubric: AssignmentRubricCategory[] | null) => void;
  defaults: AssignmentDefaults;
  disabled: boolean;
  blockedByChoice: boolean;
  errors: Record<string, string>;
  toggleLabel?: string;
  description?: string;
}

export function AssignmentRubricEditor({
  rubric,
  initialCategories,
  onChange,
  defaults,
  disabled,
  blockedByChoice,
  errors,
  toggleLabel = 'Include rubric',
  description = 'Optional. Four categories used to review Text and File upload work.',
}: Props) {
  // Kept while the switch is off, so switching it back on restores the text.
  const [kept, setKept] = useState(rubric ?? initialCategories);
  // Follows the rubric on screen, which a reload of the form can change from outside.
  if (rubric && rubric !== kept) setKept(rubric);

  const updateCategory = (index: number, change: Partial<AssignmentRubricCategory>) => {
    const next = kept.map((category, i) => (i === index ? { ...category, ...change } : category));
    setKept(next);
    onChange(next);
  };

  return (
    <section className="grid gap-4 rounded-[20px] border border-gray-200 bg-white p-5.5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-bold text-brand-navy">Rubric</h2>
          <p className="mt-1 text-[13px] text-gray-500">
            {blockedByChoice
              ? 'Single choice questions are graded automatically, so there is no rubric.'
              : description}
          </p>
        </div>
        {!blockedByChoice && (
          <Switch
            label={toggleLabel}
            checked={rubric !== null}
            disabled={disabled}
            onCheckedChange={(enabled) => {
              onChange(enabled ? kept : null);
            }}
            className="shrink-0 font-medium"
          />
        )}
      </div>
      {errors.rubric && (
        <p data-invalid className="text-xs text-danger">
          {errors.rubric}
        </p>
      )}
      {rubric && (
        <div className="grid gap-3.5">
          {rubric.map((category, index) => (
            <div
              key={index}
              className="grid gap-2.5 md:grid-cols-[minmax(180px,1fr)_minmax(260px,2fr)]"
            >
              <FormField
                label={`Category ${String(index + 1)}`}
                error={errors[`rubric-${String(index)}-name`]}
              >
                {(aria) => (
                  <Input
                    {...aria}
                    value={category.name}
                    maxLength={defaults.limits.rubric.nameMaxLength}
                    disabled={disabled}
                    onChange={(event) => {
                      updateCategory(index, { name: event.target.value });
                    }}
                  />
                )}
              </FormField>
              <FormField
                label="What it looks for"
                error={errors[`rubric-${String(index)}-description`]}
              >
                {(aria) => (
                  <Input
                    {...aria}
                    value={category.description ?? ''}
                    maxLength={defaults.limits.rubric.descriptionMaxLength}
                    disabled={disabled}
                    onChange={(event) => {
                      updateCategory(index, { description: event.target.value || null });
                    }}
                  />
                )}
              </FormField>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
