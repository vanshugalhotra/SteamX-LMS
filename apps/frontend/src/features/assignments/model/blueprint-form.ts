/** Validation, error mapping and payload shared by the admin template and teacher assignment forms. */
import type { ClientBlueprintItem } from './blueprint';
import type {
  AssignmentBlueprintItem,
  AssignmentDefaults,
  AssignmentRubricCategory,
} from './types';

export type BlueprintErrors = Record<string, string>;

const HTML_TAG = /<\/?[a-z][^<>]*>/i;

/**
 * Checks questions and rubric against the API limits. Keys match the editor fields,
 * e.g. `item-0-prompt`. `complete` adds what activating needs: a question, and every correct answer.
 */
export function validateBlueprint(
  items: ClientBlueprintItem[],
  rubric: AssignmentRubricCategory[] | null,
  { limits }: AssignmentDefaults,
  complete: boolean,
): BlueprintErrors {
  const errors: BlueprintErrors = {};
  const checkText = (key: string, text: string, maxLength: number, emptyMessage: string) => {
    if (!text.trim()) errors[key] = emptyMessage;
    else if (text.length > maxLength) errors[key] = `Use at most ${String(maxLength)} characters`;
    else if (HTML_TAG.test(text)) errors[key] = 'Use plain text, not HTML';
  };
  const checkNumber = (key: string, value: number, min: number, max: number, unit: string) => {
    if (!Number.isInteger(value) || value < min || value > max) {
      errors[key] = `Use ${String(min)}–${String(max)} ${unit}`;
    }
  };

  if (complete && items.length === 0) errors.blueprint = 'Add at least one question';
  if (items.length > limits.maxItems) {
    errors.blueprint = `Use at most ${String(limits.maxItems)} questions`;
  }
  const hasChoice = items.some((item) => item.type === 'SINGLE_CHOICE');
  if (hasChoice && items.some((item) => item.type !== 'SINGLE_CHOICE')) {
    errors.blueprint = "Single choice questions can't be mixed with text or file upload questions";
  }

  items.forEach((item, index) => {
    const key = `item-${String(index)}`;
    checkText(`${key}-prompt`, item.prompt, limits.promptMaxLength, 'Enter a question');
    if (item.type === 'SINGLE_CHOICE') {
      if (item.options.length < limits.options.min) {
        errors[`${key}-options`] = `Add at least ${String(limits.options.min)} options`;
      } else if (item.options.length > limits.options.max) {
        errors[`${key}-options`] = `Use at most ${String(limits.options.max)} options`;
      }
      if (complete && !item.options.some((option) => option.isCorrect)) {
        errors[`${key}-correct`] = 'Select the correct answer';
      }
      item.options.forEach((option, optionIndex) => {
        checkText(
          `${key}-option-${String(optionIndex)}`,
          option.text,
          limits.options.textMaxLength,
          'Enter option text',
        );
      });
    } else if (item.type === 'TEXT') {
      const maxLength = item.config?.maxLength ?? limits.text.maxLength;
      checkNumber(`${key}-config`, maxLength, 1, limits.text.maxLength, 'characters');
    } else {
      const { minFiles, maxFiles, minSizeMb, maxSizeMb } = limits.fileUpload;
      checkNumber(`${key}-files`, item.config.maxFiles, minFiles, maxFiles, 'files');
      checkNumber(`${key}-size`, item.config.maxSizeMb, minSizeMb, maxSizeMb, 'MiB');
      if (item.config.allowedTypes.length === 0) {
        errors[`${key}-types`] = 'Choose the accepted files';
      }
    }
  });

  return { ...errors, ...validateRubric(rubric, limits.rubric) };
}

export function validateRubric(
  rubric: AssignmentRubricCategory[] | null,
  limits: AssignmentDefaults['limits']['rubric'],
): BlueprintErrors {
  const errors: BlueprintErrors = {};
  rubric?.forEach((category, index) => {
    const key = `rubric-${String(index)}`;
    if (!category.name.trim()) errors[`${key}-name`] = 'Enter a category name';
    else if (category.name.trim().length > limits.nameMaxLength) {
      errors[`${key}-name`] = `Use at most ${String(limits.nameMaxLength)} characters`;
    }
    if ((category.description ?? '').length > limits.descriptionMaxLength) {
      errors[`${key}-description`] =
        `Use at most ${String(limits.descriptionMaxLength)} characters`;
    }
  });
  return errors;
}

const CONFIG_ERROR_KEYS: Record<string, string> = {
  maxLength: 'config',
  maxFiles: 'files',
  maxSizeMb: 'size',
  allowedTypes: 'types',
};

/** Splits API field errors into the form's own fields and the editor's question and rubric keys. */
export function mapServerBlueprintErrors(fields: Record<string, string>) {
  const metadata: Record<string, string> = {};
  const blueprint: BlueprintErrors = {};
  for (const [field, message] of Object.entries(fields)) {
    if (!field.startsWith('blueprint')) {
      metadata[field] = message;
      continue;
    }
    const option = /^blueprint\.items\.(\d+)\.options\.(\d+)\.text$/.exec(field);
    const config = /^blueprint\.items\.(\d+)\.config\.(\w+)/.exec(field);
    const item = /^blueprint\.items\.(\d+)\.(prompt|options|config)$/.exec(field);
    const rubric = /^blueprint\.rubric\.(\d+)\.(name|description)$/.exec(field);
    if (option) blueprint[`item-${option[1]}-option-${option[2]}`] = message;
    else if (config && config[2] in CONFIG_ERROR_KEYS) {
      blueprint[`item-${config[1]}-${CONFIG_ERROR_KEYS[config[2]]}`] = message;
    } else if (item) blueprint[`item-${item[1]}-${item[2]}`] = message;
    else if (rubric) blueprint[`rubric-${rubric[1]}-${rubric[2]}`] = message;
    else if (field.startsWith('blueprint.rubric')) blueprint.rubric = message;
    else blueprint.blueprint = message;
  }
  return { metadata, blueprint };
}

/** Trims the text and drops the editor-only ids. */
export function toBlueprintItemsPayload(items: ClientBlueprintItem[]): AssignmentBlueprintItem[] {
  return items.map((item) => {
    const prompt = item.prompt.trim();
    if (item.type === 'TEXT') return { type: item.type, prompt, config: item.config };
    if (item.type === 'FILE_UPLOAD') return { type: item.type, prompt, config: item.config };
    const options = item.options.map((option) => ({ ...option, text: option.text.trim() }));
    return { type: item.type, prompt, options };
  });
}

export function toRubricPayload(rubric: AssignmentRubricCategory[] | null) {
  return (
    rubric?.map(({ name, description }) => ({
      name: name.trim(),
      description: description?.trim() ? description.trim() : null,
    })) ?? null
  );
}
