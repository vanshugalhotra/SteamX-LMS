import { useId, useState } from 'react';
import { Star } from 'lucide-react';
import { cardClass } from '@/components/ui/card-styles';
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
  title?: string;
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
  title = 'Rubric',
  toggleLabel = 'Include rubric',
  description = 'Optional. Four categories used to review Text and File upload work.',
}: Props) {
  const titleId = useId();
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
    <section aria-labelledby={titleId} className={cardClass}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-lg bg-magenta-100"
        >
          <Star className="size-5 text-neutral-800" strokeWidth={1.75} />
        </span>
        <div className="-ml-1 min-w-0 flex-1 basis-56">
          <h2 id={titleId} className="font-sans text-base font-semibold text-neutral-900">
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-neutral-600">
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
        <p data-invalid className="mt-4 text-sm text-danger-ink">
          {errors.rubric}
        </p>
      )}
      {rubric && (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {rubric.map((category, index) => (
            <div key={index} className="rounded-lg border border-border bg-neutral-50 px-4 pt-4">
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
