/** Question and rubric editors of Create and Edit. Single choice questions switch the rubric off. */
import { AssignmentBlueprintEditor } from '@/features/assignments/components/AssignmentBlueprintEditor';
import { AssignmentRubricEditor } from '@/features/assignments/components/AssignmentRubricEditor';
import type { ClientBlueprintItem } from '@/features/assignments/model/blueprint';
import type {
  AssignmentDefaults,
  AssignmentRubricCategory,
} from '@/features/assignments/model/types';
import { hasSingleChoice } from '../model/assignment';

export interface AssignmentContentValues {
  items: ClientBlueprintItem[];
  rubric: AssignmentRubricCategory[] | null;
}

export function AssignmentContentFields({
  values: { items, rubric },
  onChange,
  defaults,
  errors,
  disabled,
}: {
  values: AssignmentContentValues;
  onChange: (values: AssignmentContentValues) => void;
  defaults: AssignmentDefaults;
  errors: Record<string, string>;
  disabled: boolean;
}) {
  return (
    <>
      <AssignmentBlueprintEditor
        items={items}
        onChange={(next) => {
          onChange({ items: next, rubric: hasSingleChoice(next) ? null : rubric });
        }}
        defaults={defaults}
        busy={disabled}
        archived={false}
        errors={errors}
      />
      <AssignmentRubricEditor
        rubric={rubric}
        initialCategories={defaults.rubric.categories}
        onChange={(next) => {
          onChange({ items, rubric: next });
        }}
        defaults={defaults}
        disabled={disabled}
        blockedByChoice={hasSingleChoice(items)}
        errors={errors}
      />
    </>
  );
}
