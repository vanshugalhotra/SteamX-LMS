import { Alert } from '@/components/ui/alert';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { AssignmentDefaults, AssignmentRubricCategory } from '../model/types';

interface Props {
  enabled: boolean;
  categories: AssignmentRubricCategory[];
  onEnabledChange: (enabled: boolean) => void;
  onChange: (categories: AssignmentRubricCategory[]) => void;
  defaults: AssignmentDefaults;
  busy: boolean;
  archived: boolean;
  blockedByChoice: boolean;
  errors: Record<string, string>;
  toggleLabel?: string;
  description?: string;
}

export function AssignmentRubricEditor({
  enabled,
  categories,
  onEnabledChange,
  onChange,
  defaults,
  busy,
  archived,
  blockedByChoice,
  errors,
  toggleLabel = 'Include rubric',
  description = 'Optional. Four categories used to review Text and File upload work.',
}: Props) {
  const disabled = busy || archived || blockedByChoice;

  return (
    <section className="grid gap-4 rounded-[20px] border border-gray-200 bg-white p-5.5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-bold text-brand-navy">Rubric</h2>
          <p className="mt-1 text-[13px] text-gray-500">{description}</p>
        </div>
        <Switch
          label={toggleLabel}
          checked={enabled}
          disabled={disabled}
          onCheckedChange={onEnabledChange}
          className="shrink-0 font-medium"
        />
      </div>
      {blockedByChoice && (
        <Alert className="mt-4">A rubric is unavailable for all-Single-choice blueprints.</Alert>
      )}
      {archived && <Alert className="mt-4">Rubrics are read-only for archived templates.</Alert>}
      {errors.rubric && <p className="mt-3 text-xs text-danger">{errors.rubric}</p>}
      {enabled && (
        <div className="grid gap-3.5">
          {categories.map((category, index) => (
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
                      onChange(
                        categories.map((candidate, candidateIndex) =>
                          candidateIndex === index
                            ? { ...candidate, name: event.target.value }
                            : candidate,
                        ),
                      );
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
                      onChange(
                        categories.map((candidate, candidateIndex) =>
                          candidateIndex === index
                            ? {
                                ...candidate,
                                description: event.target.value === '' ? null : event.target.value,
                              }
                            : candidate,
                        ),
                      );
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
